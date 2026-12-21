# Migration des paiements scolaires → agrégateur unique (Moneroo / Axa Zara)

Date : 2026-12-20 · Statut : **plan, aucun code modifié**.

## 1. Contexte et décision à confirmer

- L'app a aujourd'hui **une intégration directe par opérateur** : M-Pesa (STK Push), Orange Money (lien webpay), Airtel Money (OAuth), Visa/Mastercard (checkout hébergé, refus direct PAN), MANUAL (espèces/virement, toujours `PENDING`), plus Flutterwave/Bictorys retirés du catalogue.
- Confirmation via `src/app/api/payments/webhook?gateway=...` : HMAC par école, rapprochement ID passerelle puis référence, contrôle montant/devise, idempotence, mise à jour atomique `PaymentTransaction` + `PaymentRecord` + audit + notification.
- `wallet.axazara.com` est le **wallet Axa Zara** (solde/payout : Mobile Money, banque, crypto). L'**encaissement marchand** multi-moyens du même groupe est **Moneroo** (`docs.moneroo.io`, `api.moneroo.io`, `app.moneroo.io`) : +12 passerelles, +30 pays, +60 moyens, +50 devises.
- **À confirmer par l'utilisateur** : remplacer par Moneroo (encaissement) et non par le wallet (payout). Aucun MCP Moneroo/Wallet n'est connecté dans cet environnement ; l'intégration se fera via l'API REST documentée.

## 2. Périmètre

Remplacement complet demandé : suppression des types `MPESA`, `ORANGE_MONEY`, `AIRTEL_MONEY`, `VISA`, `MASTERCARD`, `FLUTTERWAVE`, `BICTORYS`. **Point ouvert** : supprimer aussi `MANUAL` ? Cela retire le suivi des espèces/virements validés par le caissier.

## 3. API Moneroo (vérifiée dans la doc)

- Initiation : `POST https://api.moneroo.io/v1/payments/initialize`, header `Authorization: Bearer <secret key>`.
  - Champs : `amount` (int), `currency`, `description`, `return_url`, `customer{email, first_name, last_name, phone?}`, `metadata` (strings), `methods?`, `restrict_country_code?` **ou** `restricted_phone?` (mutuellement exclusifs).
  - Réponse : `data.id`, `data.checkout_url`. Redirection client vers `checkout_url`.
- Webhook : events `payment.initiated|success|failed|cancelled`, payload `{ event, data:{ id, amount, currency, status } }`. **Le webhook est partiel : il faut refetch le statut complet via l'API avant de changer l'état.**
- Signature : header `X-Moneroo-Signature`, **HMAC-SHA256** du corps brut avec le secret configuré dans le dashboard (Developers → Webhooks). Répondre `200` ; sinon retry jusqu'à 3× (10 min).
- Retour navigateur : `return_url` reçoit `monerooPaymentId` + `monerooPaymentStatus` — **jamais faire confiance à ces paramètres** pour valider un paiement.

## 4. Modifications backend

1. `src/lib/payment-gateway.ts`
   - `GatewayType` réduit à `MONEROO` (et éventuellement `MANUAL` si conservé) ; `GATEWAY_INFO` / `AVAILABLE_GATEWAY_TYPES` ajustés, `RETIRED_GATEWAY_TYPES` supprimé avec le code mort.
   - `processMonerooPayment()` : appel `initialize`, `metadata = {reference, schoolId, paymentRecordId?, studentId?}`, `gatewayTransactionId = data.id`, `checkoutUrl = data.checkout_url`, statut `PENDING`.
   - Aucune donnée de carte ne transite par l'app (checkout hébergé).
2. `src/app/api/payments/webhook/route.ts`
   - Accepter `gateway=MONEROO` ; vérifier `X-Moneroo-Signature` avec `webhookSecret` déchiffré de la config ; mapper `event`/`data.status` vers `SUCCESS|FAILED|PENDING` ; **refetch du statut** (endpoint exact à confirmer dans la doc/dashboard) ; rapprochement `gatewayTransactionId`=`data.id` puis `reference` depuis metadata ; contrôle montant/devise ; idempotence ; update atomique + audit + notification ; `200` rapide.
