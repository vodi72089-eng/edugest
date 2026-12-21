import { db } from '@/lib/db'
import { NextRequest, NextResponse } from 'next/server'
import bcrypt from 'bcryptjs'
import { encryptSecret } from '@/lib/gateway-keys'

// Inscription enseignant via lien/QR d'invitation (PUBLIC, sans session).
//  GET  ?token=…        → école, classes disponibles et cours connus
//  POST { token, … }    → crée une demande PENDING que l'admin approuvera

// Limiteur anti-abus en mémoire (par IP), même principe que parent-register.
const attempts = new Map<string, { count: number; last: number }>()
const WINDOW_MS = 15 * 60 * 1000
const MAX_ATTEMPTS = 15
function rateLimit(key: string): boolean {
  const now = Date.now()
  const e = attempts.get(key)
  if (e && now - e.last < WINDOW_MS && e.count >= MAX_ATTEMPTS) return false
  if (e && now - e.last >= WINDOW_MS) attempts.set(key, { count: 1, last: now })
  else attempts.set(key, { count: (e?.count || 0) + 1, last: now })
  return true
}
function clientIp(request: NextRequest): string {
  return request.headers.get('x-forwarded-for')?.split(',')[0]?.trim()
    || request.headers.get('x-real-ip')?.trim() || 'unknown'
}

/** Invitation utilisable : active, non expirée, avec des places restantes. */
async function loadInvite(token: string) {
  if (!token || token.length > 200) return null
  const invite = await db.teacherInvite.findUnique({
    where: { token },
    include: { school: { select: { id: true, name: true, shortName: true, logo: true, city: true } } },
  })
  if (!invite || !invite.isActive || invite.expiresAt.getTime() < Date.now() || invite.uses >= invite.maxUses) return null
  return invite
}

