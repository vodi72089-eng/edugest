import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { requirePermission, verifySchoolAccess, sanitizeError } from '@/lib/auth';

// ─── /api/audit — journal d'activité DE L'ÉCOLE (direction, secrétaire, admin) ─
// Contrairement à /api/logs (plateforme, réservé au support), chaque école lit
// SES propres entrées : qui a modifié une note, encaissé un paiement, supprimé
// un élève… avec filtres et export CSV.
// Permissions : 'audit:read' (moteur Rust : SCHOOL_ADMIN, DIRECTION, SECRETARY,
// DIRECTION_*). Le SUPER_ADMIN_GLOBAL voit tout (permission '*').

const MAX_LIMIT = 200;

function toCsv(rows: Array<Record<string, unknown>>): string {
  const cols = ['id', 'createdAt', 'userName', 'userRole', 'action', 'entityType', 'entityId', 'details', 'schoolId'];
  const escape = (v: unknown): string => {
    const s = v === null || v === undefined ? '' : String(v);
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const lines = [cols.join(',')];
  for (const row of rows) lines.push(cols.map((c) => escape(row[c])).join(','));
  return '\uFEFF' + lines.join('\r\n'); // BOM : Excel en français ouvre l'UTF-8 correctement
}

export async function GET(request: NextRequest) {
  try {
    const authResult = await requirePermission(request, 'audit:read');
    if ('error' in authResult) return authResult.error;
    const { user } = authResult;

    const { searchParams } = new URL(request.url);
    const requestedSchoolId = searchParams.get('schoolId') || '';
    // SAG sans schoolId : vue plateforme. Tout autre compte : son école.
    const schoolId = requestedSchoolId || user.schoolId || '';
    if (schoolId && !verifySchoolAccess(user, schoolId)) {
      return NextResponse.json({ error: 'Accès non autorisé' }, { status: 403 });
    }

    const action = searchParams.get('action') || undefined;
    const entityType = searchParams.get('entityType') || undefined;
    const userId = searchParams.get('userId') || undefined;
    const from = searchParams.get('from');
    const to = searchParams.get('to');
    const format = searchParams.get('format') || 'json';
    const limit = Math.min(Math.max(parseInt(searchParams.get('limit') || '50', 10) || 50, 1), MAX_LIMIT);
    const offset = Math.max(parseInt(searchParams.get('offset') || '0', 10) || 0, 0);

    const where: Record<string, unknown> = {};
    if (schoolId) where.schoolId = schoolId;
    if (action) where.action = action;
    if (entityType) where.entityType = entityType;
    if (userId) where.userId = userId;
    if (from || to) {
      where.createdAt = {
        ...(from ? { gte: new Date(from) } : {}),
        ...(to ? { lte: new Date(to) } : {}),
      };
    }

    const [total, logs] = await Promise.all([
      db.auditLog.count({ where }),
      db.auditLog.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        take: format === 'csv' ? MAX_LIMIT : limit,
        skip: format === 'csv' ? 0 : offset,
        select: {
          id: true, userId: true, userName: true, userRole: true, action: true,
          entityType: true, entityId: true, details: true, schoolId: true, createdAt: true,
        },
      }),
    ]);

    if (format === 'csv') {
      return new NextResponse(toCsv(logs as unknown as Array<Record<string, unknown>>), {
        headers: {
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': `attachment; filename="audit-${schoolId || 'plateforme'}-${new Date().toISOString().slice(0, 10)}.csv"`,
        },
      });
    }

    return NextResponse.json({ data: logs, total, limit, offset });
  } catch (error) {
    console.error('[Audit] GET error:', error);
    return NextResponse.json({ error: sanitizeError(error) }, { status: 500 });
  }
}
