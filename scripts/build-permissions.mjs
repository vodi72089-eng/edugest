#!/usr/bin/env node
// Compile le moteur de permissions Rust et génère les artefacts consommés par
// le TypeScript :
//   - native/permissions/permissions.<plateforme>.node  (addon napi, optionnel)
//   - native/permissions/permissions.wasm               (portable, partagé)
//   - src/lib/permissions/wasm-bytes.ts                  (WASM embarqué, base64)
//
// Usage : node scripts/build-permissions.mjs [--skip-native]
// Prérequis : cargo (rustup) ; cible wasm32-unknown-unknown pour le WASM.
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const rustDir = path.join(root, 'rust');
const outDir = path.join(root, 'native', 'permissions');
const skipNative = process.argv.includes('--skip-native');

fs.mkdirSync(outDir, { recursive: true });

const run = (cmd, cwd) => execSync(cmd, { cwd, stdio: 'inherit' });

// ── 1) Addon natif napi (meilleure perf sur Node ; le WASM reste le fallback)
if (!skipNative) {
  try {
    run('cargo build -p permissions-napi --release', rustDir);
    const libName = { win32: 'permissions_napi.dll', darwin: 'libpermissions_napi.dylib' }[process.platform] || 'libpermissions_napi.so';
    const src = path.join(rustDir, 'target', 'release', libName);
    const suffix = { win32: 'win32-x64-msvc', darwin: `darwin-${process.arch}`, linux: `linux-x64-gnu` }[process.platform] || `${process.platform}-${process.arch}`;
    const dest = path.join(outDir, `permissions.${suffix}.node`);
    fs.copyFileSync(src, dest);
    console.log(`[permissions] addon natif -> ${path.relative(root, dest)}`);
  } catch (err) {
    console.warn('[permissions] addon natif ignoré (toolchain Rust native indisponible) :', err.message);
  }
}

// ── 2) WASM portable
run('cargo build -p permissions-wasm --release --target wasm32-unknown-unknown', rustDir);
const wasmSrc = path.join(rustDir, 'target', 'wasm32-unknown-unknown', 'release', 'permissions_wasm.wasm');
const wasmDest = path.join(outDir, 'permissions.wasm');
fs.copyFileSync(wasmSrc, wasmDest);
const wasm = fs.readFileSync(wasmDest);
console.log(`[permissions] wasm -> ${path.relative(root, wasmDest)} (${(wasm.length / 1024).toFixed(1)} Ko)`);

// ── 3) Module TS embarqué (utilisé serveur ET client, aucun accès disque)
const tsDest = path.join(root, 'src', 'lib', 'permissions', 'wasm-bytes.ts');
fs.mkdirSync(path.dirname(tsDest), { recursive: true });
fs.writeFileSync(
  tsDest,
  `// AUTO-GÉNÉRÉ par scripts/build-permissions.mjs — ne pas éditer à la main.\n` +
  `// WASM du moteur de permissions Rust (${wasm.length} octets), embarqué en base64\n` +
  `// pour fonctionner partout : navigateur, Node, Electron et Cloudflare Workers.\n` +
  `export const PERMISSIONS_WASM_BASE64 =\n  '${wasm.toString('base64')}';\n`
);
console.log(`[permissions] wasm embarqué -> ${path.relative(root, tsDest)}`);
