import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { requirePermission, verifySchoolAccess, sanitizeError } from '@/lib/auth';
import { parseCsv, normalizeHeader } from '@/lib/csv';

// ─── /api/payment-transactions/reconcile — rapprochement Mobile Money ───────
// Le webhook encaisse ; personne ne traite l'argent qui N'ARRIVE PAS : une
// transaction opérateur sans élève, un doublon, un échec, un montant différent.
// POST { csv, schoolId? } : importe un relevé M-Pesa / Orange Money / Airtel
// (CSV) et le confronte aux PaymentTransaction de l'école. LECTURE SEULE :
// aucune écriture en base, le caissier décide ensuite.
//
// Colonnes reconnues (en-tête libre, alias français/anglais) :
//   référence : reference, ref, transactionid, id, transaction
//   montant   : amount, montant
//   devise    : currency, devise, monnaie
//   téléphone : phone, telephone, msisdn, payer
//   date      : date, dateoperation, transactiondate
//
// Classements : MATCHED, MATCHED_FUZZY, AMOUNT_MISMATCH, STATUS_CONFLICT,
// DUPLICATE_STATEMENT, UNMATCHED_STATEMENT (+ transactions sans relevé).

const HEADERS: Record<string, string> = {
  reference: 'reference', ref: 'reference', transactionid: 'reference', id: 'reference', transaction: 'reference',
  amount: 'amount', montant: 'amount',
  currency: 'currency', devise: 'currency', monnaie: 'currency',
  phone: 'phone', telephone: 'phone', msisdn: 'phone', payer: 'phone',
  date: 'date', dateoperation: 'date', transactiondate: 'date',
};

const digits = (s: string | null | undefined): string => (s || '').replace(/\D/g, '');
const phoneTail = (s: string | null | undefined): string => digits(s).slice(-9);

