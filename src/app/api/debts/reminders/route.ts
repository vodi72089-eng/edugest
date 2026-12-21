import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { requirePermission, verifySchoolAccess, sanitizeError } from '@/lib/auth';
import { computeSchoolDebts, aggregateByStudent } from '@/lib/debts';
import { sendWhatsAppMessage } from '@/lib/whatsapp-agent';
import { sendSmsViaProvider } from '@/lib/sms';
import { logAudit } from '@/lib/audit';

// ─── /api/debts/reminders — relance des impayés ─────────────────────────────
// GET  ?schoolId=          : familles en retard agrégées (total dû, téléphone)
// POST { schoolId, studentIds, channel, message? } : relance WhatsApp ou SMS
//      aux parents (50 destinataires max par appel, chaque envoi journalisé).
// Réutilise le calcul de /api/debts (src/lib/debts.ts) : une seule vérité.

const MAX_RECIPIENTS = 50;

export async function GET(request: NextRequest) {
  try {
    const authResult = await requirePermission(request, 'payments:read');
    if ('error' in authResult) return authResult.error;

    const { searchParams } = new URL(request.url);
    const schoolId = searchParams.get('schoolId') || authResult.user.schoolId || '';
    if (!schoolId) return NextResponse.json({ error: 'schoolId requis' }, { status: 400 });
    if (!verifySchoolAccess(authResult.user, schoolId)) {
      return NextResponse.json({ error: 'Accès non autorisé' }, { status: 403 });
    }

    const debts = await computeSchoolDebts(schoolId);
    const families = aggregateByStudent(debts);
    const summary = {
      families: families.length,
      totalRemaining: Math.round(families.reduce((a, f) => a + f.total, 0)),
      withPhone: families.filter((f) => f.parentPhone).length,
      withoutPhone: families.filter((f) => !f.parentPhone).length,
    };
    return NextResponse.json({ data: { summary, families } });
  } catch (error) {
    console.error('[DebtReminders] GET error:', error);
    return NextResponse.json({ error: sanitizeError(error) }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const authResult = await requirePermission(request, 'payments:read');
    if ('error' in authResult) return authResult.error;
    const { user } = authResult;

    const body = await request.json();
    const schoolId = String(body.schoolId || user.schoolId || '');
    if (!schoolId) return NextResponse.json({ error: 'schoolId requis' }, { status: 400 });
    if (!verifySchoolAccess(user, schoolId)) {
      return NextResponse.json({ error: 'Accès non autorisé' }, { status: 403 });
    }

    const channel = body.channel === 'sms' ? 'sms' : 'whatsapp';
    const rawIds: unknown[] = Array.isArray(body.studentIds) ? body.studentIds : [];
    const studentIds: string[] = [...new Set(rawIds.map((s) => String(s)).filter(Boolean))];
    if (studentIds.length === 0) return NextResponse.json({ error: 'studentIds requis' }, { status: 400 });
    if (studentIds.length > MAX_RECIPIENTS) {
      return NextResponse.json({ error: `${MAX_RECIPIENTS} destinataires maximum par appel` }, { status: 400 });
    }

    const [school, currencyConfig, debts] = await Promise.all([
      db.school.findUnique({ where: { id: schoolId }, select: { name: true } }),
      db.schoolCurrencyConfig.findUnique({ where: { schoolId }, select: { baseCurrency: true } }),
      computeSchoolDebts(schoolId),
    ]);
    const currency = currencyConfig?.baseCurrency || 'USD';
    const families = aggregateByStudent(debts).filter((f) => studentIds.includes(f.studentId));

    const customMessage = typeof body.message === 'string' ? body.message.trim() : '';
    const results: Array<{ studentId: string; name: string; phone: string | null; sent: boolean; message: string }> = [];

    for (const family of families) {
      const phone = family.parentPhone;
      if (!phone) {
        results.push({ studentId: family.studentId, name: family.name, phone: null, sent: false, message: 'Aucun téléphone parent enregistré' });
        continue;
      }
      const text = customMessage
        ? customMessage.replaceAll('{eleve}', family.name).replaceAll('{montant}', String(Math.round(family.total))).replaceAll('{devise}', currency)
        : `Bonjour, les frais scolaires de ${family.name} (${family.className}) présentent un reste à payer de ${Math.round(family.total)} ${currency} (${family.trimesters.join(', ')}). Merci de bien vouloir régulariser auprès de l'école. ${school?.name || ''}`;

      let sent = false;
      if (channel === 'sms') {
        const r = await sendSmsViaProvider(phone, text);
        sent = !!r.success;
      } else {
        sent = await sendWhatsAppMessage(phone, text, schoolId);
      }
      results.push({ studentId: family.studentId, name: family.name, phone, sent, message: sent ? 'Envoyé' : 'Échec d\u2019envoi' });
    }

    const sent = results.filter((r) => r.sent).length;
    await logAudit({
      action: 'DEBT_REMINDERS_SENT',
      userId: user.id,
      userName: user.name || '',
      userRole: user.role,
      entityType: 'Student',
      details: `Relance impayés ${channel} : ${sent}/${results.length} envoyée(s)`,
      schoolId,
      meta: { channel, requested: studentIds.length, sent, failed: results.length - sent },
    });

    return NextResponse.json({ data: { channel, sent, failed: results.length - sent, results } });
  } catch (error) {
    console.error('[DebtReminders] POST error:', error);
    return NextResponse.json({ error: sanitizeError(error) }, { status: 500 });
  }
}
