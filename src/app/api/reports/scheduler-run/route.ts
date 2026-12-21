import { db } from '@/lib/db';
import { NextRequest, NextResponse } from 'next/server';
import { runSchedule } from '@/lib/report-scheduler';

// ─── Endpoint interne du planificateur (mini-service report-scheduler) ──────
// POST /api/reports/scheduler-run  { id }
// Header requis : x-scheduler-key = REPORT_SCHEDULER_KEY. FAIL-CLOSED : plus
// de clé de dev par défaut (elle était publique dans le dépôt → n'importe qui
// pouvait déclencher des envois WhatsApp/e-mail aux parents). Sans variable
// d'environnement, l'endpoint refuse tout appel.

const SCHEDULER_KEY = process.env.REPORT_SCHEDULER_KEY || '';

/** Comparaison en temps constant (longueur + contenu). */
function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export async function POST(request: NextRequest) {
  try {
    const key = request.headers.get('x-scheduler-key') || '';
    if (!SCHEDULER_KEY || !safeEqual(key, SCHEDULER_KEY)) {
      return NextResponse.json({ error: 'Clé de planificateur invalide' }, { status: 401 });
    }

    const body = await request.json().catch(() => ({} as { id?: string }));
    const id = String((body as { id?: string }).id || '');
    if (!id) {
      return NextResponse.json({ error: 'id requis' }, { status: 400 });
    }

    const schedule = await db.reportSchedule.findUnique({ where: { id } });
    if (!schedule) {
      return NextResponse.json({ error: 'Programme non trouvé' }, { status: 404 });
    }
    if (!schedule.isActive) {
      return NextResponse.json({ data: { skipped: true, reason: 'Programme désactivé' } });
    }

    const result = await runSchedule(schedule);
    return NextResponse.json({ data: result });
  } catch (error) {
    console.error('Error running scheduled report:', error);
    return NextResponse.json({ error: 'Erreur interne du planificateur' }, { status: 500 });
  }
}
