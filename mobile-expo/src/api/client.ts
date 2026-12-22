/**
 * Client HTTP — équivalent mobile de `authFetch` (web).
 *
 * Auth : le web utilise un cookie httpOnly ; **le mobile utilise Bearer**
 * (`/api/auth` avec `client: 'mobile'` renvoie le jeton — offre Professionnel
 * et plus, cf. `MOBILE_ELIGIBLE_TIERS` côté serveur).
 *
 * Règles :
 *  - une seule porte d'entrée réseau (`apiFetch`) : pas de `fetch` brut ailleurs ;
 *  - toute erreur devient une `ApiError` exploitable par l'UI (message serveur) ;
 *  - un 401 notifie la couche session (déconnexion propre, jamais d'écran figé).
 */
import Constants from 'expo-constants';

const DEFAULT_API_URL = 'https://edugest.app';

function resolveBaseUrl(): string {
  const fromEnv = process.env.EXPO_PUBLIC_API_URL;
  if (fromEnv) return fromEnv.replace(/\/$/, '');
  const fromConfig = (Constants.expoConfig?.extra as { apiUrl?: string } | undefined)?.apiUrl;
  return (fromConfig ?? DEFAULT_API_URL).replace(/\/$/, '');
}

export const API_URL = resolveBaseUrl();

const REQUEST_TIMEOUT_MS = 20000;

/** Jeton courant (posé par le store de session). */
let authToken: string | null = null;
export function setAuthToken(token: string | null) {
  authToken = token;
}

type UnauthorizedListener = () => void;
const unauthorizedListeners = new Set<UnauthorizedListener>();
/** Abonnement à la perte de session (401) — utilisé par le store. */
export function onUnauthorized(listener: UnauthorizedListener): () => void {
  unauthorizedListeners.add(listener);
  return () => unauthorizedListeners.delete(listener);
}

export class ApiError extends Error {
  status: number;
  /** `true` quand le serveur exige un forfait supérieur (403 subscriptionRequired). */
  subscriptionRequired: boolean;
  /** `true` quand l'app mobile est refusée au forfait de l'école. */
  mobileAccessDenied: boolean;
  payload: unknown;

  constructor(message: string, status: number, payload?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.payload = payload;
    const p = (payload ?? {}) as Record<string, unknown>;
    this.subscriptionRequired = Boolean(p.subscriptionRequired);
    this.mobileAccessDenied = Boolean(p.mobileAccessDenied);
  }
}

export type QueryParams = Record<string, string | number | boolean | undefined | null>;

export function toQuery(params?: QueryParams): string {
  if (!params) return '';
  const entries = Object.entries(params).filter(
    ([, v]) => v !== undefined && v !== null && v !== '',
  );
  if (entries.length === 0) return '';
  return (
    '?' +
    entries
      .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`)
      .join('&')
  );
}

interface ApiFetchOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  query?: QueryParams;
  body?: unknown;
  /** Requête sans jeton (login, endpoints publics). */
  anonymous?: boolean;
  signal?: AbortSignal;
}

export async function apiFetch<T = unknown>(
  path: string,
  opts: ApiFetchOptions = {},
): Promise<T> {
  const { method = 'GET', query, body, anonymous } = opts;
  const url = `${API_URL}${path}${toQuery(query)}`;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  // Annulation externe (démontage d'écran) : on la propage à la requête.
  const onExternalAbort = () => controller.abort();
  opts.signal?.addEventListener('abort', onExternalAbort);

  let response: Response;
  try {
    response = await fetch(url, {
      method,
      headers: {
        Accept: 'application/json',
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...(authToken && !anonymous ? { Authorization: `Bearer ${authToken}` } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });
  } catch (error) {
    clearTimeout(timeout);
    opts.signal?.removeEventListener('abort', onExternalAbort);
    const aborted = (error as { name?: string })?.name === 'AbortError';
    throw new ApiError(
      aborted ? 'Le serveur met trop de temps à répondre.' : 'Connexion impossible. Vérifiez votre réseau.',
      0,
      { cause: error },
    );
  } finally {
    clearTimeout(timeout);
    opts.signal?.removeEventListener('abort', onExternalAbort);
  }

  const text = await response.text();
  let parsed: unknown = null;
  if (text) {
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = { raw: text };
    }
  }

  if (!response.ok) {
    const payload = (parsed ?? {}) as Record<string, unknown>;
    const message =
      (typeof payload.error === 'string' && payload.error) ||
      (typeof payload.message === 'string' && payload.message) ||
      `Erreur ${response.status}`;
    if (response.status === 401 && !anonymous) {
      unauthorizedListeners.forEach((l) => l());
    }
    throw new ApiError(message, response.status, parsed);
  }

  return parsed as T;
}

/** Les routes renvoient soit `{ data }`, soit un tableau/objet nu (ex. /api/debts). */
export function unwrap<T>(payload: unknown): T {
  if (payload && typeof payload === 'object' && 'data' in (payload as Record<string, unknown>)) {
    return (payload as { data: T }).data;
  }
  return payload as T;
}

export async function apiGet<T>(path: string, query?: QueryParams, signal?: AbortSignal): Promise<T> {
  return apiFetch<T>(path, { query, signal });
}

export async function apiPost<T>(path: string, body?: unknown, query?: QueryParams): Promise<T> {
  return apiFetch<T>(path, { method: 'POST', body, query });
}

export async function apiPut<T>(path: string, body?: unknown): Promise<T> {
  return apiFetch<T>(path, { method: 'PUT', body });
}

export async function apiDelete<T>(path: string, query?: QueryParams): Promise<T> {
  return apiFetch<T>(path, { method: 'DELETE', query });
}