3. Routes `initiate`, `online`, `verify`, abonnements (`__PLATFORM__`) : paramétrer le moyen/pays via `methods` ou `restrict_country_code`, et utiliser la config Moneroo (école ou plateforme).
4. `checkTransactionStatus()` : interroger Moneroo quand la transaction est `PENDING`.

## 5. Données

- Historical `PaymentTransaction.gatewayType` reste en chaîne : **aucune migration de schéma obligatoire**, les anciennes lignes restent lisibles pour les rapports.
- Script de migration (ex. `scripts/migrate-payments-moneroo.mjs`) : désactiver les anciennes `PaymentGatewayConfig`, créer une config `MONEROO` par école avec clé secrète + webhook secret chiffrés via `gateway-keys`, `isTestMode` paramétrable. **Dry-run puis exécution sur copie de la base** (template SQLite, et Postgres à faire sur machine équipée).
- `PaymentRecord.paymentMethod` historique conservé tel quel.

## 6. UI (système existant shadcn/tokens uniquement)

- « Config. Paiements » : une seule carte **Moneroo** (clé secrète, secret webhook, mode test, devise/pays/moyens autorisés). Retirer les cartes M-Pesa/Orange/Airtel/cartes/manuel.
- Déclenchement paiement : redirection vers `checkout_url` ; écran de retour « paiement en cours / vérification » qui interroge le serveur, jamais le paramètre de l'URL.
- Logo Moneroo dans `/public/logos/payment` ; reçus PDF inchangés.

## 7. Tests et portes de qualité

- Unitaires : signature HMAC valide/invalide, mapping des events, montant mismatch, idempotence (SUCCESS jamais rétrogradé).
- E2E : adapter `scripts/e2e-tests/run-money-loop.mjs` avec **mock Moneroo** (init + webhook signé) ; viser 20/20.
- Sécurité : 31/31 (`run-security-tests.mjs`), aucun secret dans les logs, pas de PAN.
- `npx tsc --noEmit` = 0, ESLint ciblé = 0, `npm run build` OK.

## 8. Ordre d'exécution

1. Confirmer Moneroo + fournir les clés sandbox (secret API + secret webhook) et la liste pays/devises.
2. Vérifier l'endpoint de récupération de statut dans la doc/dashboard (le webhook est partiel).
3. Écrire les tests (webhook signé, idempotence) → rouges.
4. Implémenter `processMonerooPayment` + webhook + migration → verts.
5. UI Config. Paiements + retour de paiement.
6. Dry-run migration sur copie, e2e, sécurité, build.
7. Bascule production : configurer le webhook dans le dashboard Moneroo (`https://<app>/api/payments/webhook?gateway=MONEROO`) puis activer.
8. **Aucun commit/push GitHub sans accord explicite.**

## 9. Risques

- Couverture CDF/RDC et pays visés à confirmer avec le compte Moneroo (les anciens Flutterwave/Bictorys avaient été retirés pour cette raison).
- Suppression de `MANUAL` = plus d'encaissement espèces suivi.
- Webhook partiel : obligation de refetch, sinon faux succès.
- Aucun MCP connecté : si l'utilisateur en a un, fournir sa configuration avant l'implémentation.

## 10. Avancement (2026-12-20)

Implémenté et testé (non commité) :
- Socle pur : `src/lib/moneroo-core.ts` (signature HMAC, normalisation), `src/lib/ledger-core.ts` (validation double écriture, comptes).
- Couches : `src/lib/moneroo.ts` (API checkout + re-fetch), `src/lib/ledger.ts` (écriture idempotente, solde calculé).
- Modèle `LedgerEntry` (Postgres + SQLite, template desktop mis à jour).
- `payment-gateway.ts` : type `MONEROO`, checkout hébergé, mode test simulé.
- Webhook paiements : signature Moneroo, re-vérification API en mode réel, confirmation atomique (CAS `paidAmount` + statut + grand livre + audit), garde anti-rétrogradation.
- Webhook abonnement : écriture du revenu plateforme au moment de la preuve.
- Tests : `npm run payments:test` (19 tests purs + 4 d'intégration SQLite).

À faire encore : valider le contrat réel Moneroo (unités de montant, endpoint de statut), UI « Config. Paiements », clés sandbox.
