/**
 * Protection anti-scraping — logique PURE (aucun import Next, testable isolément).
 *
 * Objectif : décourager l'extraction massive et les robots d'entraînement IA
 * sans jamais bloquer :
 *  - les navigateurs (mise en page, SPA, assets) ;
 *  - l'application de bureau Electron (`EduGestPC/`) ;
 *  - les aperçus de liens (WhatsApp, Facebook, X/Twitter, LinkedIn, Slack…) ;
 *  - les moteurs de recherche (Googlebot, Bingbot…) sur les pages publiques ;
 *  - les webhooks de paiement et la synchronisation desktop.
 *
 * Limite honnête : un scraper qui se déguise en navigateur et ralentit peut
 * toujours passer. En production, ajouter un pare-feu/WAF devant l'app.
 */

export type RequestBucket = 'page' | 'public-api' | 'book-audio' | 'api';

/** Seuils par IP (fenêtre fixe). */
export const RATE_LIMITS: Record<RequestBucket, { limit: number; windowMs: number }> = {
  page: { limit: 120, windowMs: 60_000 },
  'public-api': { limit: 30, windowMs: 60_000 },
  'book-audio': { limit: 30, windowMs: 60_000 },
  api: { limit: 900, windowMs: 60_000 },
};

/** Bots d'entraînement IA et outils de scraping connus — bloqués AVANT l'allowlist. */
const AI_SCRAPER_UA = new RegExp(
  [
    'gptbot', 'chatgpt-user', 'oai-searchbot', 'claudebot', 'claude-web', 'anthropic-ai',
    'perplexitybot', 'perplexity-user', 'ccbot', 'google-extended', 'applebot-extended',
    'bytespider', 'amazonbot', 'meta-externalagent', 'facebookbot', 'cohere-ai',
    'diffbot', 'mj12bot', 'ahrefsbot', 'semrushbot', 'dataforseobot', 'blexbot',
    'petalbot', 'scrapy', 'python-requests', 'python-httpx', 'python-urllib', 'aiohttp',
    'libwww-perl', 'go-http-client', 'java/', 'okhttp', 'node-fetch', 'undici',
    'axios', 'curl/', 'wget/', 'powershell', 'headlesschrome', 'phantomjs',
    'puppeteer', 'playwright', 'selenium', 'webdriver', 'postmanruntime', 'insomnia',
    'apify', 'scraper', 'marketgoo', 'builtwith', 'wappalyzer', 'screamingfrog',
    'sitebulb', 'httpclient', 'mechanize', 'httrack',
  ].join('|'),
  'i',
);

/** Robots légitimes : SEO, aperçus de liens sociaux. Autorisés en GET/HEAD sur les pages. */
const ALLOWED_BOT_UA = new RegExp(
  [
    'googlebot', 'google-inspectiontool', 'storebot-google', 'bingbot', 'bingpreview',
    'msnbot', 'duckduckbot', 'twitterbot', 'facebookexternalhit', 'facebookcatalog',
    'whatsapp', 'linkedinbot', 'slackbot', 'slack-imgproxy', 'discordbot',
    'telegrambot', 'applebot', 'embed.ly', 'embedly', 'pinterestbot', 'redditbot',
    'skypeuripreview', 'vkshare', 'w3c_validator', 'outbrain', 'quora link preview',
  ].join('|'),
  'i',
);

/** Robinet générique (hors navigateurs) : crawlers, scripts, clients HTTP. */
const GENERIC_BOT_UA = new RegExp(
  [
    'bot', 'crawler', 'spider', 'scrapy', 'python', 'requests', 'httpx', 'aiohttp',
    'curl', 'wget', 'go-http-client', 'java/', 'okhttp', 'node-fetch', 'axios',
    'undici', 'libwww', 'perl', 'ruby', 'php/', 'powershell', 'headless', 'phantomjs',
    'puppeteer', 'playwright', 'selenium', 'webdriver', 'httpclient', 'postman',
    'insomnia', 'apify', 'scraper',
  ].join('|'),
  'i',
);

/** Application de bureau Electron (ne doit jamais être bloquée). */
const DESKTOP_APP_UA = /EduGestPC\/|Electron\//i;

/** Fichiers statiques servis sans contrôle UA (images, polices, sons, CSS/JS). */
const STATIC_ASSET_RE =
  /\.(?:png|jpe?g|gif|webp|avif|svg|ico|css|js|mjs|cjs|map|woff2?|ttf|otf|eot|mp3|wav|m4a|ogg|mp4|webm|webmanifest)$/i;

