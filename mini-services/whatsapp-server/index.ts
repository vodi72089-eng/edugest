/**
 * Kelasi 360 WhatsApp Server (multi-sessions) — baileys-2026
 *
 * UN serveur, PLUSIEURS écoles : chaque session (clé = identifiant d'école)
 * possède son propre dossier d'authentification, son socket, son QR, son code
 * de parrainage et ses compteurs de reconnexion. Aucun état n'est partagé
 * entre deux sessions.
 *
 * Sélection de session : `?session=<clé>` (query), `session` dans le corps JSON,
 * ou en-tête `x-session-id`. Sans clé : session « default » (rétrocompatible
 * avec l'ancien déploiement mono-session, même dossier d'auth).
 *
 * Protections conservées par session :
 *   - anti-logout (reconnexion sur 401/405/408/411/428/440/500/502/503/515/516)
 *   - 403 fatal, garde-fous anti-boucle, rate-limit du pairing
 *   - fenêtre de grâce d'appairage : la session n'est jamais effacée pendant
 *     qu'un code de parrainage est en cours d'utilisation
 */
import makeWASocketBase, {
  useMultiFileAuthState,
  makeCacheableSignalKeyStore,
  fetchLatestBaileysVersion,
  WASocket,
  DisconnectReason,
} from 'baileys-2026';
import { Boom } from '@hapi/boom';
import QRCode from 'qrcode';
import http from 'http';
import crypto from 'crypto';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
// Port : WA_PORT (desktop/local), sinon SERVER_PORT injecté par Pterodactyl.
const PORT = Number(process.env.WA_PORT || process.env.SERVER_PORT) || 3001;
// Racine des sessions : WHATSAPP_AUTH_DIR (volume Docker/Pterodactyl).
const AUTH_ROOT = process.env.WHATSAPP_AUTH_DIR
  ? path.resolve(process.env.WHATSAPP_AUTH_DIR)
  : path.resolve(__dirname, '..', '..', 'whatsapp-auth');

// ── SÉCURITÉ : la clé par défaut n'est acceptée qu'en développement.
const API_KEY = process.env.WHATSAPP_API_KEY
  || (process.env.NODE_ENV === 'production'
    ? crypto.randomBytes(24).toString('hex')
    : 'edugest-wa-dev-key');
if (!process.env.WHATSAPP_API_KEY && process.env.NODE_ENV === 'production') {
  console.warn('[WhatsApp Server] ⚠️ WHATSAPP_API_KEY non défini — clé aléatoire générée.');
}
const ALLOWED_ORIGINS = (process.env.WHATSAPP_CORS_ORIGINS || '*')
  .split(',').map(s => s.trim()).filter(Boolean);

// Nombre maximum de sessions simultanées (protection mémoire : ~50-100 Mo chacune).
const MAX_SESSIONS = Math.max(1, Number(process.env.WA_MAX_SESSIONS) || 25);

const FATAL_CODES = new Set<number>([403]);
const MAX_RECONNECT_DELAY_MS = 60_000;
const MAX_CONSECUTIVE_LOGGED_OUT = 5;
const MAX_FAILED_CYCLES = 3;
const PAIRING_GRACE_MS = 10 * 60 * 1000;
const PAIR_MIN_INTERVAL_MS = 30_000;

const sleep = (ms: number) => new Promise<void>(r => setTimeout(r, ms));

