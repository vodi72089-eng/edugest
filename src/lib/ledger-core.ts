/**
 * Grand livre en double écriture - logique PURE (aucune base de données).
 *
 * Principe non custodial : le grand livre enregistre QUI doit/paie/alloue,
 * il ne détient jamais l'argent. Les fonds restent chez l'agrégateur ou sur
 * le compte marchand de l'école.
 *
 * Chaque événement écrit au moins deux lignes (DEBIT et CREDIT de même
 * montant). Un événement n'est appliqué qu'une fois (clé d'idempotence).
 */

export type LedgerDirection = 'DEBIT' | 'CREDIT';

export interface LedgerLine {
  /** Compte au format `famille:identifiants` (ex. school:abc:fees). */
  account: string;
  direction: LedgerDirection;
  amount: number;
}

export type LedgerValidation = { ok: true } | { ok: false; error: string };

const EPSILON = 0.005;

export function sumByDirection(lines: LedgerLine[]): { debit: number; credit: number } {
  let debit = 0;
  let credit = 0;
  for (const line of lines) {
    if (line.direction === 'DEBIT') debit += line.amount;
    else credit += line.amount;
  }
  return { debit, credit };
}

/** Une écriture valide : >= 2 lignes, comptes non vides, montants > 0, équilibrée. */
export function validateLedgerLines(lines: LedgerLine[]): LedgerValidation {
  if (!Array.isArray(lines) || lines.length < 2) {
    return { ok: false, error: 'Au moins deux lignes sont requises (débit et crédit)' };
  }
  for (const line of lines) {
    if (!line.account || !line.account.trim()) {
      return { ok: false, error: 'Compte manquant sur une ligne' };
    }
    if (line.direction !== 'DEBIT' && line.direction !== 'CREDIT') {
      return { ok: false, error: `Sens invalide: ${String(line.direction)}` };
    }
    if (!Number.isFinite(line.amount) || line.amount <= 0) {
      return { ok: false, error: `Montant invalide: ${line.amount}` };
    }
  }
  const { debit, credit } = sumByDirection(lines);
  if (Math.abs(debit - credit) > EPSILON) {
    return { ok: false, error: `Écriture déséquilibrée: débit ${debit} ≠ crédit ${credit}` };
  }
  return { ok: true };
}

/**
 * Nommage des comptes. Stables : ils servent de clé d'agrégation.
 */
export const ledgerAccounts = {
  /** Encaissement en attente de règlement (fonds chez l'agrégateur, PAS chez nous).
   *  La devise fait partie de la clé : on ne mélange jamais deux monnaies. */
  gatewayClearing: (gateway: string, currency?: string) =>
    `gateway:${gateway.toLowerCase()}:clearing${currency ? `:${currency.toUpperCase()}` : ''}`,
  /** Créances de frais scolaires d'une école. */
  schoolFeesReceivable: (schoolId: string) => `school:${schoolId}:fees_receivable`,
  /** Créance par élève (dette de scolarité). */
  studentReceivable: (schoolId: string, studentId: string) => `school:${schoolId}:student:${studentId}:receivable`,
  /** Revenu d'abonnement de la plateforme. */
  platformRevenue: () => 'platform:subscription_revenue',
  /** Recharge parent en prépaiement (registre seulement, pas de garde). */
  parentPrepaid: (schoolId: string, studentId: string) => `school:${schoolId}:student:${studentId}:prepaid`,
} as const;