/** Chemins pièges : sondages de vulnérabilités classiques (aucune route réelle). */
const TRAP_PATH_RE =
  /^\/(?:wp-admin|wp-login\.php|wp-content|wp-includes|wordpress|xmlrpc\.php|phpmyadmin|pma|myadmin|adminer|adminer\.php|\.env|\.git|\.svn|\.hg|\.DS_Store|\.aws|\.ssh|config\.php|configuration\.php|vendor\/|composer\.json|package\.json|backup|dump\.sql|db\.sql|api\/__trap)(?:\/|$|\?)/i;

/** Pages et API qui ne doivent jamais être indexées. */
const NOINDEX_PREFIXES = ['/api/', '/find-child', '/verify/', '/create-school', '/subscription-required'];

export type UaVerdict =
  | 'empty' | 'ai-scraper' | 'allowed-bot' | 'browser' | 'desktop-app' | 'other';

export function classifyUserAgent(uaRaw: string | null | undefined): UaVerdict {
  const ua = (uaRaw || '').trim();
  if (!ua) return 'empty';
  if (DESKTOP_APP_UA.test(ua)) return 'desktop-app';
  if (AI_SCRAPER_UA.test(ua)) return 'ai-scraper';
  if (ALLOWED_BOT_UA.test(ua)) return 'allowed-bot';
  if (/^Mozilla\/5\.0/i.test(ua)) return 'browser';
  return 'other';
}

export function isGenericBot(uaRaw: string | null | undefined): boolean {
  const ua = (uaRaw || '').trim();
  if (!ua) return true;
  if (DESKTOP_APP_UA.test(ua)) return false;
  if (/^Mozilla\/5\.0/i.test(ua)) return false;
  return GENERIC_BOT_UA.test(ua);
}

export function isStaticAsset(pathname: string): boolean {
  return STATIC_ASSET_RE.test(pathname);
}

export function isTrapPath(pathname: string): boolean {
  return TRAP_PATH_RE.test(pathname);
}

/** Routes qui ne doivent jamais être bloquées par le filtre UA (webhooks, sync, desktop). */
export function isMachineEndpoint(pathname: string): boolean {
  return (
    pathname.startsWith('/api/payments/webhook') ||
    pathname.startsWith('/api/whatsapp') ||
    pathname.startsWith('/api/sync') ||
    pathname.startsWith('/api/desktop')
  );
}

export function isApiPath(pathname: string): boolean {
  return pathname === '/api' || pathname.startsWith('/api/');
}

export function isPublicApiPath(pathname: string): boolean {
  return pathname.startsWith('/api/public/') || pathname.startsWith('/api/book/narration');
}

export function shouldNoindex(pathname: string): boolean {
  return NOINDEX_PREFIXES.some((p) => pathname === p || pathname.startsWith(p.endsWith('/') ? p : p + '/') || pathname === p.replace(/\/$/, ''));
}

export function getBucket(pathname: string): RequestBucket {
  if (pathname.startsWith('/api/book/narration')) return 'book-audio';
  if (pathname.startsWith('/api/public/')) return 'public-api';
  if (isApiPath(pathname)) return 'api';
  return 'page';
}

// ─── Identification du client ────────────────────────────────────────────────

export function getClientIp(headers: Headers): string {
  const cf = headers.get('cf-connecting-ip');
  if (cf) return cf.trim();
  const xff = headers.get('x-forwarded-for');
  if (xff) {
    const first = xff.split(',')[0]?.trim();
    if (first) return first;
  }
  const real = headers.get('x-real-ip');
  if (real) return real.trim();
  return 'local';
}

/** En local / derrière un proxy sans IP réelle : on ne bannit pas (sinon tout le monde saute). */
export function isLoopbackIp(ip: string): boolean {
  return (
    ip === 'local' || ip === 'unknown' || ip === '::1' || ip === '127.0.0.1' ||
    ip.startsWith('127.') || ip.startsWith('::ffff:127.') || ip.startsWith('10.') ||
    ip.startsWith('192.168.') || /^172\.(1[6-9]|2\d|3[01])\./.test(ip)
  );
}

// ─── État en mémoire (survit au HMR via globalThis) ──────────────────────────