export async function GET(request: NextRequest) {
  try {
    if (!rateLimit(`tsignup-get:${clientIp(request)}`)) {
      return NextResponse.json({ error: 'Trop de tentatives' }, { status: 429 })
    }
    const token = new URL(request.url).searchParams.get('token') || ''
    const invite = await loadInvite(token)
    if (!invite) {
      return NextResponse.json({ error: 'Lien invalide ou expiré', expired: true }, { status: 404 })
    }

    const schoolYear = await db.schoolYear.findFirst({
      where: { schoolId: invite.schoolId },
      orderBy: [{ isActive: 'desc' }, { createdAt: 'desc' }],
      select: { id: true },
    })
    const [classes, subjects] = await Promise.all([
      schoolYear
        ? db.class.findMany({
            where: { schoolId: invite.schoolId, schoolYearId: schoolYear.id },
            select: { id: true, name: true, section: true, level: true, _count: { select: { students: true } } },
            orderBy: { name: 'asc' },
          })
        : Promise.resolve([]),
      schoolYear
        ? db.subject.findMany({
            where: { schoolId: invite.schoolId, schoolYearId: schoolYear.id },
            select: { name: true },
            distinct: ['name'],
            orderBy: { name: 'asc' },
          })
        : Promise.resolve([]),
    ])

    return NextResponse.json({
      data: {
        school: invite.school,
        label: invite.label,
        classes,
        subjects: subjects.map(s => s.name),
      },
    })
  } catch (error) {
    console.error('Error loading teacher invite:', error)
    return NextResponse.json({ error: 'Erreur serveur' }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  try {
    if (!rateLimit(`tsignup-post:${clientIp(request)}`)) {
      return NextResponse.json({ error: 'Trop de tentatives' }, { status: 429 })
    }
    const body = await request.json().catch(() => null)
    if (!body) return NextResponse.json({ error: 'Requête invalide' }, { status: 400 })

    const invite = await loadInvite(String(body.token || ''))
    if (!invite) {
      return NextResponse.json({ error: 'Lien invalide ou expiré' }, { status: 404 })
    }

    const name = String(body.name || '').trim()
    const phone = String(body.phone || '').trim()
    const email = String(body.email || '').trim() || null
    const password = String(body.password || '')
    const photoUrl = typeof body.photoUrl === 'string' && body.photoUrl.trim() ? body.photoUrl.trim() : null
    const classIds = Array.isArray(body.classIds) ? body.classIds.filter((v: unknown) => typeof v === 'string') : []
    const newClasses = Array.isArray(body.newClasses)
      ? body.newClasses
          .map((c: any) => ({ name: String(c?.name || '').trim(), section: c?.section || null, level: c?.level || null }))
          .filter((c: { name: string }) => c.name)
      : []
    const subjectNames = Array.isArray(body.subjectNames)
      ? [...new Set(body.subjectNames.map((s: unknown) => String(s).trim()).filter(Boolean))]
      : []
    const isTitulaire = body.isTitulaire === true

    // ── Validation ────────────────────────────────────────────────────────
    if (!name || !phone || !password) {
      return NextResponse.json({ error: 'Nom, téléphone et mot de passe requis' }, { status: 400 })
    }
    if (password.length < 8) {
      return NextResponse.json({ error: 'Le mot de passe doit contenir au moins 8 caractères' }, { status: 400 })
    }
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json({ error: 'Adresse email invalide' }, { status: 400 })
    }
    if (classIds.length === 0 && newClasses.length === 0) {
      return NextResponse.json({ error: 'Choisissez au moins une classe' }, { status: 400 })
    }
    if (subjectNames.length === 0) {
      return NextResponse.json({ error: 'Indiquez au moins un cours enseigné' }, { status: 400 })
    }
    // Import d'élèves : seulement dans une classe VIDE. On le signale au
    // professeur dès l'inscription au lieu d'attendre le refus de l'admin.
    if (classIds.length > 0) {
      const nonEmpty = await db.student.groupBy({
        by: ['classId'],
        where: { classId: { in: classIds }, schoolId: invite.schoolId },
        _count: { _all: true },
      })
      if (nonEmpty.length > 0) {
        return NextResponse.json(
          { error: "Import d'élèves impossible : une classe sélectionnée n'est pas vide. Choisissez une classe vide ou créez-en une nouvelle." },
          { status: 409 }
        )
      }
    }

    // Un compte existant ne peut pas être réutilisé par cette inscription.
    const taken = await db.user.findFirst({
      where: { OR: [{ phone }, ...(email ? [{ email }] : [])] },
      select: { id: true },
    })
    if (taken) {
      return NextResponse.json({ error: 'Un compte existe déjà avec ce numéro ou cet email. Connectez-vous.' }, { status: 409 })
    }

    // Une seule demande en attente par invitation et par téléphone.
    const pending = await db.teacherSignupRequest.findFirst({
      where: { inviteId: invite.id, phone, status: 'PENDING' },
      select: { id: true },
    })
    if (pending) {
      return NextResponse.json({ error: 'Une demande est déjà en attente pour ce numéro.' }, { status: 409 })
    }

    const passwordHash = await bcrypt.hash(password, 12)
    // Version chiffrée réversible : l'admin de l'école doit pouvoir voir le
    // mot de passe du professeur (l'architecture et les comptes sont chez lui).
    // Si la clé de chiffrement n'est pas configurée, on n'empêche pas
    // l'inscription : le mot de passe restera simplement non affichable.
    let passwordEnc: string | null = null
    try { passwordEnc = encryptSecret(password) } catch { passwordEnc = null }
    const created = await db.teacherSignupRequest.create({
      data: {
        inviteId: invite.id,
        schoolId: invite.schoolId,
        name,
        phone,
        email,
        passwordHash,
        passwordEnc,
        photoUrl,
        classIds: JSON.stringify(classIds),
        newClasses: JSON.stringify(newClasses),
        subjectNames: JSON.stringify(subjectNames),
        isTitulaire,
      },
      select: { id: true },
    })
    await db.teacherInvite.update({ where: { id: invite.id }, data: { uses: { increment: 1 } } })

    // L'admin est prévenu dans l'application (non bloquant).
    try {
      const admins = await db.user.findMany({
        where: { schoolId: invite.schoolId, role: { in: ['SCHOOL_ADMIN', 'DIRECTION'] }, isActive: true },
        select: { id: true },
      })
      if (admins.length) {
        await db.notification.createMany({
          data: admins.map(a => ({
            userId: a.id,
            title: 'Nouvelle demande d’inscription professeur',
            message: `${name} souhaite rejoindre l’école. Vérifiez la demande dans Personnel.`,
            type: 'INFO',
            schoolId: invite.schoolId,
          })),
        })
      }
    } catch { /* notification non bloquante */ }

    return NextResponse.json({ data: { id: created.id, status: 'PENDING' } }, { status: 201 })
  } catch (error) {
    console.error('Error submitting teacher signup:', error)
    return NextResponse.json({ error: 'Erreur serveur' }, { status: 500 })
  }
}