export async function POST(request: NextRequest) {
  try {
    const authResult = await requirePermission(request, 'payments:read');
    if ('error' in authResult) return authResult.error;
    const { user } = authResult;

    const body = await request.json();
    const schoolId = String(body.schoolId || user.schoolId || '');
    if (!schoolId) return NextResponse.json({ error: 'schoolId requis' }, { status: 400 });
    if (!verifySchoolAccess(user, schoolId)) {
      return NextResponse.json({ error: 'Accès non autorisé à cette école' }, { status: 403 });
    }

    const csv = String(body.csv || '');
    if (!csv.trim()) return NextResponse.json({ error: 'csv vide' }, { status: 400 });

    const rows = parseCsv(csv);
    if (rows.length < 2) return NextResponse.json({ error: 'CSV sans données' }, { status: 400 });
    const headers = rows[0].map(normalizeHeader);
    const idx = (key: string) => headers.findIndex((h) => HEADERS[h] === key);

    const iRef = idx('reference');
    const iAmount = idx('amount');
    const iCurrency = idx('currency');
    const iPhone = idx('phone');
    const iDate = idx('date');
    if (iRef < 0 && iAmount < 0) {
      return NextResponse.json(
        { error: "Le relevé doit contenir au moins une colonne référence ou montant" },
        { status: 400 }
      );
    }

    // Transactions de l'école (bornées : les plus récentes).
    const transactions = await db.paymentTransaction.findMany({
      where: { schoolId },
      orderBy: { initiatedAt: 'desc' },
      take: 5000,
      select: {
        id: true, reference: true, gatewayTransactionId: true, gatewayType: true,
        amount: true, currency: true, status: true, customerPhone: true,
        customerName: true, initiatedAt: true, studentId: true,
      },
    });

    const byGatewayId = new Map<string, typeof transactions[number]>();
    for (const t of transactions) {
      if (t.gatewayTransactionId) byGatewayId.set(t.gatewayTransactionId.trim().toLowerCase(), t);
    }

    const matchedTxIds = new Set<string>();
    const seenRefs = new Set<string>();
    const lines: Array<Record<string, unknown>> = [];

    for (let i = 0; i < rows.length - 1; i++) {
      const cells = rows[i + 1];
      const get = (j: number) => (j >= 0 ? (cells[j] || '').trim() : '');
      const reference = get(iRef);
      const amountRaw = get(iAmount).replace(/\s/g, '').replace(',', '.');
      const amount = amountRaw ? Number(amountRaw) : null;
      const currency = get(iCurrency).toUpperCase() || null;
      const phone = get(iPhone);
      const date = get(iDate);

      const base = { line: i + 2, reference, amount, currency, phone, date };

      if (reference && seenRefs.has(reference.toLowerCase())) {
        lines.push({ ...base, classification: 'DUPLICATE_STATEMENT', message: 'Référence présente plusieurs fois dans le relevé' });
        continue;
      }
      if (reference) seenRefs.add(reference.toLowerCase());

      // 1) Correspondance exacte par ID passerelle.
      let tx = reference ? byGatewayId.get(reference.toLowerCase()) : undefined;
      let matchKind: 'exact' | 'fuzzy' | null = tx ? 'exact' : null;

      // 2) Correspondance approximative : montant + devise + fin du téléphone.
      if (!tx && amount !== null) {
        tx = transactions.find(
          (t) =>
            !matchedTxIds.has(t.id) &&
            Math.abs(t.amount - amount) < 0.01 &&
            (!currency || t.currency.toUpperCase() === currency) &&
            (!phone || !t.customerPhone || phoneTail(t.customerPhone) === phoneTail(phone))
        );
        if (tx) matchKind = 'fuzzy';
      }

      if (!tx) {
        lines.push({ ...base, classification: 'UNMATCHED_STATEMENT', message: 'Aucune transaction correspondante dans l\u2019app' });
        continue;
      }
      matchedTxIds.add(tx.id);

      const amountMismatch = amount !== null && Math.abs(tx.amount - amount) > 0.01;
      let classification: string;
      let message: string | null = null;
      if (amountMismatch) {
        classification = 'AMOUNT_MISMATCH';
        message = `Relevé : ${amount} ${currency || ''} · app : ${tx.amount} ${tx.currency}`;
      } else if (tx.status === 'FAILED' || tx.status === 'CANCELLED') {
        classification = 'STATUS_CONFLICT';
        message = `Argent reçu mais transaction ${tx.status} dans l'app`;
      } else if (tx.status === 'SUCCESS') {
        classification = 'MATCHED';
      } else {
        classification = 'MATCHED_PENDING';
        message = `Statut app : ${tx.status} — à vérifier/créditer`;
      }
      if (matchKind === 'fuzzy' && classification === 'MATCHED') classification = 'MATCHED_FUZZY';

      lines.push({
        ...base,
        classification,
        message,
        transaction: {
          id: tx.id, reference: tx.reference, gatewayType: tx.gatewayType,
          amount: tx.amount, currency: tx.currency, status: tx.status,
          customerName: tx.customerName, studentId: tx.studentId, initiatedAt: tx.initiatedAt,
        },
      });
    }

    // Transactions de l'app sans ligne de relevé (argent annoncé, jamais retrouvé).
    const unmatchedTransactions = transactions
      .filter((t) => !matchedTxIds.has(t.id) && t.status !== 'FAILED' && t.status !== 'CANCELLED')
      .slice(0, 200)
      .map((t) => ({
        id: t.id, reference: t.reference, gatewayType: t.gatewayType,
        amount: t.amount, currency: t.currency, status: t.status,
        customerName: t.customerName, initiatedAt: t.initiatedAt,
      }));

    const count = (c: string) => lines.filter((l) => l.classification === c).length;
    const summary = {
      statementLines: lines.length,
      matched: count('MATCHED') + count('MATCHED_FUZZY') + count('MATCHED_PENDING'),
      matchedExact: count('MATCHED') + count('MATCHED_PENDING'),
      matchedFuzzy: count('MATCHED_FUZZY'),
      amountMismatch: count('AMOUNT_MISMATCH'),
      statusConflict: count('STATUS_CONFLICT'),
      duplicateStatement: count('DUPLICATE_STATEMENT'),
      unmatchedStatement: count('UNMATCHED_STATEMENT'),
      unmatchedTransactions: unmatchedTransactions.length,
    };

    return NextResponse.json({ data: { summary, lines, unmatchedTransactions } });
  } catch (error) {
    console.error('[Reconcile] error:', error);
    return NextResponse.json({ error: sanitizeError(error) }, { status: 500 });
  }
}