interface RateEntry {
  windowStart: number;
  count: number;
  strikes: number;
  lastStrikeAt: number;
  bannedUntil: number;
}

type GuardState = {
  entries: Map<string, RateEntry>;
  lastPurge: number;
};

const GLOBAL_KEY = '__kelasi_bot_guard__';

function getState(): GuardState {
  const g = globalThis as unknown as Record<string, GuardState | undefined>;
  if (!g[GLOBAL_KEY]) {
    g[GLOBAL_KEY] = { entries: new Map(), lastPurge: 0 };
  }
  return g[GLOBAL_KEY] as GuardState;
}

const BAN_BASE_MS = 10 * 60_000; // 10 min
const BAN_MAX_MS = 24 * 60 * 60_000; // 24 h
const STRIKE_DECAY_MS = 10 * 60_000; // au-delà, on repart à zéro

export interface GuardDecision {
  blocked: boolean;
  status?: 403 | 429;
  retryAfterSec?: number;
  reason?: string;
}

function purgeIfNeeded(state: GuardState, now: number) {
  if (now - state.lastPurge < 60_000) return;
  state.lastPurge = now;
  for (const [key, entry] of state.entries) {
    const stale =
      now - entry.windowStart > 60_000 &&
      now - entry.lastStrikeAt > STRIKE_DECAY_MS &&
      entry.bannedUntil <= now;
    if (stale) state.entries.delete(key);
  }
}

/** IP bannie temporairement ? */
export function checkBan(ip: string): GuardDecision {
  if (isLoopbackIp(ip)) return { blocked: false };
  const state = getState();
  const now = Date.now();
  const entry = state.entries.get(`ban:${ip}`);
  if (entry && entry.bannedUntil > now) {
    return {
      blocked: true,
      status: 403,
      retryAfterSec: Math.ceil((entry.bannedUntil - now) / 1000),
      reason: 'banned',
    };
  }
  return { blocked: false };
}

/** Applique un bannissement temporaire avec strikes croissants (10 min, 20 min, 40 min… max 24 h). */
export function banIp(ip: string, reason: string): void {
  if (isLoopbackIp(ip)) return;
  const state = getState();
  const now = Date.now();
  const key = `ban:${ip}`;
  const entry = state.entries.get(key) ?? {
    windowStart: now, count: 0, strikes: 0, lastStrikeAt: 0, bannedUntil: 0,
  };
  if (now - entry.lastStrikeAt > STRIKE_DECAY_MS && entry.bannedUntil <= now) {
    entry.strikes = 0;
  }
  entry.strikes += 1;
  entry.lastStrikeAt = now;
  const duration = Math.min(BAN_BASE_MS * 2 ** (entry.strikes - 1), BAN_MAX_MS);
  entry.bannedUntil = now + duration;
  state.entries.set(key, entry);
  console.warn(`[bot-guard] IP bannie ${Math.round(duration / 1000)}s (${reason})`);
}

/** Fenêtre fixe par IP + bucket. Retourne une décision 429 si le seuil est dépassé. */
export function checkRateLimit(ip: string, bucket: RequestBucket): GuardDecision {
  const { limit, windowMs } = RATE_LIMITS[bucket];
  const state = getState();
  const now = Date.now();
  purgeIfNeeded(state, now);

  const key = `${bucket}:${ip}`;
  let entry = state.entries.get(key);
  if (!entry || now - entry.windowStart >= windowMs) {
    entry = entry ?? { windowStart: now, count: 0, strikes: 0, lastStrikeAt: 0, bannedUntil: 0 };
    entry.windowStart = now;
    entry.count = 0;
  }
  entry.count += 1;
  state.entries.set(key, entry);

  if (entry.count > limit) {
    const retryAfterSec = Math.max(1, Math.ceil((entry.windowStart + windowMs - now) / 1000));
    // Un client qui explose largement le plafond (≥ 3×) déclenche un bannissement temporaire.
    if (entry.count >= limit * 3 && !isLoopbackIp(ip)) {
      banIp(ip, `rate-limit ${bucket}`);
    }
    return { blocked: true, status: 429, retryAfterSec, reason: `rate-limit:${bucket}` };
  }
  return { blocked: false };
}

/** Utilitaire de test : vide l'état en mémoire. */
export function resetGuardState(): void {
  const g = globalThis as unknown as Record<string, GuardState | undefined>;
  g[GLOBAL_KEY] = { entries: new Map(), lastPurge: 0 };
}
