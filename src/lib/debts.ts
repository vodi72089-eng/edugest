import { db } from './db';

// Calcul des dettes d'une école, extrait de /api/debts pour être réutilisé par
// les relances (/api/debts/reminders) : une seule vérité sur « qui doit quoi ».

export interface StudentDebt {
  id: string;
  student: {
    id: string;
    firstName: string;
    lastName: string;
    matricule: string;
    photoUrl: string | null;
    classId: string;
    parentId: string | null;
    parent: { id: string; name: string; phone: string | null } | null;
    class: { id: string; name: string; section: string | null };
  } | null;
  amount: number;
  paidAmount: number;
  remaining: number;
  trimester: string;
  status: string;
  paymentMethod: null;
  createdAt: Date;
}

export async function computeSchoolDebts(schoolId: string): Promise<StudentDebt[]> {
  // Année scolaire active
  const activeYear = await db.schoolYear.findFirst({
    where: { schoolId, isActive: true },
    orderBy: { createdAt: 'desc' },
  });

  // Grille tarifaire de l'école
  const schoolFees = await db.schoolFee.findMany({
    where: { schoolId, isActive: true },
    select: { classId: true, trimester: true, amount: true },
  });
  const feeByClassTrimester = new Map<string, Map<string, number>>();
  for (const fee of schoolFees) {
    if (!feeByClassTrimester.has(fee.classId)) feeByClassTrimester.set(fee.classId, new Map());
    feeByClassTrimester.get(fee.classId)!.set(fee.trimester, fee.amount);
  }

  // Élèves de l'école (année active)
  const studentWhere: Record<string, unknown> = { schoolId };
  if (activeYear) studentWhere.schoolYearId = activeYear.id;

  const students = await db.student.findMany({
    where: studentWhere,
    select: {
      id: true, firstName: true, lastName: true, matricule: true, photoUrl: true,
      classId: true, parentId: true,
      parent: { select: { id: true, name: true, phone: true } },
      class: { select: { id: true, name: true, section: true } },
    },
  });

  // Encaissements bornés à l'ANNÉE ACTIVE (même raison que /api/debts :
  // un versement d'une année précédente ne doit pas solder l'année en cours).
  const paymentWhere: Record<string, unknown> = {
    schoolId,
    status: { in: ['PAID', 'PARTIAL'] },
  };
  if (activeYear?.startDate && activeYear?.endDate) {
    paymentWhere.createdAt = { gte: activeYear.startDate, lte: activeYear.endDate };
  }
  const payments = await db.paymentRecord.findMany({
    where: paymentWhere,
    select: { studentId: true, trimester: true, paidAmount: true },
  });

  const paidByStudentTrimester = new Map<string, Map<string, number>>();
  for (const p of payments) {
    if (!paidByStudentTrimester.has(p.studentId)) paidByStudentTrimester.set(p.studentId, new Map());
    const triMap = paidByStudentTrimester.get(p.studentId)!;
    triMap.set(p.trimester, (triMap.get(p.trimester) || 0) + p.paidAmount);
  }

  const debts: StudentDebt[] = [];
  for (const student of students) {
    const fees = feeByClassTrimester.get(student.classId);
    if (!fees) continue;
    const paidMap = paidByStudentTrimester.get(student.id);
    for (const trimester of ['T1', 'T2', 'T3']) {
      const feeAmount = fees.get(trimester);
      if (!feeAmount) continue;
      const paid = paidMap?.get(trimester) || 0;
      const remaining = feeAmount - paid;
      if (remaining > 0) {
        debts.push({
          id: `${student.id}-${trimester}`,
          student,
          amount: feeAmount,
          paidAmount: paid,
          remaining,
          trimester,
          status: paid > 0 ? 'PARTIAL' : 'PENDING',
          paymentMethod: null,
          createdAt: new Date(),
        });
      }
    }
  }
  debts.sort((a, b) => b.remaining - a.remaining);
  return debts;
}

/** Dettes agrégées par élève (une famille peut devoir sur plusieurs trimestres). */
export function aggregateByStudent(debts: StudentDebt[]) {
  const map = new Map<string, {
    studentId: string;
    name: string;
    matricule: string;
    className: string;
    parentName: string | null;
    parentPhone: string | null;
    total: number;
    trimesters: string[];
  }>();
  for (const d of debts) {
    if (!d.student) continue;
    const key = d.student.id;
    const current = map.get(key) || {
      studentId: key,
      name: `${d.student.firstName} ${d.student.lastName}`,
      matricule: d.student.matricule,
      className: d.student.class?.name || '',
      parentName: d.student.parent?.name || null,
      parentPhone: d.student.parent?.phone || null,
      total: 0,
      trimesters: [],
    };
    current.total += d.remaining;
    if (!current.trimesters.includes(d.trimester)) current.trimesters.push(d.trimester);
    map.set(key, current);
  }
  return Array.from(map.values()).sort((a, b) => b.total - a.total);
}
