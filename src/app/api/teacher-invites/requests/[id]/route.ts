import { db } from '@/lib/db'
import { NextRequest, NextResponse } from 'next/server'
import { requireRole, sanitizeError } from '@/lib/auth'
import bcrypt from 'bcryptjs'

// Décision de l'admin sur une demande d'inscription enseignant.
const REVIEW_ROLES = ['SUPER_ADMIN_GLOBAL', 'SCHOOL_ADMIN', 'ADMIN_FREEMIUM', 'DIRECTION']

function parseJsonArray<T>(raw: string | null | undefined): T[] {
  if (!raw) return []
  try { const v = JSON.parse(raw); return Array.isArray(v) ? v : [] } catch { return [] }
}

// PATCH /api/teacher-invites/requests/[id] { decision: 'APPROVE' | 'REJECT', isTitulaire? }
//
// Règles métier appliquées à l'approbation :
//  - un professeur = un seul cours par classe (pas de doublon classe+cours
//    entre deux professeurs de la même école) ;
//  - les classes demandées doivent appartenir à l'école ;
//  - les classes inexistantes sont créées dans l'année scolaire active ;
//  - le compte n'est créé qu'ici, avec le mot de passe choisi par le professeur.
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const auth = await requireRole(request, REVIEW_ROLES)
    if ('error' in auth) return auth.error
    const { user } = auth
    const { id } = await params

    const signup = await db.teacherSignupRequest.findUnique({ where: { id } })
    if (!signup) return NextResponse.json({ error: 'Demande introuvable' }, { status: 404 })
    if (user.role !== 'SUPER_ADMIN_GLOBAL' && signup.schoolId !== user.schoolId) {
      return NextResponse.json({ error: 'Accès non autorisé' }, { status: 403 })
    }
    if (signup.status !== 'PENDING') {
      return NextResponse.json({ error: `Demande déjà traitée (${signup.status})` }, { status: 409 })
    }

    const body = await request.json().catch(() => ({}))
    const decision = String(body.decision || '').toUpperCase()
    if (!['APPROVE', 'REJECT'].includes(decision)) {
      return NextResponse.json({ error: 'decision doit être APPROVE ou REJECT' }, { status: 400 })
    }

    if (decision === 'REJECT') {
      const rejected = await db.teacherSignupRequest.update({
        where: { id },
        data: { status: 'REJECTED', reviewedBy: user.id, reviewedAt: new Date(), passwordEnc: null },
        select: { id: true, status: true },
      })
      return NextResponse.json({ data: rejected })
    }

    // ── APPROBATION ────────────────────────────────────────────────────────
    // Compte déjà existant (même téléphone) : on refuse sans rien modifier.
    const phoneTaken = await db.user.findFirst({ where: { phone: signup.phone }, select: { id: true } })
    if (phoneTaken) {
      return NextResponse.json({ error: 'Un compte utilise déjà ce numéro de téléphone.' }, { status: 409 })
    }
    if (signup.email) {
      const emailTaken = await db.user.findFirst({ where: { email: signup.email }, select: { id: true } })
      if (emailTaken) {
        return NextResponse.json({ error: 'Un compte utilise déjà cette adresse email.' }, { status: 409 })
      }
    }

    // Année scolaire active de l'école (pour rattacher classes et cours).
    const schoolYear = await db.schoolYear.findFirst({
      where: { schoolId: signup.schoolId },
      orderBy: [{ isActive: 'desc' }, { createdAt: 'desc' }],
    })
    if (!schoolYear) {
      return NextResponse.json({ error: "Aucune année scolaire pour cette école." }, { status: 400 })
    }

    // Classes existantes demandées : elles doivent appartenir à l'école.
    const requestedIds = parseJsonArray<string>(signup.classIds)
    const existingClasses = requestedIds.length
      ? await db.class.findMany({
          where: { id: { in: requestedIds }, schoolId: signup.schoolId },
          select: { id: true, name: true, schoolYearId: true },
        })
      : []
    if (existingClasses.length !== requestedIds.length) {
      return NextResponse.json({ error: 'Une classe demandée est introuvable dans cette école.' }, { status: 400 })
    }

    // Nouvelles classes : créées dans l'année active, refusées si le nom existe déjà.
    const newClasses = parseJsonArray<{ name?: string; section?: string; level?: string }>(signup.newClasses)
    // Cours demandés par le professeur.
    const subjectNames = [...new Set(
      parseJsonArray<string>(signup.subjectNames).map(s => String(s).trim()).filter(Boolean),
    )]

    const isTitulaire = typeof body.isTitulaire === 'boolean' ? body.isTitulaire : signup.isTitulaire

    const result = await db.$transaction(async (tx) => {
      const createdUser = await tx.user.create({
        data: {
          name: signup.name,
          email: signup.email || null,
          phone: signup.phone,
          password: signup.passwordHash,
          role: 'TEACHER',
          schoolId: signup.schoolId,
          isActive: true,
          isVerified: true,
          profileImageUrl: signup.photoUrl || null,
          subjectName: subjectNames.join(', ') || null,
          isTitulaire,
        },
        select: { id: true, name: true, role: true },
      })

      // ── Règle : l'import d'élèves ne se fait que dans une classe VIDE ──
      // Avant d'affecter le professeur, on vérifie qu'aucune classe demandée
      // ne contient déjà des élèves ; sinon on refuse la demande entière.
      const nonEmpty = await tx.student.groupBy({
        by: ['classId'],
        where: { classId: { in: existingClasses.map(c => c.id) } },
        _count: { _all: true },
      })
      if (nonEmpty.length > 0) {
        const names = existingClasses.filter(c => nonEmpty.some(n => n.classId === c.id)).map(c => c.name)
        throw new Error(`Classe non vide : ${names.join(', ')}. L'import d'élèves n'est autorisé que dans une classe vide.`)
      }

      const classIds = existingClasses.map(c => c.id)
      const createdClassNames: string[] = []
      for (const nc of newClasses) {
        const name = String(nc.name || '').trim()
        if (!name) continue
        // Une classe unique par (nom, année) : on réutilise si elle existe déjà.
        const found = await tx.class.findFirst({
          where: { name, schoolYearId: schoolYear.id, schoolId: signup.schoolId },
          select: { id: true },
        })
        if (found) { classIds.push(found.id); continue }
        const cls = await tx.class.create({
          data: {
            name,
            section: nc.section || null,
            level: nc.level || null,
            schoolId: signup.schoolId,
            schoolYearId: schoolYear.id,
          },
          select: { id: true },
        })
        classIds.push(cls.id)
        createdClassNames.push(name)
      }

      // Affectations cours ↔ classes, avec la règle d'unicité métier :
      // un même cours dans une même classe ne peut pas être donné par deux
      // professeurs. (La contrainte Prisma existante ne couvre que le même
      // professeur.)
      let assignments = 0
      for (const classId of [...new Set(classIds)]) {
        for (const subjName of subjectNames) {
          let subject = await tx.subject.findFirst({
            where: { classId, name: { equals: subjName } },
            select: { id: true },
          })
          if (subject) {
            const taken = await tx.teacherAssignment.findFirst({
              where: { classId, subjectId: subject.id, NOT: { teacherId: createdUser.id } },
              select: { teacherId: true },
            })
            if (taken) {
              throw new Error(`Le cours « ${subjName} » est déjà donné dans cette classe par un autre professeur.`)
            }
          } else {
            subject = await tx.subject.create({
              data: {
                name: subjName,
                schoolId: signup.schoolId,
                schoolYearId: schoolYear.id,
                classId,
              },
              select: { id: true },
            })
          }
          const already = await tx.teacherAssignment.findFirst({
            where: { teacherId: createdUser.id, classId, subjectId: subject.id },
            select: { id: true },
          })
          if (!already) {
            await tx.teacherAssignment.create({
              data: { teacherId: createdUser.id, classId, subjectId: subject.id },
            })
            assignments++
          }
        }
      }

      await tx.teacherSignupRequest.update({
        where: { id },
        data: {
          status: 'APPROVED',
          reviewedBy: user.id,
          reviewedAt: new Date(),
          createdUserId: createdUser.id,
          isTitulaire,
          // Le mot de passe chiffré n'a plus de raison d'être conservé.
          passwordEnc: null,
        },
      })

      return { user: createdUser, assignments, classesCreated: createdClassNames }
    })

    return NextResponse.json({ data: result })
  } catch (error) {
    // Erreur métier (doublon de cours) → 409 lisible, pas un 500 générique.
    const message = error instanceof Error ? error.message : String(error)
    const status = /déjà donné/.test(message) ? 409 : /Classe non vide/.test(message) ? 409 : 500
    console.error('Error reviewing teacher signup:', error)
    return NextResponse.json({ error: sanitizeError(error) }, { status })
  }
}
