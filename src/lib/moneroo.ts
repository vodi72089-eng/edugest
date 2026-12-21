/**
 * Client Moneroo (agrégateur de paiement) - appels réseau.
 *
 * La clé secrète reste côté serveur : ce module n'est jamais importé par un
 * composant client. Le webhook est vérifié et normalisé par moneroo-core.ts.
 */
import {
  verifyMonerooSignature,
  parseMonerooEvent,
  type MonerooEvent,
} from './moneroo-core';

export type { MonerooEvent };

const MONEROO_API = (process.env.MONEROO_BASE_URL || 'https://api.moneroo.io').replace(/\/+$/, '');
const REQUEST_TIMEOUT_MS = 20_000;

export interface MonerooCustomer {
  email: string;
  firstName: string;
  lastName: string;
  phone?: string;
}

export interface InitializeMonerooInput {
  /** Clé secrète marchand Moneroo (Bearer). */
  secretKey: string;
  amount: number;
  currency: string;
  description: string;
  returnUrl: string;
  customer: MonerooCustomer;
  /** Paires clé-valeur (valeurs chaînes uniquement, exigence Moneroo). */
  metadata?: Record<string, string>;
  /** Méthodes autorisées (ex. orange_money_cd, mtn_momo_cd, card). */
  methods?: string[];
  /** Restreint la page de paiement à un pays (ISO 3166-1 alpha-2). */
  restrictCountryCode?: string;
}

export interface InitializeMonerooResult {
  success: boolean;
  /** Identifiant Moneroo du paiement (à stocker comme gatewayTransactionId). */
  paymentId?: string;
  /** URL de checkout hébergé vers laquelle rediriger le payeur. */
  checkoutUrl?: string;
  message?: string;
}

/** Crée un paiement hébergé chez Moneroo. */
export async function initializeMonerooPayment(
  input: InitializeMonerooInput
): Promise<InitializeMonerooResult> {
  if (!input.secretKey) {
    return { success: false, message: 'Clé secrète Moneroo absente' };
  }

  const body: Record<string, unknown> = {
    amount: Math.round(input.amount),
    currency: input.currency,
    description: input.description.slice(0, 255),
    return_url: input.returnUrl,
    customer: {
      email: input.customer.email,
      first_name: input.customer.firstName,
      last_name: input.customer.lastName,
      ...(input.customer.phone ? { phone: input.customer.phone } : {}),
    },
    metadata: input.metadata ?? {},
  };
  if (input.methods && input.methods.length > 0) body.methods = input.methods;
  if (input.restrictCountryCode) body.restrict_country_code = input.restrictCountryCode;

  try {
    const response = await fetch(`${MONEROO_API}/v1/payments/initialize`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${input.secretKey}`,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    const data = await response.json().catch(() => ({}));
    const checkoutUrl = data?.data?.checkout_url;
    if (!response.ok || !checkoutUrl) {
      return {
        success: false,
        message: data?.message || `Erreur Moneroo (HTTP ${response.status})`,
      };
    }
    return {
      success: true,
      paymentId: data.data.id != null ? String(data.data.id) : undefined,
      checkoutUrl: String(checkoutUrl),
    };
  } catch (error) {
    return {
      success: false,
      message: error instanceof Error ? error.message : 'Erreur réseau Moneroo',
    };
  }
}

/**
 * Récupère l'état COMPLET d'un paiement (le webhook Moneroo est partiel).
 * Retourne null si introuvable ou en cas d'erreur réseau.
 */
export async function fetchMonerooPayment(
  secretKey: string,
  paymentId: string
): Promise<Record<string, unknown> | null> {
  if (!secretKey || !paymentId) return null;
  try {
    const response = await fetch(`${MONEROO_API}/v1/payments/${encodeURIComponent(paymentId)}`, {
      headers: { Authorization: `Bearer ${secretKey}`, Accept: 'application/json' },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    if (!response.ok) return null;
    const data = await response.json().catch(() => null);
    return (data?.data as Record<string, unknown>) ?? null;
  } catch {
    return null;
  }
}

/** Vérifie l'en-tête X-Moneroo-Signature (HMAC-SHA256 du corps brut). */
export function verifyMonerooWebhook(
  rawBody: string,
  signature: string | null | undefined,
  secret: string | null | undefined
): boolean {
  return verifyMonerooSignature(rawBody, signature, secret);
}

/** Normalise un payload de webhook Moneroo. */
export function parseMonerooWebhook(payload: Record<string, unknown>): MonerooEvent {
  return parseMonerooEvent(payload);
}
