// ─── Moteur de permissions Rust (source unique serveur + client) ────────────
//
// La logique (matrice des rôles, restrictions de forfait, bonus FREEMIUM) vit
// en Rust dans rust/permissions-core. Deux exécutions du même code :
//   - addon natif napi-rs (.node) sur Node, si compilé pour la plateforme ;
//   - WebAssembly embarqué en base64 pour tout le reste : navigateur,
//     Electron, Cloudflare Workers, ou Node sans addon natif.
//
// Régénérer les artefacts : node scripts/build-permissions.mjs

import { PERMISSIONS_WASM_BASE64 } from './wasm-bytes';
import { fallbackEngine } from './fallback';

export type EngineSource = 'native' | 'wasm' | 'fallback';

export interface PermissionsEngine {
  readonly source: EngineSource;
  rolePermissions(role: string): string[];
  effectivePermissions(role: string, tier?: string | null): string[];
  hasPermission(role: string, tier: string | null | undefined, permission: string): boolean;
  deniedPermissions(tier: string): string[];
  knownRoles(): string[];
  engineVersion(): string;
}

// ─── ABI WASM (rust/permissions-wasm) ────────────────────────────────────────
interface WasmExports {
  memory: WebAssembly.Memory;
  perm_alloc(len: number): number;
  perm_dealloc(ptr: number, len: number): void;
  perm_call(ptr: number, len: number): number;
}

function decodeBase64(b64: string): Uint8Array<ArrayBuffer> {
  let raw: Uint8Array;
  if (typeof Buffer !== 'undefined') {
    raw = new Uint8Array(Buffer.from(b64, 'base64'));
  } else {
    const bin = atob(b64);
    raw = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) raw[i] = bin.charCodeAt(i);
  }
  // Copie dans un ArrayBuffer explicite (WebAssembly.Module exige BufferSource).
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  out.set(raw);
  return out;
}

function createWasmEngine(): PermissionsEngine {
  const wasmModule = new WebAssembly.Module(decodeBase64(PERMISSIONS_WASM_BASE64));
  const instance = new WebAssembly.Instance(wasmModule, {});
  const ex = instance.exports as unknown as WasmExports;
  const enc = new TextEncoder();
  const dec = new TextDecoder();

  const call = (op: string, role = '', tier = '', permission = ''): string => {
    const input = enc.encode(`${op}\n${role}\n${tier}\n${permission}`);
    const ptr = ex.perm_alloc(input.length);
    new Uint8Array(ex.memory.buffer, ptr, input.length).set(input);
    const out = ex.perm_call(ptr, input.length);
    ex.perm_dealloc(ptr, input.length);
    if (!out) return '';
    const len = new DataView(ex.memory.buffer).getUint32(out, true);
    const text = dec.decode(new Uint8Array(ex.memory.buffer, out + 4, len));
    ex.perm_dealloc(out, 4 + len);
    return text;
  };

  const list = (text: string): string[] => (text === '' ? [] : text.split('\n'));

  return {
    source: 'wasm',
    rolePermissions: (role) => list(call('role', role)),
    effectivePermissions: (role, tier) => list(call('effective', role, tier ?? '')),
    hasPermission: (role, tier, permission) => call('has', role, tier ?? '', permission) === '1',
    deniedPermissions: (tier) => list(call('denied', tier)),
    knownRoles: () => list(call('roles')),
    engineVersion: () => call('version'),
  };
}

// ─── Addon natif (optionnel, Node uniquement) ────────────────────────────────
interface NativeBinding {
  rolePermissions(role: string): string[];
  effectivePermissions(role: string, tier?: string | null): string[];
  hasPermission(role: string, tier: string | null | undefined, permission: string): boolean;
  deniedPermissions(tier: string): string[];
  knownRoles(): string[];
  engineVersion(): string;
}

// Noms d'artefacts connus (un seul existe par plateforme) : require en boucle
// plutôt que d'inspecter process.platform/arch, non disponibles en Edge.
const NATIVE_CANDIDATES = [
  'permissions.win32-x64-msvc.node',
  'permissions.linux-x64-gnu.node',
  'permissions.linux-arm64-gnu.node',
  'permissions.darwin-x64.node',
  'permissions.darwin-arm64.node',
];

function loadNative(): NativeBinding | null {
  try {
    const proc = typeof process !== 'undefined' ? process : undefined;
    if (!proc?.versions?.node) return null;
    // getBuiltinModule évite qu'un bundler tente de résoudre `module`.
    const mod = (proc as unknown as { getBuiltinModule?: (id: string) => typeof import('module') })
      .getBuiltinModule?.('module');
    if (!mod?.createRequire) return null;
    const cwd = typeof proc.cwd === 'function' ? proc.cwd() : '.';
    const req = mod.createRequire(`${cwd}/package.json`);
    for (const file of NATIVE_CANDIDATES) {
      try {
        return req(`./native/permissions/${file}`) as NativeBinding;
      } catch {
        // plateforme sans binaire : on essaie le suivant, puis le WASM.
      }
    }
  } catch {
    // environnement sans Node (Workers/edge) : WASM.
  }
  return null;
}

function wrapNative(native: NativeBinding): PermissionsEngine {
  return {
    source: 'native',
    rolePermissions: (role) => native.rolePermissions(role),
    effectivePermissions: (role, tier) => native.effectivePermissions(role, tier ?? null),
    hasPermission: (role, tier, permission) => native.hasPermission(role, tier ?? null, permission),
    deniedPermissions: (tier) => native.deniedPermissions(tier),
    knownRoles: () => native.knownRoles(),
    engineVersion: () => native.engineVersion(),
  };
}

let cached: PermissionsEngine | null = null;

function wrapFallback(): PermissionsEngine {
  return {
    source: 'fallback',
    rolePermissions: (role) => fallbackEngine.rolePermissions(role),
    effectivePermissions: (role, tier) => fallbackEngine.effectivePermissions(role, tier),
    hasPermission: (role, tier, permission) => fallbackEngine.hasPermission(role, tier, permission),
    deniedPermissions: (tier) => fallbackEngine.deniedPermissions(tier),
    knownRoles: () => fallbackEngine.knownRoles(),
    engineVersion: () => fallbackEngine.engineVersion(),
  };
}

/** Moteur partagé : addon natif, sinon WASM, sinon repli TypeScript (Workers). */
export function getPermissionsEngine(): PermissionsEngine {
  if (!cached) {
    const native = loadNative();
    if (native) {
      cached = wrapNative(native);
    } else {
      try {
        cached = createWasmEngine();
      } catch (error) {
        // Cloudflare Workers interdit la compilation dynamique du WASM :
        // le repli TS garantit que l'app reste fonctionnelle.
        console.warn(
          '[permissions] WASM indisponible dans ce runtime — repli TypeScript.',
          error instanceof Error ? error.message : error
        );
        cached = wrapFallback();
      }
    }
  }
  return cached;
}

/** Raccourci d'appel (le moteur est un singleton). */
export const permissionsEngine: PermissionsEngine = {
  get source() {
    return getPermissionsEngine().source;
  },
  rolePermissions: (role) => getPermissionsEngine().rolePermissions(role),
  effectivePermissions: (role, tier) => getPermissionsEngine().effectivePermissions(role, tier),
  hasPermission: (role, tier, permission) => getPermissionsEngine().hasPermission(role, tier, permission),
  deniedPermissions: (tier) => getPermissionsEngine().deniedPermissions(tier),
  knownRoles: () => getPermissionsEngine().knownRoles(),
  engineVersion: () => getPermissionsEngine().engineVersion(),
};
