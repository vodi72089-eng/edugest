import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { requireRole, sanitizeError } from '@/lib/auth'

// /api/admin/sessions — vue « qui est connecté, d'où, sur quoi ».
// Réservé au SUPER_ADMIN_GLOBAL : il voit toutes les sessions actives de la
// plateforme avec les informations d'appareil déjà enregistrées à la connexion.

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  try {
    const auth = await requireRole(request, ['SUPER_ADMIN_GLOBAL'])
    if ('error' in auth) return auth.error

    const now = new Date()
    const sessions = await db.session.findMany({
      where: { expiresAt: { gt: now } },
      orderBy: { lastUsedAt: 'desc' },
      take: 100,
      select: {
        sid: true,
        userId: true,
        createdAt: true,
        lastUsedAt: true,
        expiresAt: true,
        userAgent: true,
        ip: true,
        screen: true,
        gpu: true,
        battery: true,
        languages: true,
        timezone: true,
        memory: true,
        cores: true,
        network: true,
        location: true,
      },
    })

    const userIds = Array.from(new Set(sessions.map((s) => s.userId)))
    const users = userIds.length
      ? await db.user.findMany({
          where: { id: { in: userIds } },
          select: {
            id: true,
            name: true,
            email: true,
            role: true,
            schoolId: true,
            school: { select: { name: true, shortName: true, city: true } },
          },
        })
      : []
    const byId = new Map(users.map((u) => [u.id, u]))

    return NextResponse.json({
      data: sessions.map((s) => ({ ...s, user: byId.get(s.userId) ?? null })),
      total: sessions.length,
    })
  } catch (error) {
    console.error('[admin/sessions] GET error:', error)
    return NextResponse.json({ error: sanitizeError(error) }, { status: 500 })
  }
}
