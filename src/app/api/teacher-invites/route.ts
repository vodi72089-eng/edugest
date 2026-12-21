import { db } from '@/lib/db'
import { NextRequest, NextResponse } from 'next/server'
import { requireRole, sanitizeError } from '@/lib/auth'
import crypto from 'crypto'
import { decryptSecret } from '@/lib/gateway-keys'

// Invitations enseignants : l'admin d'école (ou la direction) crée un lien/QR
// unique. Le professeur s'inscrit lui-même, l'admin approuve ensuite.
const INVITE_ADMIN_ROLES = [
  'SUPER_ADMIN_GLOBAL', 'SCHOOL_ADMIN', 'ADMIN_FREEMIUM',
  'DIRECTION', 'DIRECTION_MATERNELLE', 'DIRECTION_PRIMAIRE', 'DIRECTION_SECONDAIRE',
]

/** École ciblée : celle de l'acteur (ou ?schoolId= pour le super admin). */
function resolveSchoolId(user: { role: string; schoolId: string | null }, request: NextRequest): string | null {
  if (user.role === 'SUPER_ADMIN_GLOBAL') {
    return new URL(request.url).searchParams.get('schoolId') || user.schoolId || null
  }
  return user.schoolId
}

// GET /api/teacher-invites?schoolId=… → invitations + demandes de l'école
export async function GET(request: NextRequest) {
  try {
    const auth = await requireRole(request, INVITE_ADMIN_ROLES)
    if ('error' in auth) return auth.error
    const schoolId = resolveSchoolId(auth.user, request)
    if (!schoolId) return NextResponse.json({ error: 'schoolId est requis' }, { status: 400 })

    const [invites, requests] = await Promise.all([
      db.teacherInvite.findMany({ where: { schoolId }, orderBy: { createdAt: 'desc' }, take: 100 }),
      db.teacherSignupRequest.findMany({ where: { schoolId }, orderBy: { createdAt: 'desc' }, take: 200 }),
    ])

    // Le hash ne sort JAMAIS. L'admin de l'école voit le mot de passe en
    // clair (déchiffré) tant que la demande est en attente : l'architecture
    // et les comptes sont chez lui. Il n'est plus disponible après décision.
    const safeRequests = requests.map(({ passwordHash: _hash, passwordEnc, ...r }) => ({
      ...r,
      plainPassword: (() => {
        if (!passwordEnc || r.status !== 'PENDING') return null
        try { return decryptSecret(passwordEnc) } catch { return null }
      })(),
    }))
    return NextResponse.json({ data: { invites, requests: safeRequests } })
  } catch (error) {
    console.error('Error listing teacher invites:', error)
    return NextResponse.json({ error: sanitizeError(error) }, { status: 500 })
  }
}

// POST /api/teacher-invites { label?, hours?, maxUses?, schoolId? } → crée un lien
export async function POST(request: NextRequest) {
  try {
    const auth = await requireRole(request, INVITE_ADMIN_ROLES)
    if ('error' in auth) return auth.error
    const schoolId = resolveSchoolId(auth.user, request)
    if (!schoolId) return NextResponse.json({ error: 'schoolId est requis' }, { status: 400 })

    const body = await request.json().catch(() => ({}))
    const label = typeof body.label === 'string' ? body.label.trim().slice(0, 80) || null : null
    const hours = Math.min(Math.max(parseInt(body.hours) || 24, 1), 24 * 365)
    const maxUses = Math.min(Math.max(parseInt(body.maxUses) || 1, 1), 200)

    const invite = await db.teacherInvite.create({
      data: {
        schoolId,
        token: crypto.randomBytes(24).toString('base64url'),
        label,
        expiresAt: new Date(Date.now() + hours * 60 * 60 * 1000),
        maxUses,
        createdBy: auth.user.id,
      },
    })
    return NextResponse.json({ data: invite }, { status: 201 })
  } catch (error) {
    console.error('Error creating teacher invite:', error)
    return NextResponse.json({ error: sanitizeError(error) }, { status: 500 })
  }
}

// DELETE /api/teacher-invites?id=… → révoque une invitation
export async function DELETE(request: NextRequest) {
  try {
    const auth = await requireRole(request, INVITE_ADMIN_ROLES)
    if ('error' in auth) return auth.error
    const schoolId = resolveSchoolId(auth.user, request)
    const id = new URL(request.url).searchParams.get('id')
    if (!id) return NextResponse.json({ error: 'id requis' }, { status: 400 })

    const invite = await db.teacherInvite.findUnique({ where: { id }, select: { schoolId: true } })
    if (!invite) return NextResponse.json({ error: 'Invitation introuvable' }, { status: 404 })
    if (auth.user.role !== 'SUPER_ADMIN_GLOBAL' && invite.schoolId !== schoolId) {
      return NextResponse.json({ error: 'Accès non autorisé' }, { status: 403 })
    }

    await db.teacherInvite.update({ where: { id }, data: { isActive: false } })
    return NextResponse.json({ data: { id, isActive: false } })
  } catch (error) {
    console.error('Error revoking teacher invite:', error)
    return NextResponse.json({ error: sanitizeError(error) }, { status: 500 })
  }
}
