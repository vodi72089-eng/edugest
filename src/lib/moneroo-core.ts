/**
 * Moneroo (agrégateur de paiement) - logique PURE, sans base de données ni
 * réseau : vérification de signature et normalisation des événements.
 *
 * Le webhook Moneroo est PARTIEL (id, montant, devise, statut) : l'appelant
 * doit refetcher l'état complet auprès de l'API avant de changer un solde.
 */
import crypto from 'node:crypto';

export type MonerooEventStatus = 'SUCCESS' | 'FAILED' | 'PENDING';

export interface MonerooEvent {
  /** Événement brut Moneroo (ex. payment.success). */
  event: string;
  /** Référence interne Kelasi (metadata.reference). */
  reference: string | null;
  /** Identifiant de paiement Moneroo (data.id). */
  gatewayTransactionId: string | null;
  status: MonerooEventStatus;
  amount: number | null;
  currency: string | null;
}

/** Signature X-Moneroo-Signature = HMAC-SHA256 hexadécimal du corps brut. */
export function verifyMonerooSignature(
  rawBody: string,
  signature: string | null | undefined,
  secret: string | null | undefined
): boolean {
  if (!secret || !signature || !rawBody) return false;
  const provided = signature.trim().replace(/^sha256=/i, '').toLowerCase();
  if (!/^[0-9a-f]{64}$/.test(provided)) return false;
  const expected = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
  const a = Buffer.from(provided, 'hex');
  const b = Buffer.from(expected, 'hex');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

/** Lit metadata en objet {clé: valeur} ou en tableau [{key, value}]. */
function readMetadata(metadata: unknown): Record<string, string> {
  if (!metadata) return {};
  if (Array.isArray(metadata)) {
    const out: Record<string, string> = {};
    for (const item of metadata) {
      if (item && typeof item === 'object' && 'key' in item) {
        const k = String((item as { key: unknown }).key);
        const v = (item as { value?: unknown }).value;
        if (v !== undefined && v !== null) out[k] = String(v);
      }
    }
    return out;
  }
  if (typeof metadata === 'object') {
    const out: Record<string, string> = {};
    for (const [k, v] of Object.entries(metadata as Record<string, unknown>)) {
      if (v !== undefined && v !== null) out[k] = String(v);
    }
    return out;
  }
  return {};
}

function toStatus(event: string, dataStatus: unknown): MonerooEventStatus {
  // data.status (état réel du paiement) prime sur le nom de l'événement.
  const fromData = String(dataStatus ?? '').toLowerCase();
  if (fromData) {
    if (fromData.includes('success')) return 'SUCCESS';
    if (fromData.includes('fail') || fromData.includes('cancel')) return 'FAILED';
    if (fromData.includes('pending') || fromData.includes('initiat')) return 'PENDING';
  }
  const fromEvent = event.toLowerCase();
  if (fromEvent.includes('success')) return 'SUCCESS';
  if (fromEvent.includes('failed') || fromEvent.includes('cancel')) return 'FAILED';
  return 'PENDING';
}

/** Normalise un payload de webhook Moneroo vers le format interne. */
export function parseMonerooEvent(payload: Record<string, unknown>): MonerooEvent {
  const event = typeof payload.event === 'string' ? payload.event : '';
  const data = (payload.data && typeof payload.data === 'object' ? payload.data : {}) as Record<string, unknown>;
  const metadata = readMetadata(data.metadata);
  const amountRaw = Number(data.amount);

  return {
    event,
    reference: metadata.reference || metadata.payment_reference || null,
    gatewayTransactionId: data.id != null ? String(data.id) : null,
    status: toStatus(event, data.status),
    amount: data.amount != null && Number.isFinite(amountRaw) ? amountRaw : null,
    currency: typeof data.currency === 'string' && data.currency ? data.currency.toUpperCase() : null,
  };
}
