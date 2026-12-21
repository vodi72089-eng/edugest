import { db } from './db';

// ─── Verrouillage des notes après publication du bulletin ───────────────────
// Un ReportCard existe pour (élève, trimestre, année) avec isUnlocked=false :
// les notes de ce trimestre ne peuvent plus être modifiées. Seule la direction
// peut déverrouiller (PATCH /api/report-cards), ce qui est journalisé
// (AuditLog) et re-verrouillable ensuite.

export async function checkGradeLock(
  studentId: string,
  trimester: string,
  schoolYearId?: string | null
): Promise<{ error: Response } | null> {
  const card = await db.reportCard.findFirst({
    where: {
      studentId,
      trimester,
      isUnlocked: false,
      ...(schoolYearId ? { schoolYearId } : {}),
    },
    select: { id: true },
  });
  if (!card) return null;
  return {
    error: Response.json(
      {
        error:
          'Bulletin publié : les notes de ce trimestre sont verrouillées. La direction doit déverrouiller le bulletin pour corriger.',
        code: 'GRADES_LOCKED',
        reportCardId: card.id,
      },
      { status: 403 }
    ),
  };
}
