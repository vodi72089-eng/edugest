/**
 * Grand livre en double écriture - couche base de données.
 *
 * NON CUSTODIAL : ce module n'enregistre que des mouvements comptables. Il
 * n'encaisse, ne détient et ne verse jamais d'argent : les fonds restent chez
 * l'agrégateur de paiement ou sur le compte marchand de l'école.
 *
 * Chaque événement est un groupe de lignes équilibrées identifié par une
 * `groupKey` unique : un rejeu de webhook ne peut pas doubler l'écriture
 * (@@unique([groupKey, lineNo])).
 */
import { db } from '@/lib/db';
import { validateLedgerLines, type LedgerLine } from './ledger-core';

export interface PostLedgerInput {
  /** Clé d'idempotence de l'événement (ex. payment:<transactionId>). */
  groupKey: string;
  schoolId?: string | null;
  studentId?: string | null;
  currency: string;
  memo?: string;
  createdBy?: string;
  lines: LedgerLine[];
}

export interface PostLedgerResult {
  posted: boolean;
  duplicate?: boolean;
}

function isUniqueViolation(error: unknown): boolean {
  return !!error && typeof error === 'object' && (error as { code?: string }).code === 'P2002';
}

/**
 * Enregistre un événement équilibré, au plus une fois.
 * Lève une erreur si l'écriture est invalide (déséquilibrée, montant <= 0…).
 */
export async function postLedger(input: PostLedgerInput): Promise<PostLedgerResult> {
  const validation = validateLedgerLines(input.lines);
  if (!validation.ok) throw new Error(`Écriture comptable invalide : ${validation.error}`);

  const existing = await db.ledgerEntry.findMany({
    where: { groupKey: input.groupKey },
    select: { lineNo: true },
  });
  if (existing.length > 0) {
    if (existing.length === input.lines.length) return { posted: false, duplicate: true };
    // Groupe partiel : jamais traité comme un doublon (le grand livre serait
    // déséquilibré pour toujours). Il faut une intervention explicite.
    throw new Error(
      `Écriture incomplète pour ${input.groupKey} : ${existing.length}/${input.lines.length} lignes`
    );
  }

  try {
    // Transaction : un groupe est appliqué entièrement ou pas du tout.
    await db.$transaction(
      input.lines.map((line, index) =>
        db.ledgerEntry.create({
          data: {
            groupKey: input.groupKey,
            lineNo: index + 1,
            schoolId: input.schoolId ?? null,
            studentId: input.studentId ?? null,
            account: line.account,
            direction: line.direction,
            amount: line.amount,
            currency: input.currency,
            memo: input.memo ?? null,
            createdBy: input.createdBy ?? 'system',
          },
        })
      )
    );
    return { posted: true };
  } catch (error) {
    // Course entre deux webhooks identiques : la contrainte unique tranche.
    if (isUniqueViolation(error)) return { posted: false, duplicate: true };
    throw error;
  }
}

/** Solde d'un compte : débits − crédits (calculé, jamais stocké). */
export async function getAccountBalance(
  account: string,
  currency?: string
): Promise<{ debit: number; credit: number; balance: number }> {
  const rows = await db.ledgerEntry.groupBy({
    by: ['direction'],
    where: { account, ...(currency ? { currency: currency.toUpperCase() } : {}) },
    _sum: { amount: true },
  });
  let debit = 0;
  let credit = 0;
  for (const row of rows) {
    if (row.direction === 'DEBIT') debit = Number(row._sum.amount ?? 0);
    else credit = Number(row._sum.amount ?? 0);
  }
  return { debit, credit, balance: debit - credit };
}

/** Dernières écritures d'une école (lecture seule, scopée). */
export async function getSchoolLedger(schoolId: string, limit = 100) {
  return db.ledgerEntry.findMany({
    where: { schoolId },
    orderBy: [{ createdAt: 'desc' }, { lineNo: 'asc' }],
    take: Math.min(Math.max(limit, 1), 500),
  });
}
