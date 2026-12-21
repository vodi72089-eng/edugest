import { NextRequest, NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import { db } from '@/lib/db';
import { requirePermission, verifySchoolAccess, sanitizeError } from '@/lib/auth';
import { checkCanCreateStudent } from '@/lib/subscription-server';
import { getTierLimits } from '@/lib/subscription';
import { logAudit } from '@/lib/audit';
import { parseCsv, normalizeHeader as norm } from '@/lib/csv';

// Même génération de mot de passe que /api/students (jamais stocké en clair).
function generateRandomPassword(length: number = 12): string {
  return crypto.randomBytes(length).toString('base64').slice(0, length);
}

// ─── /api/school/import-csv — import de l'existant à l'onboarding ───────────
// Une école n'arrive pas vide : listes Excel des élèves et des enseignants.
// POST { type: 'students' | 'teachers', csv, schoolId?, dryRun?, skipDuplicates? }
//   - students : prénom, nom, classe (création auto), sexe, date de naissance,
//     téléphone, téléphone parent (rattache au compte parent existant)
//   - teachers : nom, email, téléphone, matière, classes (séparées par |)
// Retourne un rapport ligne par ligne. Aucune donnée n'est inventée : les
// lignes invalides sont écartées et listées, jamais corrigées en silence.

const MAX_ROWS = 2000;

const STUDENT_HEADERS: Record<string, string> = {
  firstname: 'firstName', prenom: 'firstName',
  lastname: 'lastName', nom: 'lastName',
  class: 'className', classe: 'className', classeeleve: 'className',
  gender: 'gender', sexe: 'gender',
  dateofbirth: 'dateOfBirth', datenaissance: 'dateOfBirth', naissance: 'dateOfBirth',
  phone: 'phone', telephone: 'phone', tel: 'phone',
  parentphone: 'parentPhone', telephoneparent: 'parentPhone', telparent: 'parentPhone',
  address: 'address', adresse: 'address',
};

const TEACHER_HEADERS: Record<string, string> = {
  name: 'name', nom: 'name', nomcomplet: 'name',
  email: 'email', mail: 'email',
  phone: 'phone', telephone: 'phone', tel: 'phone',
  subject: 'subject', matiere: 'subject', cours: 'subject',
  classes: 'classes', classe: 'classes',
};

function mapRow(headers: string[], cells: string[], map: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = {};
  headers.forEach((h, idx) => {
    const key = map[norm(h)];
    if (key) out[key] = (cells[idx] || '').trim();
  });
  return out;
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const type = String(body.type || '');
    if (type !== 'students' && type !== 'teachers') {
      return NextResponse.json({ error: "type doit être 'students' ou 'teachers'" }, { status: 400 });
    }

    const authResult = await requirePermission(request, type === 'students' ? 'students:create' : 'users:create');
    if ('error' in authResult) return authResult.error;
    const { user } = authResult;

    const schoolId = String(body.schoolId || user.schoolId || '');
    if (!schoolId) return NextResponse.json({ error: 'schoolId requis' }, { status: 400 });
    if (!verifySchoolAccess(user, schoolId)) {
      return NextResponse.json({ error: 'Accès non autorisé à cette école' }, { status: 403 });
    }

    const csv = String(body.csv || '');
    if (!csv.trim()) return NextResponse.json({ error: 'csv vide' }, { status: 400 });
    const dryRun = body.dryRun === true;
    const skipDuplicates = body.skipDuplicates !== false;

    const rows = parseCsv(csv);
    if (rows.length < 2) return NextResponse.json({ error: 'CSV sans données (en-tête + au moins une ligne attendus)' }, { status: 400 });
    const headers = rows[0];
    const dataRows = rows.slice(1);
    if (dataRows.length > MAX_ROWS) {
      return NextResponse.json({ error: `Trop de lignes (${dataRows.length}) : maximum ${MAX_ROWS} par import` }, { status: 400 });
    }

    const school = await db.school.findUnique({
      where: { id: schoolId },
      select: { shortName: true },
    });
    if (!school) return NextResponse.json({ error: 'École introuvable' }, { status: 404 });

    const activeYear = await db.schoolYear.findFirst({
      where: { schoolId, isActive: true },
      orderBy: { createdAt: 'desc' },
      select: { id: true },
    });
    if (!activeYear) {
      return NextResponse.json({ error: 'Aucune année scolaire active pour cette école' }, { status: 400 });
    }

    const errors: Array<{ line: number; message: string }> = [];
    const credentials: Array<{ line: number; email: string; password: string }> = [];
    let created = 0;
    let skipped = 0;
    let classesCreated = 0;

    if (type === 'students') {
      // Contrôle du forfait UNE fois (pas une requête par ligne).
      const limitCheck = await checkCanCreateStudent(schoolId);
      if (!limitCheck.ok) {
        return NextResponse.json(
          { error: limitCheck.error, limit: limitCheck.limit, current: limitCheck.current, tierLimit: true },
          { status: 403 }
        );
      }

      const classes = await db.class.findMany({ where: { schoolId }, select: { id: true, name: true } });
      const classByName = new Map(classes.map((c) => [norm(c.name), c.id]));
      const year = new Date().getFullYear();
      const matriculePrefix = `${school.shortName}-${year}`;

      for (let i = 0; i < dataRows.length; i++) {
        const line = i + 2;
        const r = mapRow(headers, dataRows[i], STUDENT_HEADERS);
        if (!r.firstName || !r.lastName || !r.className) {
          errors.push({ line, message: 'prénom, nom et classe sont requis' });
          continue;
        }
        try {
          let classId = classByName.get(norm(r.className));
          if (!classId) {
            if (dryRun) {
              classId = '__dry__';
              classByName.set(norm(r.className), classId);
              classesCreated++;
            } else {
              const createdClass = await db.class.create({
                data: { name: r.className, schoolId, schoolYearId: activeYear.id },
                select: { id: true },
              });
              classId = createdClass.id;
              classByName.set(norm(r.className), classId);
              classesCreated++;
            }
          }

          if (skipDuplicates) {
            const dup = await db.student.findFirst({
              where: {
                schoolId,
                schoolYearId: activeYear.id,
                firstName: r.firstName,
                lastName: r.lastName,
                ...(classId !== '__dry__' ? { classId } : {}),
              },
              select: { id: true },
            });
            if (dup) { skipped++; continue; }
          }

          let parentId: string | undefined;
          if (r.parentPhone) {
            const parent = await db.user.findUnique({ where: { phone: r.parentPhone }, select: { id: true, role: true } });
            if (parent && parent.role === 'PARENT') parentId = parent.id;
          }

          if (dryRun) { created++; continue; }

          // Matricule atomique : reprise sur collision P2002 (même schéma que /api/students).
          let createdStudent: { id: string } | null = null;
          for (let attempt = 0; attempt < 5 && !createdStudent; attempt++) {
            const existingCount = await db.student.count({
              where: { schoolId, matricule: { startsWith: matriculePrefix } },
            });
            const matricule = `${matriculePrefix}-${String(existingCount + 1 + attempt).padStart(3, '0')}`;
            try {
              createdStudent = await db.student.create({
                data: {
                  matricule,
                  firstName: r.firstName,
                  lastName: r.lastName,
                  dateOfBirth: r.dateOfBirth && !Number.isNaN(Date.parse(r.dateOfBirth)) ? new Date(r.dateOfBirth) : null,
                  gender: r.gender || null,
                  address: r.address || null,
                  phone: r.phone || null,
                  classId: classId as string,
                  parentId,
                  schoolId,
                  schoolYearId: activeYear.id,
                },
                select: { id: true },
              });
            } catch (e) {
              const isP2002 = typeof e === 'object' && e !== null && (e as { code?: string }).code === 'P2002';
              if (!isP2002) throw e;
            }
          }
          if (!createdStudent) throw new Error('matricule impossible à générer');
          created++;
        } catch (e) {
          errors.push({ line, message: e instanceof Error ? e.message : 'erreur inconnue' });
        }
      }
    } else {
      // ── Enseignants ──
      const tierSchool = await db.school.findUnique({ where: { id: schoolId }, select: { subscriptionTier: true } });
      const maxTeachers = getTierLimits(tierSchool?.subscriptionTier || 'FREEMIUM').maxTeachers;
      const teacherCount = await db.user.count({
        where: { schoolId, role: { in: ['TEACHER', 'HEAD_TEACHER'] }, isActive: true },
      });
      let remaining = Math.max(maxTeachers - teacherCount, 0);

      for (let i = 0; i < dataRows.length; i++) {
        const line = i + 2;
        const r = mapRow(headers, dataRows[i], TEACHER_HEADERS);
        if (!r.name || !r.email) {
          errors.push({ line, message: 'nom et email sont requis' });
          continue;
        }
        if (!r.phone) {
          errors.push({ line, message: 'téléphone requis (identifiant unique du compte)' });
          continue;
        }
        if (remaining <= 0) {
          errors.push({ line, message: `Limite d'enseignants du forfait atteinte (${maxTeachers})` });
          continue;
        }
        try {
          const existing = await db.user.findUnique({ where: { email: r.email }, select: { id: true } });
          if (existing) { skipped++; continue; }

          // Classes : noms séparés par | ; les classes inconnues sont créées.
          const classNames = (r.classes || '').split('|').map((s) => s.trim()).filter(Boolean);

          if (dryRun) { created++; remaining--; continue; }

          const password = generateRandomPassword();
          const hashed = await bcrypt.hash(password, 12);
          const teacher = await db.user.create({
            data: {
              name: r.name,
              email: r.email,
              phone: r.phone,
              password: hashed,
              role: 'TEACHER',
              schoolId,
              isActive: true,
            },
            select: { id: true },
          });
          credentials.push({ line, email: r.email, password });

          for (const className of classNames) {
            let cls = await db.class.findFirst({ where: { schoolId, name: className }, select: { id: true } });
            if (!cls) {
              cls = await db.class.create({
                data: { name: className, schoolId, schoolYearId: activeYear.id },
                select: { id: true },
              });
              classesCreated++;
            }
            // L'affectation exige une matière réelle : on n'affecte que si la
            // matière existe déjà pour l'école (jamais de matière inventée).
            if (r.subject) {
              const subject = await db.subject.findFirst({
                where: { schoolId, name: r.subject },
                select: { id: true },
              });
              if (subject) {
                await db.teacherAssignment.create({
                  data: { teacherId: teacher.id, classId: cls.id, subjectId: subject.id },
                }).catch(() => { /* affectation déjà existante : ignorée */ });
              }
            }
          }
          created++;
          remaining--;
        } catch (e) {
          errors.push({ line, message: e instanceof Error ? e.message : 'erreur inconnue' });
        }
      }
    }

    if (!dryRun) {
      await logAudit({
        action: 'BULK_IMPORT',
        userId: user.id,
        userName: user.name || '',
        userRole: user.role,
        entityType: type === 'students' ? 'Student' : 'User',
        details: `Import CSV ${type} : ${created} créés, ${skipped} ignorés, ${errors.length} erreur(s), ${classesCreated} classe(s) créée(s)`,
        schoolId,
        meta: { type, created, skipped, errors: errors.length, classesCreated },
      });
    }

    return NextResponse.json({
      data: {
        type,
        dryRun,
        total: dataRows.length,
        created,
        skipped,
        errors,
        classesCreated,
        // Mots de passe générés : affichés UNE seule fois, jamais re-stockés en clair.
        ...(credentials.length ? { credentials } : {}),
      },
    });
  } catch (error) {
    console.error('[ImportCSV] error:', error);
    return NextResponse.json({ error: sanitizeError(error) }, { status: 500 });
  }
}
