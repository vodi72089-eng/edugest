#!/usr/bin/env node
/**
 * Kelasi 360 - tests du socle paiement non custodial (Moneroo + grand livre).
 *
 * Fonctions PURES testées (aucune base de données) :
 *   - src/lib/moneroo-core.ts : signature HMAC et normalisation d'événement
 *   - src/lib/ledger-core.ts  : validation d'écritures en double écriture
 *
 * Usage : node --test scripts/payment-tests/run-payment-tests.mjs
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';

import {
  verifyMonerooSignature,
  parseMonerooEvent,
} from '../../src/lib/moneroo-core.ts';
import {
  validateLedgerLines,
  sumByDirection,
} from '../../src/lib/ledger-core.ts';

// ── Moneroo : signature ─────────────────────────────────────────────────────
const SECRET = 'whsec_test_secret';
const BODY = JSON.stringify({ event: 'payment.success', data: { id: 'pay_123' } });
const GOOD_SIG = crypto.createHmac('sha256', SECRET).update(BODY).digest('hex');

test('signature HMAC valide acceptée', () => {
  assert.equal(verifyMonerooSignature(BODY, GOOD_SIG, SECRET), true);
});

test('signature avec préfixe sha256= acceptée', () => {
  assert.equal(verifyMonerooSignature(BODY, `sha256=${GOOD_SIG}`, SECRET), true);
});

test('signature invalide rejetée', () => {
  assert.equal(verifyMonerooSignature(BODY, 'deadbeef', SECRET), false);
});

test('corps modifié rejeté (pas de rejeu altéré)', () => {
  const tampered = BODY.replace('pay_123', 'pay_999');
  assert.equal(verifyMonerooSignature(tampered, GOOD_SIG, SECRET), false);
});

test('secret ou signature absents rejetés', () => {
  assert.equal(verifyMonerooSignature(BODY, GOOD_SIG, ''), false);
  assert.equal(verifyMonerooSignature(BODY, null, SECRET), false);
});

// ── Moneroo : normalisation d'événement ────────────────────────────────────
test('signature avec un mauvais secret rejetée', () => {
  assert.equal(verifyMonerooSignature(BODY, GOOD_SIG, 'whsec_autre'), false);
});

test('payment.success normalisé', () => {
  const e = parseMonerooEvent({
    event: 'payment.success',
    data: {
      id: 'pay_123',
      amount: 5000,
      currency: 'CDF',
      status: 'success',
      metadata: { reference: 'PAY-ABC' },
    },
  });
  assert.deepEqual(
    { ...e, event: undefined },
    { reference: 'PAY-ABC', gatewayTransactionId: 'pay_123', status: 'SUCCESS', amount: 5000, currency: 'CDF', event: undefined }
  );
});

test('payment.failed et payment.cancelled deviennent FAILED', () => {
  assert.equal(parseMonerooEvent({ event: 'payment.failed', data: { id: 'p1' } }).status, 'FAILED');
  assert.equal(parseMonerooEvent({ event: 'payment.cancelled', data: { id: 'p1' } }).status, 'FAILED');
});

test('payment.initiated reste PENDING', () => {
  assert.equal(parseMonerooEvent({ event: 'payment.initiated', data: { id: 'p1' } }).status, 'PENDING');
});

test('data.status prime sur le nom de l’événement', () => {
  // Événement trompeur : le statut réel du paiement fait foi.
  assert.equal(parseMonerooEvent({ event: 'payment.success', data: { id: 'p1', status: 'failed' } }).status, 'FAILED');
});

test('montant absent -> null', () => {
  assert.equal(parseMonerooEvent({ event: 'payment.success', data: { id: 'p1' } }).amount, null);
});

test('metadata en tableau de paires lue aussi', () => {
  const e = parseMonerooEvent({
    event: 'payment.success',
    data: { id: 'p2', metadata: [{ key: 'reference', value: 'PAY-XYZ' }] },
  });
  assert.equal(e.reference, 'PAY-XYZ');
});

test('montant non numérique -> null, devise en majuscules', () => {
  const e = parseMonerooEvent({ event: 'payment.success', data: { id: 'p3', amount: 'oops', currency: 'usd' } });
  assert.equal(e.amount, null);
  assert.equal(e.currency, 'USD');
});

// ── Grand livre : écritures équilibrées ────────────────────────────────────
test('écriture équilibrée acceptée', () => {
  const r = validateLedgerLines([
    { account: 'gateway:clearing', direction: 'DEBIT', amount: 5000 },
    { account: 'school:fees', direction: 'CREDIT', amount: 5000 },
  ]);
  assert.equal(r.ok, true);
});

test('écriture déséquilibrée rejetée', () => {
  const r = validateLedgerLines([
    { account: 'gateway:clearing', direction: 'DEBIT', amount: 5000 },
    { account: 'school:fees', direction: 'CREDIT', amount: 4999 },
  ]);
  assert.equal(r.ok, false);
});

test('montant négatif ou nul rejeté', () => {
  const neg = validateLedgerLines([
    { account: 'a', direction: 'DEBIT', amount: -1 },
    { account: 'b', direction: 'CREDIT', amount: -1 },
  ]);
  const zero = validateLedgerLines([
    { account: 'a', direction: 'DEBIT', amount: 0 },
    { account: 'b', direction: 'CREDIT', amount: 0 },
  ]);
  assert.equal(neg.ok, false);
  assert.equal(zero.ok, false);
});

test('moins de deux lignes rejeté', () => {
  const r = validateLedgerLines([{ account: 'a', direction: 'DEBIT', amount: 10 }]);
  assert.equal(r.ok, false);
});

test('compte vide rejeté', () => {
  const r = validateLedgerLines([
    { account: '  ', direction: 'DEBIT', amount: 10 },
    { account: 'b', direction: 'CREDIT', amount: 10 },
  ]);
  assert.equal(r.ok, false);
});

test('somme par sens', () => {
  const s = sumByDirection([
    { account: 'a', direction: 'DEBIT', amount: 1200 },
    { account: 'b', direction: 'CREDIT', amount: 1000 },
    { account: 'c', direction: 'CREDIT', amount: 200 },
  ]);
  assert.deepEqual(s, { debit: 1200, credit: 1200 });
});