function withTimeout<T>(promise: Promise<T>, ms: number, label = 'opération'): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Délai dépassé (${label}, ${ms}ms)`)), ms);
    promise.then(
      (v) => { clearTimeout(timer); resolve(v); },
      (e) => { clearTimeout(timer); reject(e); }
    );
  });
}

function silentLogger() {
  const noop = () => {};
  const child = () => silentLogger();
  return { info: noop, debug: noop, warn: noop, error: noop, trace: noop, fatal: noop, child };
}
const logger = silentLogger();

let cachedBaileysVersion: { version: [number, number, number]; isLatest: boolean } | undefined;
async function getBaileysVersion() {
  if (cachedBaileysVersion) return cachedBaileysVersion;
  try {
    cachedBaileysVersion = await fetchLatestBaileysVersion();
    console.log(`[WhatsApp] Version Baileys WA: ${cachedBaileysVersion.version.join('.')} (cached)`);
  } catch { /* offline → version embarquée */ }
  return cachedBaileysVersion;
}

function maskPairingCode(code: string): string {
  const raw = code.replace(/[^A-Z0-9]/gi, '');
  if (raw.length === 8) return raw.slice(0, 4) + '-••••';
  return code.length > 4 ? code.slice(0, code.length - 4) + '••••' : '••••••';
}

function validatePhone(input: unknown): { ok: boolean; cleaned?: string; error?: string } {
  const raw = String(input ?? '').trim();
  if (!raw) return { ok: false, error: 'Numéro de téléphone requis' };
  let cleaned = raw.replace(/[\s\-().]/g, '');
  if (cleaned.startsWith('+')) cleaned = cleaned.slice(1);
  if (cleaned.startsWith('00')) cleaned = cleaned.slice(2);
  cleaned = cleaned.replace(/[^0-9]/g, '');
  if (!/^\d{7,15}$/.test(cleaned)) {
    return { ok: false, error: 'Numéro invalide : format international requis, 7 à 15 chiffres (ex: 243812345678)' };
  }
  if (cleaned.startsWith('0')) {
    return { ok: false, error: 'Format local détecté (0 initial). Utilisez le format international sans le 0.' };
  }
  return { ok: true, cleaned };
}

/** Numéro → JID WhatsApp valide, ou null. Retire 00 / 0 initial (format local). */
function toPhoneJid(input: unknown): string | null {
  let digits = String(input ?? '').replace(/[^0-9]/g, '');
  if (digits.startsWith('00')) digits = digits.slice(2);
  else if (digits.startsWith('0')) digits = digits.slice(1);
  if (digits.length < 7 || digits.length > 15) return null;
  return digits + '@s.whatsapp.net';
}

/** Clé de session sûre (jamais de traversée de chemin). */
function sanitizeSessionKey(input: unknown): string {
  const raw = String(input ?? '').trim();
  if (!raw) return 'default';
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
  return cleaned || 'default';
}

// ─── Une session WhatsApp = une école (état totalement isolé) ───────────────
class WaSession {
  readonly key: string;
  readonly authDir: string;

  sock: WASocket | null = null;
  startingPromise: Promise<void> | null = null;
  qrDataUrl: string | null = null;
  pairingCode: string | null = null;
  pairingPhone: string | null = null;
  connectedPhone: string | null = null;
  connectionStatus: 'connecting' | 'connected' | 'disconnected' = 'disconnected';
  reconnectTimer: NodeJS.Timeout | null = null;
  reconnectDelay = 5000;
  lastCloseInfo: { code: number; at: number } | null = null;
  consecutiveLoggedOut = 0;
  failedCycles = 0;
  /** La session a-t-elle déjà atteint 'open' au moins une fois ? (jamais remis à
   *  zero par une reconnexion : une session connectée ne se déconnecte plus.) */
  hasEverConnected = false;
  lastPairRequestAt = 0;
  pairingInFlight = false;
  pairingRequestedAt = 0;

  constructor(key: string) {
    this.key = key;
    // « default » garde l'ancien dossier racine : la session déjà appairée continue.
    this.authDir = key === 'default' ? AUTH_ROOT : path.join(AUTH_ROOT, key);
  }

  log(msg: string) { console.log(`[WhatsApp:${this.key}] ${msg}`); }

  status() {
    return {
      session: this.key,
      status: this.connectionStatus,
      qr: this.qrDataUrl,
      connectedPhone: this.connectedPhone,
      pairingCode: this.pairingCode,
      pairingPhone: this.pairingPhone,
      server: 'baileys-2026',
    };
  }

  /** Supprime les credentials de CETTE session uniquement (jamais les dossiers
   *  d'autres écoles : la session « default » vit à la racine partagée). */
  wipeSession(): void {
    try {
      fs.mkdirSync(this.authDir, { recursive: true });
      for (const f of fs.readdirSync(this.authDir)) {
        // Seuls les fichiers d'état Baileys appartiennent à la session.
        if (!/^(creds\.json|app-state-|pre-key-|session-|sender-key-|identity-key-|lid-mapping-|device-list-|tctoken-)/.test(f)) continue;
        fs.rmSync(path.join(this.authDir, f), { force: true, recursive: true });
      }
      this.log('Session réinitialisée (credentials supprimés).');
    } catch { /* dossier vide ou inexistant */ }
  }

  hasCredentials(): boolean {
    try { return fs.existsSync(path.join(this.authDir, 'creds.json')); } catch { return false; }
  }

  cancelTimers(): void {
    if (this.reconnectTimer) { clearTimeout(this.reconnectTimer); this.reconnectTimer = null; }
  }

  async makeSocket(authState: { creds: any; keys: any }) {
    const version = (await getBaileysVersion())?.version;
    return makeWASocketBase({
      version,
      auth: {
        creds: authState.creds,
        keys: makeCacheableSignalKeyStore(authState.keys, logger as any),
      },
      connectTimeoutMs: 30_000,
      defaultQueryTimeoutMs: 20_000,
      keepAliveIntervalMs: 10_000,
      retryRequestDelayMs: 100,
      maxMsgRetryCount: 5,
      printQRInTerminal: false,
      generateHighQualityLinkPreview: false,
      syncFullHistory: false,
      markOnlineOnConnect: false,
      browser: ['Ubuntu', 'Chrome', '120.0.0'] as any,
      logger: logger as any,
    });
  }

  async start(): Promise<void> {
    if (this.sock) return;
    if (this.startingPromise) return this.startingPromise;

    this.startingPromise = (async () => {
      try {
        // Une session qui a déjà des credentials a été connectée un jour :
        // après un redémarrage, elle ne doit pas être effacée ou stoppée.
        if (this.hasCredentials()) this.hasEverConnected = true;
        // eslint-disable-next-line react-hooks/rules-of-hooks -- fonction Baileys, pas un hook React
        const { state, saveCreds } = await useMultiFileAuthState(this.authDir);
        if (this.sock) return;

        const s = await this.makeSocket({ creds: (state as any).creds, keys: (state as any).keys });
        this.sock = s;

        s.ev.on('creds.update', () => { if (this.sock === s) saveCreds(); });

        s.ev.on('connection.update', async (update: any) => {
          // Un socket remplacé (pair/reset/reconnexion) ne doit plus jamais
          // toucher l'état du socket courant.
          if (this.sock !== s) return;
          const { connection, lastDisconnect, qr } = update;

          if (qr) {
            try { this.qrDataUrl = await QRCode.toDataURL(qr, { margin: 1, width: 512 }); } catch { /* ignore */ }
            this.connectionStatus = 'connecting';
            this.log('QR prêt — scan ou code de parrainage disponible.');
          }

          if (connection === 'close') {
            const statusCode = (lastDisconnect?.error as Boom)?.output?.statusCode
              ?? lastDisconnect?.error?.data?.disconnect?.statusCode
              ?? lastDisconnect?.error?.statusCode ?? 0;

            this.sock = null;
            this.qrDataUrl = null;
            this.pairingCode = null;
            this.connectedPhone = null;
            this.connectionStatus = 'disconnected';

            if (FATAL_CODES.has(statusCode) && !this.hasEverConnected) {
              this.log(`Déconnexion FATALE (code ${statusCode}). Session stoppée — /reset pour repartir.`);
              return;
            }

            this.log(`Fermé (code ${statusCode}). Reconnexion programmée (anti-logout).`);
            this.lastCloseInfo = { code: statusCode, at: Date.now() };

            if (statusCode === DisconnectReason.loggedOut) {
              this.consecutiveLoggedOut++;
              this.log(`loggedOut (401) ${this.consecutiveLoggedOut}/${MAX_CONSECUTIVE_LOGGED_OUT} — session conservée.`);
              // Arrêt seulement si la session n'a JAMAIS été connectée : une
              // session déjà appairée continue de se reconnecter indéfiniment.
              if (this.consecutiveLoggedOut >= MAX_CONSECUTIVE_LOGGED_OUT && !this.hasEverConnected) {
                this.log('Trop de « loggedOut » consécutifs avant connexion — reconnexion stoppée. Session conservée : /start ou /reset.');
                return;
              }
            } else {
              this.consecutiveLoggedOut = 0;
            }

            if (!this.hasEverConnected) {
              this.failedCycles++;
              if (this.failedCycles >= MAX_FAILED_CYCLES) {
                this.failedCycles = 0;
                this.consecutiveLoggedOut = 0;
                if (Date.now() - this.pairingRequestedAt < PAIRING_GRACE_MS) {
                  this.log('Cycles fermés pendant l’appairage — session CONSERVÉE.');
                } else {
                  this.log('3 cycles fermés sans connexion ouverte — réinitialisation de la session.');
                  this.wipeSession();
                }
                this.reconnectDelay = 5000;
              }
            }

            this.cancelTimers();
            const delay = Math.min(this.reconnectDelay, MAX_RECONNECT_DELAY_MS);
            this.reconnectDelay = Math.min(this.reconnectDelay * 1.5, MAX_RECONNECT_DELAY_MS);
            this.reconnectTimer = setTimeout(() => { this.start().catch(() => {}); }, delay);
            return;
          }

          if (connection === 'open') {
            this.reconnectDelay = 5000;
            this.consecutiveLoggedOut = 0;
            this.failedCycles = 0;
            const firstOpen = !this.hasEverConnected;
            this.hasEverConnected = true;
            this.qrDataUrl = null;
            this.connectionStatus = 'connected';
            // Uniquement un vrai JID téléphone : en mode LID, s.user.id n'est
            // PAS un numéro, et le lier à une école enverrait tout au mauvais JID.
            const selfId = (s as any)?.user?.id as string | undefined;
            this.connectedPhone = selfId && selfId.endsWith('@s.whatsapp.net')
              ? selfId.split(':')[0].split('@')[0]
              : null;
            if (!this.connectedPhone) this.log('Identifiant de connexion non téléphonique (LID) — numéro non exposé.');
            this.log(`Connecté !${this.connectedPhone ? ' Numéro : ' + this.connectedPhone : ''}`);
            // Confirmation visible par l'école, UNE seule fois (pas à chaque reconnexion).
            if (firstOpen) {
              const jid = this.connectedPhone ? this.connectedPhone + '@s.whatsapp.net' : null;
              if (jid) {
                s.sendMessage(jid, {
                  text: `✅ BAILYS est connecté pour la session « ${this.key} ».\nVous recevrez désormais les notifications WhatsApp de votre école.`,
                }).catch(() => { /* confirmation best-effort */ });
              }
            }
            this.pairingPhone = null;
          }

          if (connection === 'connecting') this.connectionStatus = 'connecting';
        });

        s.ev.on('messages.upsert', (upsert: any) => {
          for (const msg of upsert.messages || []) {
            if (!msg.key.fromMe && msg.message) {
              const text = msg.message.conversation || msg.message.extendedTextMessage?.text || '';
              if (text) this.log(`${msg.key.remoteJid}: ${String(text).slice(0, 80)}`);
            }
          }
        });
      } finally {
        this.startingPromise = null;
      }
    })();
    return this.startingPromise;
  }

  waitForLinking(timeoutMs: number): Promise<void> {
    return new Promise((resolve, reject) => {
      const started = Date.now();
      const check = () => {
        if (this.connectionStatus === 'connected') return resolve();
        if (this.qrDataUrl || this.connectionStatus === 'connecting') {
          if (typeof (this.sock as any)?.requestPairingCode === 'function') return resolve();
        }
        if (!this.sock) return reject(new Error('Client WhatsApp non démarré'));
        if (Date.now() - started > timeoutMs) return reject(new Error('Délai dépassé pour initialiser le client WhatsApp'));
        setTimeout(check, 500);
      };
      check();
    });
  }

  async requestPairingCode(phoneNumber: string): Promise<string> {
    let lastError: unknown = null;
    for (let attempt = 1; attempt <= 5; attempt++) {
      try {
        const currentSock: any = this.sock;
        if (!currentSock || typeof currentSock.requestPairingCode !== 'function') {
          throw new Error('Client WhatsApp fermé — attente de reconnexion');
        }
        const code = await withTimeout(Promise.resolve(currentSock.requestPairingCode(phoneNumber)), 12_000, 'requestPairingCode');
        if (code) {
          if (/^[A-Z0-9]{8}$/.test(String(code))) return String(code).slice(0, 4) + '-' + String(code).slice(4);
          return String(code);
        }
      } catch (e) {
        lastError = e;
        this.log(`Pairing tentative ${attempt}/5 échouée: ${(e as Error)?.message || e}`);
        if (attempt < 5) await sleep(2000 * attempt);
      }
    }
    throw (lastError instanceof Error ? lastError : new Error('Échec de la demande de code après 5 tentatives'));
  }

  /** Génère un code de parrainage (sans réponse HTTP : voir le handler). */
  async pair(phone: string): Promise<{ code: string }> {
    if (!this.sock) await this.start();
    try {
      await this.waitForLinking(30_000);
    } catch {
      this.cancelTimers();
      if (this.sock) { try { (this.sock as any).end?.(new Error('pair-retry')); } catch { /* ignore */ } this.sock = null; }
      this.failedCycles = 0;
      await this.start();
      await this.waitForLinking(30_000);
    }

    const code = await this.requestPairingCode(phone);
    this.pairingCode = code;
    this.pairingPhone = phone;
    this.log(`Code de parrainage généré pour +${phone} : ${maskPairingCode(code)}`);
    return { code };
  }

  async sendMessage(phone: string, message: string): Promise<boolean> {
    if (!this.sock || this.connectionStatus !== 'connected') return false;
    const jid = toPhoneJid(phone);
    if (!jid || !message || !String(message).trim()) return false;
    try {
      await this.sock.sendMessage(jid, { text: message });
      this.log(`Envoyé à ${phone}`);
      return true;
    } catch (error) {
      this.log(`Échec envoi : ${(error as Error)?.message}`);
      return false;
    }
  }

  async sendDocument(params: { phone: string; fileBase64: string; filename: string; mimetype?: string; caption?: string }): Promise<boolean> {
    if (!this.sock || this.connectionStatus !== 'connected') return false;
    const jid = toPhoneJid(params.phone);
    if (!jid) return false;
    try {
      const buffer = Buffer.from(params.fileBase64, 'base64');
      if (buffer.length === 0) return false;
      if (buffer.length > 16 * 1024 * 1024) {
        this.log('Document trop volumineux (>16 Mo)');
        return false;
      }
      await this.sock.sendMessage(jid, {
        document: buffer,
        fileName: params.filename || 'document.pdf',
        mimetype: params.mimetype || 'application/pdf',
        caption: params.caption || undefined,
      });
      this.log(`Document ${params.filename} envoyé à ${params.phone}`);
      return true;
    } catch (error) {
      this.log(`Échec envoi document : ${(error as Error)?.message}`);
      return false;
    }
  }

  async logout(): Promise<void> {
    this.cancelTimers();
    if (this.sock) {
      try { await (this.sock as any).logout(); } catch { /* ignore */ }
      try { (this.sock as any).end?.(new Error('logout')); } catch { /* ignore */ }
      this.sock = null;
    }
    this.wipeSession();
    this.qrDataUrl = null;
    this.pairingCode = null;
    this.pairingPhone = null;
    this.connectedPhone = null;
    this.consecutiveLoggedOut = 0;
    this.hasEverConnected = false;
    this.connectionStatus = 'disconnected';
  }

  async reset(): Promise<void> {
    this.cancelTimers();
    if (this.sock) {
      try { (this.sock as any).end?.(new Error('reset')); } catch { /* ignore */ }
      this.sock = null;
    }
    this.wipeSession();
    this.consecutiveLoggedOut = 0;
    this.failedCycles = 0;
    this.lastCloseInfo = null;
    this.reconnectDelay = 5000;
    this.qrDataUrl = null;
    this.pairingCode = null;
    this.pairingPhone = null;
    this.connectedPhone = null;
    this.connectionStatus = 'disconnected';
    this.hasEverConnected = false;
    this.start().catch(() => {});
  }

  dispose(): void {
    this.cancelTimers();
    try { (this.sock as any)?.end?.(new Error('shutdown')); } catch { /* ignore */ }
    this.sock = null;
  }
}

// ─── Registre des sessions ───────────────────────────────────────────────────
const sessions = new Map<string, WaSession>();
/** Seules ces routes peuvent créer une session (les lectures ne consomment rien). */
const MUTATING_PATHS = new Set(['/start', '/pair', '/send', '/send-document', '/logout', '/reset']);
/** Sous-ensemble qui peut CRÉER une session inconnue. */
const CREATING_PATHS = new Set(['/start', '/pair', '/reset']);

function getSession(rawKey: unknown, create = false): WaSession | null {
  const key = sanitizeSessionKey(rawKey);
  let session = sessions.get(key);
  if (!session && create) {
    // Capacité atteinte : évincer une session inactive et non appairée, sinon 503.
    if (sessions.size >= MAX_SESSIONS) {
      const idle = [...sessions.values()].find(
        (x) => x.connectionStatus === 'disconnected' && !x.sock && !x.hasCredentials()
      );
      if (idle) { idle.dispose(); sessions.delete(idle.key); }
    }
    if (sessions.size >= MAX_SESSIONS) return null;
    session = new WaSession(key);
    sessions.set(key, session);
  }
  return session || null;
}

/** Au démarrage, reconnecte uniquement les sessions qui ont déjà des credentials. */
function bootstrapSessions(): void {
  fs.mkdirSync(AUTH_ROOT, { recursive: true });
  const keys: string[] = [];
  try {
    if (fs.existsSync(path.join(AUTH_ROOT, 'creds.json'))) keys.push('default');
    for (const entry of fs.readdirSync(AUTH_ROOT, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      // Un nom de dossier ne doit pas changer de clé après nettoyage.
      if (sanitizeSessionKey(entry.name) !== entry.name) continue;
      if (fs.existsSync(path.join(AUTH_ROOT, entry.name, 'creds.json'))) keys.push(entry.name);
    }
  } catch (e) {
    console.error('[WhatsApp Server] lecture des sessions impossible :', (e as Error).message);
  }
  for (const key of keys.slice(0, MAX_SESSIONS)) {
    const session = getSession(key, true)!;
    session.start().catch(() => {});
  }
  console.log(`[WhatsApp Server] ${keys.length} session(s) avec credentials détectée(s) (max ${MAX_SESSIONS}).`);
}

// ─── HTTP Server ─────────────────────────────────────────────────────────────
function isAuthorized(req: http.IncomingMessage): boolean {
  const provided = req.headers['x-api-key'];
  if (!provided) return false;
  const a = Buffer.from(String(provided));
  const b = Buffer.from(API_KEY);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function readBody(req: http.IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', chunk => {
      body += chunk;
      if (body.length > 40 * 1024 * 1024) { reject(new Error('Corps de requête trop volumineux')); req.destroy(); }
    });
    req.on('end', () => resolve(body));
    req.on('error', reject);
  });
}

const server = http.createServer(async (req, res) => {
  const origin = req.headers.origin;
  if (origin && (ALLOWED_ORIGINS.includes('*') || ALLOWED_ORIGINS.includes(origin))) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
  }
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, x-api-key, x-session-id');
  if (req.method === 'OPTIONS') { res.writeHead(204); res.end(); return; }

  if (!isAuthorized(req)) {
    res.writeHead(401, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ ok: false, error: 'Non autorisé' }));
    return;
  }

  const url = new URL(req.url || '/', `http://localhost:${PORT}`);
  const json = (code: number, data: any) => {
    res.writeHead(code, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(data));
  };

  try {
    const body = req.method === 'POST' ? JSON.parse((await readBody(req)) || '{}') : {};
    const rawKey = url.searchParams.get('session') || body.session || req.headers['x-session-id'];

    // Liste des sessions actives (admin).
    if (url.pathname === '/sessions' && req.method === 'GET') {
      return json(200, {
        ok: true,
        max: MAX_SESSIONS,
        sessions: [...sessions.values()].map(s => ({ session: s.key, status: s.connectionStatus, connectedPhone: s.connectedPhone })),
      });
    }

    const session = getSession(rawKey, CREATING_PATHS.has(url.pathname));
    if (!session) {
      if (CREATING_PATHS.has(url.pathname)) {
        return json(503, { ok: false, error: `Capacité de sessions atteinte (${MAX_SESSIONS}) sur ce serveur` });
      }
      // Lecture d'une session encore inconnue : réponse « déconnectée » sans
      // créer de session ni consommer un emplacement.
      if (url.pathname === '/status') return json(200, new WaSession(sanitizeSessionKey(rawKey)).status());
      return json(404, { ok: false, error: 'Session inconnue' });
    }

    if (url.pathname === '/status') {
      return json(200, session.status());
    }

    if (url.pathname === '/start' && req.method === 'POST') {
      session.consecutiveLoggedOut = 0;
      await session.start();
      return json(200, { ok: true, session: session.key, status: session.connectionStatus, qr: session.qrDataUrl });
    }

    if (url.pathname === '/pair' && req.method === 'POST') {
      const validation = validatePhone(body.phone);
      if (!validation.ok) return json(400, { ok: false, error: validation.error });
      const phone = validation.cleaned!;

      if (session.connectionStatus === 'connected') {
        return json(409, { ok: false, error: 'WhatsApp est déjà connecté. Déconnectez-vous d\'abord.' });
      }
      const sinceMs = session.lastPairRequestAt > 0 ? Date.now() - session.lastPairRequestAt : Infinity;
      if (session.pairingInFlight) {
        return json(409, { ok: false, error: 'Une demande de code de parrainage est déjà en cours.' });
      }
      if (sinceMs < PAIR_MIN_INTERVAL_MS) {
        const retryAfterMs = PAIR_MIN_INTERVAL_MS - sinceMs;
        return json(429, { ok: false, error: `Trop de demandes de code — réessayez dans ${Math.ceil(retryAfterMs / 1000)}s.`, retryAfterMs });
      }
      if (session.lastCloseInfo && session.lastCloseInfo.code === 428 && Date.now() - session.lastCloseInfo.at < 20_000) {
        return json(429, { ok: false, error: 'WhatsApp limite les demandes de code (rate-limit 428). Patientez quelques minutes.', retryAfterMs: 120_000 });
      }

      // Verrou pris SYNCHRONIQUEMENT, avant tout await : deux /pair simultanés
      // ne peuvent pas demander deux codes sur le même socket.
      session.pairingInFlight = true;
      session.lastPairRequestAt = Date.now();
      session.pairingRequestedAt = Date.now();
      try {
        const { code } = await session.pair(phone);
        return json(200, { ok: true, session: session.key, pairingCode: code, phone, status: session.connectionStatus });
      } catch (e: any) {
        return json(500, { ok: false, error: e?.message || 'Impossible de générer le code de parrainage' });
      } finally {
        session.pairingInFlight = false;
      }
    }

    if (url.pathname === '/send' && req.method === 'POST') {
      return json(200, { ok: await session.sendMessage(body.phone, body.message) });
    }

    if (url.pathname === '/send-document' && req.method === 'POST') {
      if (!body.phone || !body.fileBase64) {
        return json(400, { ok: false, error: 'phone et fileBase64 sont requis' });
      }
      const ok = await session.sendDocument({
        phone: String(body.phone),
        fileBase64: String(body.fileBase64),
        filename: String(body.filename || 'document.pdf'),
        mimetype: body.mimetype ? String(body.mimetype) : 'application/pdf',
        caption: body.caption ? String(body.caption) : undefined,
      });
      return json(200, { ok });
    }

    if (url.pathname === '/logout' && req.method === 'POST') {
      await session.logout();
      return json(200, { ok: true });
    }

    if (url.pathname === '/reset' && req.method === 'POST') {
      await session.reset();
      return json(200, { ok: true, status: session.connectionStatus });
    }

    return json(404, { ok: false, error: 'Not found' });
  } catch (e: any) {
    return json(500, { ok: false, error: e?.message || 'Erreur interne' });
  }
});

const WA_HOST = process.env.WA_HOST || (process.env.SERVER_PORT ? '0.0.0.0' : '127.0.0.1');
server.listen(PORT, WA_HOST, () => {
  console.log(`[WhatsApp Server] baileys-2026 (multi-sessions) démarré sur ${WA_HOST}:${PORT}`);
  console.log(`[WhatsApp Server] Racine des sessions : ${AUTH_ROOT}`);
  bootstrapSessions();
});

function shutdown(): void {
  console.log('[WhatsApp Server] Arrêt propre...');
  for (const session of sessions.values()) session.dispose();
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 3000).unref();
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
