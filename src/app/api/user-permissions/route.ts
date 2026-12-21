import { db } from '@/lib/db'
import { NextRequest, NextResponse } from 'next/server'
import { requireRole, sanitizeError, ROLE_PERMISSIONS } from '@/lib/auth'

// Permissions personnalisées d'un compte : l'admin d'école peut accorder ou
// retirer des permissions à UN professeur précis, en plus de celles de son rôle.
// Seuls les administrateurs de l'école concernée (ou le super admin) y accèdent.
const PERM_ROLES = ['SUPER_ADMIN_GLOBAL', 'SCHOOL_ADMIN', 'ADMIN_FREEMIUM', 'DIRECTION']

async function loadTarget(request: NextRequest, userId: string | null) {
  const auth = await requireRole(request, PERM_ROLES)
  if ('error' in auth) return { error: auth.error }
  if (!userId) return { error: NextResponse.json({ error: 'userId requis' }, { status: 400 }) }
  const target = await db.user.findUnique({
    where: { id: userId },
    select: { id: true, schoolId: true, role: true, name: true },
  })
  if (!target) return { error: NextResponse.json({ error: 'Utilisateur introuvable' }, { status: 404 }) }
  if (auth.user.role !== 'SUPER_ADMIN_GLOBAL' && target.schoolId !== auth.user.schoolId) {
    return { error: NextResponse.json({ error: 'Accès non autorisé' }, { status: 403 }) }
  }
  if (target.role === 'SUPER_ADMIN_GLOBAL' && auth.user.role !== 'SUPER_ADMIN_GLOBAL') {
    return { error: NextResponse.json({ error: 'Compte plateforme protégé' }, { status: 403 }) }
  }
  return { target, user: auth.user }
}

// GET /api/user-permissions?userId=… → overrides du compte
export async function GET(request: NextRequest) {
  try {
    const userId = new URL(request.url).searchParams.get('userId')
    const res = await loadTarget(request, userId)
    if ('error' in res) return res.error
    const overrides = await db.userPermissionOverride.findMany({
      where: { userId: userId! },
      orderBy: { permission: 'asc' },
    })
    // rolePermissions : ce que le rôle donne déjà, pour afficher l'état réel
    // de chaque permission dans l'écran (le client ne devine rien).
    return NextResponse.json({ data: { userId, role: res.target.role, rolePermissions: ROLE_PERMISSIONS[res.target.role] || [], overrides } })
  } catch (error) {
    return NextResponse.json({ error: sanitizeError(error) }, { status: 500 })
  }
}

// PUT /api/user-permissions { userId, permission, granted } → accorde ou retire
export async function PUT(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}))
    const userId = typeof body.userId === 'string' ? body.userId : null
    const permission = typeof body.permission === 'string' ? body.permission.trim() : ''
    if (!permission || !/^[a-z]+(:[a-z-]+)+$/.test(permission)) {
      return NextResponse.json({ error: 'Permission invalide (ex : grades:read)' }, { status: 400 })
    }
    const res = await loadTarget(request, userId)
    if ('error' in res) return res.error

    const granted = body.granted !== false
    const override = await db.userPermissionOverride.upsert({
      where: { userId_permission: { userId: userId!, permission } },
      create: { userId: userId!, permission, granted, createdBy: res.user.id },
      update: { granted, createdBy: res.user.id },
    })
    return NextResponse.json({ data: override })
  } catch (error) {
    return NextResponse.json({ error: sanitizeError(error) }, { status: 500 })
  }
}

// DELETE /api/user-permissions?userId=…&permission=… → revient au rôle
export async function DELETE(request: NextRequest) {
  try {
    const url = new URL(request.url)
    const userId = url.searchParams.get('userId')
    const permission = url.searchParams.get('permission') || ''
    const res = await loadTarget(request, userId)
    if ('error' in res) return res.error
    await db.userPermissionOverride.deleteMany({ where: { userId: userId!, permission } })
    return NextResponse.json({ data: { userId, permission, removed: true } })
  } catch (error) {
    return NextResponse.json({ error: sanitizeError(error) }, { status: 500 })
  }
}
