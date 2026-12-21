import { db } from '@/lib/db'
import { notifyEvent } from '@/lib/notification-service'
import { decryptSecret } from '@/lib/gateway-keys'
import { verifyMonerooWebhook, parseMonerooWebhook, fetchMonerooPayment } from '@/lib/moneroo'
import { PLATFORM_SCHOOL_ID } from '@/lib/payment-gateway'
import { ledgerAccounts } from '@/lib/ledger-core'
import { NextRequest, NextResponse } from 'next/server'
import crypto from 'crypto'

// POST /api/payments/webhook?gateway=MPESA|ORANGE_MONEY|AIRTEL_MONEY
//
// Chaîne de confiance STRICTE (aucun succès sans preuve) :
//  1. signature HMAC-SHA256 du corps brut, avec le webhookSecret DE L'ÉCOLE
//     (PaymentGatewayConfig, déchiffré) — repli secret d'env par passerelle.
//     En production SANS aucun secret → 401 systématique.
//  2. rapprochement : gatewayTransactionId EXACT d'abord (M-Pesa tronque
//     AccountReference à 12 caractères — jamais de recherche sur valeur
//     tronquée), puis référence interne exacte.
//  3. idempotence : SUCCESS déjà traité → no-op (pas de double notif/paiement).
//     On ne rétrograde jamais SUCCESS → FAILED.
//  4. montant/devise : comparés à la transaction. Écart → AMOUNT_MISMATCH
//     (jamais PAID) + audit.
//  5. confirmation atomique (transaction) : PaymentTransaction + PaymentRecord
//     (+ PARTIAL si sous-paiement) + audit, puis notification parent.
//  6. logs structurés SANS secrets (jamais le corps brut).

const ENV_WEBHOOK_SECRETS: Record<string, string | undefined> = {
  MPESA: process.env.MPESA_WEBHOOK_SECRET,
  ORANGE_MONEY: process.env.ORANGE_MONEY_WEBHOOK_SECRET,
  AIRTEL_MONEY: process.env.AIRTEL_MONEY_WEBHOOK_SECRET,
  MONEROO: process.env.MONEROO_WEBHOOK_SECRET,
}

const EPSILON = 0.01

function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a)
  const bufB = Buffer.from(b)
  if (bufA.length !== bufB.length) return false
  return crypto.timingSafeEqual(bufA, bufB)
}

function hmacMatches(secret: string, body: string, signature: string): boolean {
  try {
    const hmac = crypto.createHmac('sha256', secret)
    hmac.update(body)
    return safeEqual(signature, hmac.digest('hex'))
  } catch {
    return false
  }
}

interface ParsedEvent {
  reference: string | null
  gatewayTransactionId: string | null
  status: 'SUCCESS' | 'FAILED' | 'PENDING'
  amount: number | null
  currency: string | null
}

function parseEvent(gateway: string, payload: Record<string, any>): ParsedEvent {
  if (gateway === 'MONEROO') {
    // Le webhook Moneroo est PARTIEL : on normalise ici, l'état complet est
    // refetché auprès de l'API par l'appelant avant tout changement de solde.
    const e = parseMonerooWebhook(payload)
    return {
      reference: e.reference,
      gatewayTransactionId: e.gatewayTransactionId,
      status: e.status,
      amount: e.amount,
      currency: e.currency,
    }
  }
  if (gateway === 'MPESA') {
    // NOTE : AccountReference est tronqué à 12 caractères par Safaricom —
    // il ne sert PAS au rapprochement (voir lookup ci-dessous).
    const r = payload.ResultCode ?? payload.ResultDesc ?? ''
    const rs = String(r)
    return {
      reference: (payload.AccountReference as string) || null,
      gatewayTransactionId: (payload.CheckoutRequestID as string) || (payload.MpesaReceiptNumber as string) || null,
      status: rs === '0' || rs.startsWith('0') ? 'SUCCESS' : rs ? 'FAILED' : 'PENDING',
      amount: payload.Amount != null ? Number(payload.Amount) : null,
      currency: (payload.Currency as string) || null,
    }
  }
  if (gateway === 'ORANGE_MONEY') {
    const omStatus = payload.status as string
    return {
      reference: (payload.order_id as string) || (payload.txnid as string) || null,
      gatewayTransactionId: (payload.pay_token as string) || (payload.notif_token as string) || null,
      status: omStatus === 'SUCCESS' ? 'SUCCESS' : omStatus === 'FAILED' ? 'FAILED' : 'PENDING',
      amount: payload.amount != null ? Number(payload.amount) : null,
      currency: (payload.currency as string) || null,
    }
  }
  // AIRTEL_MONEY
  const txData = payload.data?.transaction as Record<string, unknown> | undefined
  const amStatus = (txData?.status as string) || (payload.status as string) || ''
  return {
    reference: (payload.data?.reference as string) || null,
    gatewayTransactionId: (txData?.id as string) || (txData?.transaction_id as string) || null,
    status: amStatus === 'success' || amStatus === 'SUCCESS' ? 'SUCCESS' : amStatus === 'failed' || amStatus === 'FAILED' ? 'FAILED' : 'PENDING',
    amount: txData?.amount != null ? Number(txData.amount) : null,
    currency: (txData?.currency as string) || null,
  }
}

