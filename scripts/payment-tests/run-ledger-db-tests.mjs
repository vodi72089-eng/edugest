#!/usr/bin/env node
/**
 * Kelasi 360 - test d'intégration du grand livre sur SQLite.
 *
 * Vérifie au niveau base de données l'invariant anti-double-comptage :
 *   @@unique([groupKey, lineNo])  -> un rejeu de webhook ne peut pas doubler.
 * Et le calcul de solde par agrégation (jamais une colonne stockée).
 *
 * Base : copie de db/desktop-template.db (aucune modification du template).
 * Usage : node scripts/payment-tests/run-ledger-db-tests.mjs
 */
import { createRequire } from 'node:module';
import { copyFileSync, rmSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const requireC = createRequire(import.meta.url);
const { PrismaClient } = requireC('../../src/generated/sqlite-client/index.js');

const SOURCE = join(process.cwd(), 'db', 'desktop-template.db');
const TEMP = join(process.env.TEMP || process.env.TMP || '.', `kelasi-ledger-test-${Date.now()}.db`);

let passed = 0;
let failed = 0;
function ok(name, cond, extra = '') {
  if (cond) { passed++; console.log(`  ✅ ${name}`); }
  else { failed++; console.log(`  ❌ ${name}${extra ? ` — ${extra}` : ''}`); }
}

if (!existsSync(SOURCE)) {
  console.error(`Template introuvable : ${SOURCE}`);
  process.exit(1);
}
copyFileSync(SOURCE, TEMP);

const prisma = new PrismaClient({ datasources: { db: { url: `file:${TEMP}` } }, log: [] });
const GROUP_A = `test:group-a:${Date.now()}`;
const GROUP_B = `test:group-b:${Date.now()}`;

try {
  console.log('\n🧪 Grand livre - intégration SQLite\n');

  await prisma.ledgerEntry.createMany({
    data: [
      { groupKey: GROUP_A, lineNo: 1, account: 'test:clearing', direction: 'DEBIT', amount: 5000, currency: 'CDF' },
      { groupKey: GROUP_A, lineNo: 2, account: 'test:fees', direction: 'CREDIT', amount: 5000, currency: 'CDF' },
    ],
  });
  ok('groupe équilibré inséré (2 lignes)', (await prisma.ledgerEntry.count({ where: { groupKey: GROUP_A } })) === 2);

  let duplicateRejected = false;
  try {
    await prisma.ledgerEntry.create({
      data: { groupKey: GROUP_A, lineNo: 1, account: 'test:clearing', direction: 'DEBIT', amount: 5000, currency: 'CDF' },
    });
  } catch (e) {
    duplicateRejected = e?.code === 'P2002';
  }
  ok('rejeu du même groupe refusé (P2002)', duplicateRejected);

  await prisma.ledgerEntry.createMany({
    data: [
      { groupKey: GROUP_B, lineNo: 1, account: 'test:clearing', direction: 'DEBIT', amount: 1200, currency: 'CDF' },
      { groupKey: GROUP_B, lineNo: 2, account: 'test:fees', direction: 'CREDIT', amount: 1200, currency: 'CDF' },
    ],
  });

  const rows = await prisma.ledgerEntry.groupBy({
    by: ['direction'],
    where: { account: 'test:fees' },
    _sum: { amount: true },
  });
  const credit = Number(rows.find((r) => r.direction === 'CREDIT')?._sum.amount ?? 0);
  ok('solde agrégé correct (6200 crédités)', credit === 6200, `reçu ${credit}`);

  const scoped = await prisma.ledgerEntry.findMany({ where: { groupKey: GROUP_B } });
  ok('lecture par groupe', scoped.length === 2);
} finally {
  await prisma.ledgerEntry.deleteMany({ where: { groupKey: { in: [GROUP_A, GROUP_B] } } }).catch(() => {});
  await prisma.$disconnect();
  rmSync(TEMP, { force: true });
}

console.log(`\n${passed} réussis, ${failed} échoués\n`);
process.exit(failed === 0 ? 0 : 1);
