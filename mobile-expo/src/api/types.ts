/**
 * Types de l'API — sous-ensemble **des champs réellement utilisés par les
 * écrans mobiles**, aligné sur `prisma/schema.prisma` (web/desktop). Les
 * interfaces sont volontairement tolérantes (`| null`) : le serveur renvoie
 * souvent `null` pour les relations absentes, et un écran ne doit jamais
 * planter sur une donnée manquante.
 */

export type UserRole =
  | 'SUPER_ADMIN_GLOBAL' | 'SCHOOL_ADMIN' | 'DIRECTION' | 'DIRECTION_MATERNELLE'
  | 'DIRECTION_PRIMAIRE' | 'DIRECTION_SECONDAIRE' | 'SECRETARY' | 'CASHIER'
  | 'DISCIPLINE' | 'DISCIPLINE_MATERNELLE' | 'DISCIPLINE_PRIMAIRE'
  | 'DISCIPLINE_SECONDAIRE' | 'TEACHER' | 'HEAD_TEACHER' | 'PARENT' | 'MEDICAL'
  | 'EPS' | 'CORPORATE_ADMIN' | 'SUPPORT_AGENT';

export interface AuthUser {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  role: UserRole;
  schoolId: string | null;
  isActive?: boolean;
  profileImageUrl?: string | null;
}

export interface School {
  id: string;
  name: string;
  shortName: string | null;
  logo?: string | null;
  coverImage?: string | null;
  city?: string | null;
  province?: string | null;
  schoolType?: string | null;
  schoolCategory?: string | null;
  subscriptionTier?: string | null;
  subscriptionStatus?: string | null;
  subscriptionEndDate?: string | null;
  isActive?: boolean;
  _count?: { students?: number; classes?: number; users?: number };
}

export interface SessionPayload {
  user: AuthUser;
  school: School | null;
  token?: string;
}

export interface Student {
  id: string;
  matricule: string;
  firstName: string;
  lastName: string;
  photoUrl?: string | null;
  gender?: string | null;
  dateOfBirth?: string | null;
  classId: string | null;
  schoolId: string;
  parentId?: string | null;
  isArchived?: boolean;
  class?: { id: string; name: string; section?: string | null } | null;
  parent?: { id: string; name: string; phone?: string | null } | null;
}

export interface ClassRoom {
  id: string;
  name: string;
  section?: string | null;
  schoolId: string;
  headTeacherId?: string | null;
  _count?: { students?: number };
  headTeacher?: { id: string; name: string } | null;
}

export interface PaymentRecord {
  id: string;
  studentId: string;
  schoolId: string;
  amount: number;
  paidAmount: number;
  trimester: string;
  paymentMethod?: string | null;
  status: string;
  receiptNumber?: string | null;
  referenceNumber?: string | null;
  paidAt?: string | null;
  createdAt: string;
  student?: Student | null;
}

export interface Grade {
  id: string;
  studentId: string;
  classId: string;
  subjectId?: string | null;
  subjectName?: string | null;
  score: number;
  coefficient?: number | null;
  trimester: string;
  comment?: string | null;
  createdAt: string;
  student?: Student | null;
}

export interface AttendanceRow {
  studentId: string;
  firstName: string;
  lastName: string;
  matricule: string;
  status: string;
}

export interface DisciplineRecord {
  id: string;
  studentId: string;
  type: string;
  severity?: string | null;
  title: string;
  description?: string | null;
  points?: number | null;
  listType?: string | null;
  status?: string | null;
  createdAt: string;
  student?: Student | null;
}

export interface Communication {
  id: string;
  title: string;
  content: string;
  type?: string | null;
  status?: string | null;
  createdAt: string;
  sender?: { id: string; name: string } | null;
}

export interface Convocation {
  id: string;
  studentId: string;
  motif: string;
  date: string;
  status: string;
  createdBy?: string | null;
  student?: Student | null;
}

export interface AppNotification {
  id: string;
  title: string;
  message: string;
  type: string;
  isRead: boolean;
  relatedId?: string | null;
  createdAt: string;
}

export interface Debt {
  id: string;
  student: Student | null;
  amount: number;
  paidAmount: number;
  remaining: number;
  trimester: string;
  status: string;
}

export interface SchoolStats {
  totalStudents?: number;
  maleStudents?: number;
  femaleStudents?: number;
  totalClasses?: number;
  totalUsers?: number;
  collectedAmount?: number;
  expectedAmount?: number;
  collectionRate?: number;
  overduePayments?: number;
  [key: string]: unknown;
}

export interface AdminAnalytics {
  schools: { total: number; active: number; byTier: { tier: string; count: number }[] };
  users: { total: number; byRole: { role: string; count: number }[] };
  students: { total: number };
  finance: { collected: number; expected: number; rate: number };
  [key: string]: unknown;
}

/** Enveloppe standard des routes API (certaines renvoient un tableau nu). */
export interface ListResponse<T> {
  data: T[];
  pagination?: { page: number; limit: number; total: number; totalPages: number };
  totalUsers?: number;
}