export async function POST(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const gateway = searchParams.get('gateway')?.toUpperCase() || ''

    if (!gateway || !['MPESA', 'ORANGE_MONEY', 'AIRTEL_MONEY', 'MONEROO'].includes(gateway)) {
      return NextResponse.json({ error: 'Gateway non supporté' }, { status: 400 })
    }

    const rawBody = await request.text()
    // Borne la taille avant parsing (un webhook légitime est petit).
    if (rawBody.length > 1_000_000) {
      return NextResponse.json({ error: 'Corps de requête trop volumineux' }, { status: 413 })
    }
    let payload: Record<string, any>
    try {
      payload = JSON.parse(rawBody)
    } catch {
      return NextResponse.json({ error: 'JSON invalide' }, { status: 400 })
    }

    const event = parseEvent(gateway, payload)
    if (!event.reference && !event.gatewayTransactionId) {
      console.warn(`[Webhook] ${gateway} — identifiant manquant`)
      return NextResponse.json({ error: 'Référence manquante' }, { status: 400 })
    }
    console.log(`[Webhook] ${gateway} — reçu (event=${event.status})`)

    // ── Rapprochement : id passerelle EXACT d'abord, référence interne ensuite ──
    let transaction: Awaited<ReturnType<typeof db.paymentTransaction.findFirst>> = null
    if (event.gatewayTransactionId) {
      transaction = await db.paymentTransaction.findFirst({
        where: { gatewayType: gateway, gatewayTransactionId: event.gatewayTransactionId },
      })
    }
    if (!transaction && event.reference) {
      transaction = await db.paymentTransaction.findFirst({
        where: { gatewayType: gateway, reference: event.reference },
      })
    }
    if (!transaction) {
      // Indistinguable d'une signature invalide : pas d'oracle d'existence d'ID.
      console.warn(`[Webhook] ${gateway} — transaction introuvable`)
      return NextResponse.json({ error: 'Webhook non authentifié' }, { status: 401 })
    }

    // ── Signature : secret DE L'ÉCOLE d'abord, config plateforme, env ensuite ──
    let schoolConfig = await db.paymentGatewayConfig.findUnique({
      where: {
        schoolId_gatewayType: { schoolId: transaction.schoolId, gatewayType: gateway },
      },
      select: { webhookSecret: true, apiKey: true, isTestMode: true },
    })
    if (!schoolConfig) {
      // Abonnement plateforme : l'initiation lit la config de la plateforme,
      // le webhook doit résoudre le MÊME compte (sinon signature/clé erronées).
      schoolConfig = await db.paymentGatewayConfig.findUnique({
        where: { schoolId_gatewayType: { schoolId: PLATFORM_SCHOOL_ID, gatewayType: gateway } },
        select: { webhookSecret: true, apiKey: true, isTestMode: true },
      })
    }
    let schoolSecret: string | undefined
    try {
      schoolSecret = decryptSecret(schoolConfig?.webhookSecret) || undefined
    } catch (e) {
      console.warn(`[Webhook] ${gateway} — secret école illisible, repli env`)
    }
    const secret = schoolSecret || ENV_WEBHOOK_SECRETS[gateway]
    const signature = gateway === 'MONEROO'
      ? request.headers.get('x-moneroo-signature')
      : request.headers.get('x-webhook-signature')
    if (!secret) {
      console.warn(`[Webhook] ${gateway} — aucun secret configuré, requête rejetée`)
      return NextResponse.json({ error: 'Webhook non authentifié' }, { status: 401 })
    }
    const signatureValid = gateway === 'MONEROO'
      ? verifyMonerooWebhook(rawBody, signature, secret)
      : (!!signature && hmacMatches(secret, rawBody, signature))
    if (!signatureValid) {
      console.warn(`[Webhook] ${gateway} — signature invalide (école ${transaction.schoolId})`)
      return NextResponse.json({ error: 'Signature invalide' }, { status: 401 })
    }
    console.log(`[Webhook] ${gateway} — signature vérifiée (transaction ${transaction.id})`)

    // Moneroo : le webhook est PARTIEL et non probant à lui seul. En mode réel,
    // l'état complet est refetché auprès de l'API avant tout changement de solde.
    if (gateway === 'MONEROO' && event.status === 'SUCCESS' && !schoolConfig?.isTestMode) {
      let monerooSecret: string | undefined
      try {
        monerooSecret = decryptSecret(schoolConfig?.apiKey) || process.env.MONEROO_SECRET_KEY
      } catch {
        monerooSecret = process.env.MONEROO_SECRET_KEY
      }
      if (!monerooSecret) {
        console.warn(`[Webhook] MONEROO — clé secrète absente, impossible de vérifier`)
        return NextResponse.json({ error: 'Moneroo non configuré' }, { status: 503 })
      }
      // Lier la vérification à NOTRE transaction, pas au payload :
      // id stocké à l'initiation, référence, montant et devise de la transaction.
      const full = await fetchMonerooPayment(monerooSecret, transaction.gatewayTransactionId || '')
      const fullStatus = String(full?.status || '').toLowerCase()
      if (!full || !fullStatus.includes('success')) {
        console.warn(`[Webhook] MONEROO — statut non confirmé par l'API (${fullStatus || 'introuvable'})`)
        return NextResponse.json({ error: 'Statut de paiement non confirmé' }, { status: 409 })
      }
      const fullMeta = (full.metadata && typeof full.metadata === 'object' && !Array.isArray(full.metadata))
        ? full.metadata as Record<string, unknown>
        : {}
      const fullReference = fullMeta.reference != null ? String(fullMeta.reference) : null
      if (fullReference && fullReference !== transaction.reference) {
        console.warn(`[Webhook] MONEROO — référence API ${fullReference} ≠ transaction ${transaction.reference}`)
        return NextResponse.json({ error: 'Référence incohérente' }, { status: 422 })
      }
      if (full.amount != null && Math.abs(Number(full.amount) - Number(transaction.amount)) > EPSILON) {
        console.warn(`[Webhook] MONEROO — montant API ${full.amount} ≠ transaction ${transaction.amount}`)
        return NextResponse.json({ error: 'Montant incohérent' }, { status: 422 })
      }
      if (full.currency && transaction.currency && String(full.currency).toUpperCase() !== transaction.currency.toUpperCase()) {
        console.warn(`[Webhook] MONEROO — devise API ${full.currency} ≠ transaction ${transaction.currency}`)
        return NextResponse.json({ error: 'Devise incohérente' }, { status: 422 })
      }
    }

    // ── Idempotence + garde-fous de transition ──
    if (transaction.status === 'SUCCESS') {
      // Rejeu ou statut contradictoire : jamais de double effet, jamais de rétrogradation.
      console.log(`[Webhook] ${gateway} — transaction déjà SUCCESS, ignoré (idempotent)`)
      return NextResponse.json({ received: true, duplicate: true })
    }

    // ── Idempotence étendue (chemin « sous-paiement ») ──
    // Le sous-paiement laisse la transaction en AMOUNT_MISMATCH (≠ SUCCESS) tout
    // en créditant paidAmount : sans ce marqueur, un rejeu de la passerelle
    // (M-Pesa réessaie les callbacks non acquittés) recréditait le montant et
    // soldait la dette à tort.
    const alreadyCredited = (() => {
      try {
        const parsed = transaction.gatewayResponse ? JSON.parse(transaction.gatewayResponse) : null
        return !!(parsed && typeof parsed === 'object' && (parsed as { credited?: unknown }).credited)
      } catch {
        return false
      }
    })()
    if (alreadyCredited) {
      console.log(`[Webhook] ${gateway} — transaction déjà créditée, rejeu ignoré (idempotent)`)
      return NextResponse.json({ received: true, duplicate: true })
    }

    // ── Montant / devise ──
    if (event.status === 'SUCCESS') {
      const expectedAmount = Number(transaction.amount)
      const expectedCurrency = (transaction.currency || '').toUpperCase()
      const incomingRaw = event.amount != null && Number.isFinite(Number(event.amount)) ? Number(event.amount) : null

      // Sous-paiement SANS PaymentRecord rattaché : aucun cumul possible (il n'y
      // a pas de record à créditer) → AMOUNT_MISMATCH + audit, JAMAIS SUCCESS.
      // Avant, ces deux branches étaient vides (code mort) : la transaction
      // d'abonnement passait SUCCESS avec un montant inférieur.
      if (!transaction.paymentRecordId && incomingRaw != null && incomingRaw < expectedAmount - EPSILON) {
        await db.paymentTransaction.update({
          where: { id: transaction.id },
          data: {
            status: 'AMOUNT_MISMATCH',
            gatewayTransactionId: event.gatewayTransactionId || transaction.gatewayTransactionId,
            gatewayResponse: JSON.stringify({ verified: true, mismatch: 'amount', expected: expectedAmount, received: incomingRaw }),
          },
        })
        await db.auditLog.create({
          data: {
            userId: 'webhook', userName: `webhook:${gateway}`, userRole: 'SYSTEM',
            action: 'WEBHOOK_AMOUNT_MISMATCH', entityType: 'PaymentTransaction', entityId: transaction.id,
            details: `Sous-paiement sans PaymentRecord: reçu ${incomingRaw} ${expectedCurrency || '?'} pour ${expectedAmount} attendus`,
          },
        })
        console.warn(`[Webhook] ${gateway} — sous-paiement sans PaymentRecord (${incomingRaw} < ${expectedAmount}) → AMOUNT_MISMATCH`)
        return NextResponse.json({ received: true, mismatch: 'amount' }, { status: 422 })
      }
      // Sur-paiement : accepté (PAID), écart tracé dans l'audit du record.
      if (event.currency && expectedCurrency && event.currency.toUpperCase() !== expectedCurrency) {
        await db.paymentTransaction.update({
          where: { id: transaction.id },
          data: { status: 'AMOUNT_MISMATCH', gatewayTransactionId: event.gatewayTransactionId || transaction.gatewayTransactionId, gatewayResponse: JSON.stringify({ verified: true, mismatch: 'currency', expected: expectedCurrency, received: event.currency }) },
        })
        await db.auditLog.create({
          data: {
            userId: 'webhook', userName: `webhook:${gateway}`, userRole: 'SYSTEM',
            action: 'WEBHOOK_AMOUNT_MISMATCH', entityType: 'PaymentTransaction', entityId: transaction.id,
            details: `Devise inattendue: ${event.currency} (attendu ${expectedCurrency})`,
          },
        })
        console.warn(`[Webhook] ${gateway} — devise incohérente (${event.currency} vs ${expectedCurrency})`)
        return NextResponse.json({ received: true, mismatch: 'currency' }, { status: 422 })
      }
    }

    const newStatus = event.status

    // Jamais de rétrogradation d'un état terminal (un payment.initiated tardif
    // ne doit pas repasser un FAILED en PENDING).
    const TERMINAL = ['SUCCESS', 'FAILED', 'AMOUNT_MISMATCH']
    if (newStatus === 'PENDING' && TERMINAL.includes(transaction.status)) {
      console.log(`[Webhook] ${gateway} — événement PENDING tardif ignoré (état ${transaction.status})`)
      return NextResponse.json({ received: true, ignored: true })
    }

    // Pour un paiement rattaché à un PaymentRecord, la transaction n'est
    // finalisée QUE dans la transaction atomique ci-dessous (jamais SUCCESS
    // avant d'avoir crédité le record : un crash perdrait le paiement).
    if (newStatus !== 'SUCCESS' || !transaction.paymentRecordId) {
      await db.paymentTransaction.update({
        where: { id: transaction.id },
        data: {
          status: newStatus,
          gatewayTransactionId: event.gatewayTransactionId || transaction.gatewayTransactionId,
          gatewayResponse: JSON.stringify({ verified: true, status: event.status, amount: event.amount, currency: event.currency }),
          completedAt: newStatus === 'SUCCESS' ? new Date() : null,
        },
      })
    }
    console.log(`[Webhook] ${gateway} — transaction ${transaction.id} → ${newStatus}`)

    if (newStatus === 'SUCCESS' && transaction.paymentRecordId) {
      const record = await db.paymentRecord.findUnique({
        where: { id: transaction.paymentRecordId },
      })
      if (!record) {
        console.warn(`[Webhook] ${gateway} — PaymentRecord introuvable (${transaction.paymentRecordId})`)
        // État incohérent : 5xx pour que la passerelle réessaie, jamais un 200 silencieux.
        return NextResponse.json({ error: 'PaymentRecord introuvable' }, { status: 503 })
      }
      if (record.status === 'PAID') {
        console.log(`[Webhook] ${gateway} — record déjà PAID, pas de double effet`)
        return NextResponse.json({ received: true, duplicate: true })
      }

      // Cumul en MONNAIE DE BASE. La passerelle exprime event.amount dans SA
      // devise (KES, USD…) : crediter ce nombre tel quel dans paidAmount (base)
      // soldait une dette de 100 CDF avec 100 USD (facteur ≈ 2 500).
      // PaymentTransaction.convertedAmount est le montant converti en base par
      // payment-gateway.ts — il fait foi quand il est present.
      const converted = transaction.convertedAmount != null && Number.isFinite(Number(transaction.convertedAmount))
        ? Number(transaction.convertedAmount)
        : null
      const incoming = converted ?? (event.amount != null && Number.isFinite(Number(event.amount)) ? Number(event.amount) : Number(transaction.amount))
      // UNE seule représentation du montant : le record (Int) et le grand livre
      // reçoivent exactement la même valeur arrondie (pas de dérive).
      const incomingRounded = Math.round(incoming)
      const ledgerCurrency = (transaction.baseCurrency || transaction.currency || 'CDF').toUpperCase()
      const alreadyPaid = Number(record.paidAmount)
      const newPaid = alreadyPaid + incomingRounded
      const due = Number(record.amount)
      const isFull = newPaid + EPSILON >= due

      if (!isFull && alreadyPaid < EPSILON) {
        // Premier versement insuffisant → incohérence : AMOUNT_MISMATCH,
        // PARTIAL côté record, jamais PAID. Les versements suivants
        // s'accumulent normalement en PARTIAL (paiements fractionnés).
        // CAS sur paidAmount : deux webhooks simultanés ne peuvent pas doubler
        // le crédit (le second voit count = 0 et ne fait rien).
        try {
          await db.$transaction(async (tx) => {
            const cas = await tx.paymentRecord.updateMany({
              where: { id: record.id, paidAmount: alreadyPaid },
              data: { status: 'PARTIAL', paidAmount: newPaid },
            })
            if (cas.count === 0) throw new Error('DUPLICATE_CREDIT')
            await tx.paymentTransaction.update({
              where: { id: transaction.id },
              data: {
                status: 'AMOUNT_MISMATCH',
                // ── Marqueur d'idempotence (BUG-2) : le statut AMOUNT_MISMATCH
                // échappe à la garde « déjà SUCCESS » alors que le montant VIENT
                // d'être crédité. Sans ce marqueur, un rejeu de la passerelle
                // recréditait paidAmount (constaté en test : 400 → 800).
                gatewayResponse: JSON.stringify({ verified: true, status: 'AMOUNT_MISMATCH', credited: newPaid }),
              },
            })
            await tx.auditLog.create({
              data: {
                userId: 'webhook', userName: `webhook:${gateway}`, userRole: 'SYSTEM',
                action: 'WEBHOOK_AMOUNT_MISMATCH', entityType: 'PaymentRecord', entityId: record.id,
                details: `Reçu ${incoming} ${transaction.currency} pour ${due} dus (record ${record.id})`,
              },
            })
          })
        } catch (error) {
          if (error instanceof Error && error.message === 'DUPLICATE_CREDIT') {
            return NextResponse.json({ received: true, duplicate: true })
          }
          throw error
        }
        console.warn(`[Webhook] ${gateway} — montant incohérent (reçu ${incoming}, dû ${due}) → PARTIAL + AMOUNT_MISMATCH`)
        return NextResponse.json({ received: true, mismatch: 'amount' }, { status: 422 })
      }

      // Confirmation ATOMIQUE : CAS sur le record + transaction SUCCESS +
      // grand livre + audit, dans une seule transaction. Un crash ou un rejeu
      // ne peut ni perdre le crédit ni le doubler.
      const finalStatus = isFull ? 'PAID' : 'PARTIAL'
      try {
        await db.$transaction(async (tx) => {
          const cas = await tx.paymentRecord.updateMany({
            where: { id: record.id, paidAmount: alreadyPaid },
            data: {
              status: finalStatus,
              paidAmount: newPaid,
              paidAt: isFull ? new Date() : record.paidAt,
              paymentMethod: gateway,
            },
          })
          if (cas.count === 0) throw new Error('DUPLICATE_CREDIT')

          await tx.paymentTransaction.update({
            where: { id: transaction.id },
            data: {
              status: 'SUCCESS',
              gatewayTransactionId: event.gatewayTransactionId || transaction.gatewayTransactionId,
              gatewayResponse: JSON.stringify({ verified: true, status: 'SUCCESS', amount: event.amount, currency: event.currency }),
              completedAt: new Date(),
            },
          })

          // Registre (PAS un coffre) : le flux est attribué à l'école et à l'élève.
          await tx.ledgerEntry.createMany({
            data: [
              {
                groupKey: `payment:${transaction.id}`, lineNo: 1,
                schoolId: record.schoolId, studentId: record.studentId,
                account: ledgerAccounts.gatewayClearing(gateway, ledgerCurrency),
                direction: 'DEBIT', amount: incomingRounded, currency: ledgerCurrency,
                memo: `${gateway} ${event.gatewayTransactionId || ''} → ${finalStatus}`,
                createdBy: `webhook:${gateway}`,
              },
              {
                groupKey: `payment:${transaction.id}`, lineNo: 2,
                schoolId: record.schoolId, studentId: record.studentId,
                account: ledgerAccounts.schoolFeesReceivable(record.schoolId),
                direction: 'CREDIT', amount: incomingRounded, currency: ledgerCurrency,
                memo: `${gateway} ${event.gatewayTransactionId || ''} → ${finalStatus}`,
                createdBy: `webhook:${gateway}`,
              },
            ],
          })

          await tx.auditLog.create({
            data: {
              userId: 'webhook', userName: `webhook:${gateway}`, userRole: 'SYSTEM',
              action: 'WEBHOOK_PAYMENT_CONFIRMED', entityType: 'PaymentRecord', entityId: record.id,
              details: `${gateway} ${event.gatewayTransactionId || ''} — ${incomingRounded} ${ledgerCurrency} (statut ${finalStatus})`,
            },
          })
        })
      } catch (error) {
        if (error instanceof Error && error.message === 'DUPLICATE_CREDIT') {
          console.log(`[Webhook] ${gateway} — double crédit empêché (CAS), rejeu ignoré`)
          return NextResponse.json({ received: true, duplicate: true })
        }
        if ((error as { code?: string })?.code === 'P2002') {
          console.log(`[Webhook] ${gateway} — écriture comptable déjà présente, rejeu ignoré`)
          return NextResponse.json({ received: true, duplicate: true })
        }
        throw error
      }
      console.log(`[Webhook] ${gateway} — paiement confirmé (${record.id} → ${finalStatus})`)

      try {
        const student = await db.student.findUnique({
          where: { id: record.studentId },
          select: { firstName: true, lastName: true },
        })
        // Parent + CASHIER + SCHOOL_ADMIN de l'école (resolver centralisé).
        await notifyEvent(
          { type: 'PAYMENT_APPROVED', schoolId: record.schoolId, studentId: record.studentId },
          {
            title: finalStatus === 'PAID' ? 'Paiement confirmé' : 'Paiement partiel reçu',
            message: `Paiement de ${student ? `${student.firstName} ${student.lastName}` : 'l\u2019élève'} — ${Number(incoming).toLocaleString('fr-FR')} ${transaction.currency} confirmé via ${gateway}`,
            parentMessage: `Paiement de ${Number(incoming).toLocaleString('fr-FR')} ${transaction.currency} confirmé via ${gateway}`,
            relatedId: transaction.paymentRecordId,
          }
        )
      } catch { /* non-critical */ }
    }

    return NextResponse.json({ received: true })
  } catch (error) {
    console.error('[Webhook] Error:', error)
    return NextResponse.json({ error: 'Erreur serveur' }, { status: 500 })
  }
}
