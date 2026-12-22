/**
 * Couche de données (React Query) — un hook par besoin d'écran.
 *
 * Conventions :
 *  - `enabled` est toujours piloté par la présence de l'identifiant requis
 *    (`schoolId`, `studentId`…) : jamais de requête avec un identifiant vide
 *    (c'est ce qui provoquait des 403 « School ID required » côté web) ;
 *  - `staleTime` court sur les listes opérationnelles (30 s), long sur les
 *    référentiels (10 min) ;
 *  - les mutations invalident précisément leurs clés (pas de `invalidateQueries()`
 *    global qui recharge tout l'écran).
 */
import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseQueryOptions,
} from '@tanstack/react-query';
import { apiDelete, apiFetch, apiGet, apiPost, apiPut, unwrap } from './client';
import type {
  AdminAnalytics,
  AppNotification,
  AttendanceRow,
  ClassRoom,
  Communication,
  Convocation,
  Debt,
  DisciplineRecord,
  Grade,
  ListResponse,
  PaymentRecord,
  School,
  SchoolStats,
  Student,
  UserRole,
} from './types';

// ─── Clés de cache ───────────────────────────────────────────────────────────
export const qk = {
  stats: (schoolId: string | null) => ['stats', schoolId] as const,
  adminAnalytics: () => ['admin-analytics'] as const,
  students: (filters: Record<string, unknown>) => ['students', filters] as const,
  student: (id: string) => ['student', id] as const,
  classes: (schoolId: string | null) => ['classes', schoolId] as const,
  payments: (filters: Record<string, unknown>) => ['payments', filters] as const,
  grades: (filters: Record<string, unknown>) => ['grades', filters] as const,
  attendance: (classId: string, date: string) => ['attendance', classId, date] as const,
  debts: (schoolId: string | null) => ['debts', schoolId] as const,
  discipline: (schoolId: string | null) => ['discipline', schoolId] as const,
  communications: (schoolId: string | null) => ['communications', schoolId] as const,
  convocations: (schoolId: string | null) => ['convocations', schoolId] as const,
  notifications: () => ['notifications'] as const,
  personnel: (schoolId: string | null) => ['personnel', schoolId] as const,
  schools: (filters: Record<string, unknown>) => ['schools', filters] as const,
  finance: (schoolId: string | null) => ['finance', schoolId] as const,
  subscription: () => ['subscription'] as const,
  assignments: (teacherId: string | null) => ['assignments', teacherId] as const,
} as const;

type CommonQueryOptions<T> = Omit<UseQueryOptions<T, Error, T>, 'queryKey' | 'queryFn'>;

// ─── Tableau de bord ─────────────────────────────────────────────────────────
export function useStats(schoolId: string | null, options?: CommonQueryOptions<SchoolStats>) {
  return useQuery<SchoolStats>({
    queryKey: qk.stats(schoolId),
    queryFn: async ({ signal }) => unwrap<SchoolStats>(await apiGet('/api/stats', { schoolId: schoolId ?? undefined }, signal)),
    enabled: Boolean(schoolId),
    staleTime: 30_000,
    ...options,
  });
}

export function useAdminAnalytics(options?: CommonQueryOptions<AdminAnalytics>) {
  return useQuery<AdminAnalytics>({
    queryKey: qk.adminAnalytics(),
    queryFn: async ({ signal }) => unwrap<AdminAnalytics>(await apiGet('/api/admin-analytics', undefined, signal)),
    staleTime: 60_000,
    ...options,
  });
}

export function useFinanceOverview(schoolId: string | null) {
  return useQuery({
    queryKey: qk.finance(schoolId),
    queryFn: async ({ signal }) => unwrap<Record<string, number>>(await apiGet('/api/finance-overview', { schoolId: schoolId ?? undefined }, signal)),
    enabled: Boolean(schoolId),
    staleTime: 60_000,
  });
}

export function useSubscriptionStatus() {
  return useQuery({
    queryKey: qk.subscription(),
    queryFn: async ({ signal }) => unwrap<Record<string, unknown>>(await apiGet('/api/subscription/status', undefined, signal)),
    staleTime: 5 * 60_000,
  });
}

// ─── Élèves ──────────────────────────────────────────────────────────────────
export interface StudentFilters {
  schoolId?: string | null;
  search?: string;
  classId?: string;
  limit?: number;
  page?: number;
}

export function useStudents(filters: StudentFilters) {
  return useQuery({
    queryKey: qk.students(filters as Record<string, unknown>),
    queryFn: async ({ signal }) => {
      const payload = await apiGet<ListResponse<Student>>(
        '/api/students',
        {
          schoolId: filters.schoolId ?? undefined,
          search: filters.search || undefined,
          classId: filters.classId || undefined,
          limit: filters.limit ?? 50,
          page: filters.page ?? 1,
        },
        signal,
      );
      return {
        students: unwrap<Student[]>(payload) ?? [],
        totalUsers: (payload as { totalUsers?: number }).totalUsers ?? 0,
      };
    },
    enabled: Boolean(filters.schoolId),
    staleTime: 30_000,
  });
}

export function useStudent(studentId: string | null) {
  return useQuery({
    queryKey: qk.student(studentId ?? ''),
    queryFn: async ({ signal }) => unwrap<Student>(await apiGet(`/api/students/${studentId}`, undefined, signal)),
    enabled: Boolean(studentId),
    staleTime: 60_000,
  });
}

export function useClasses(schoolId: string | null) {
  return useQuery({
    queryKey: qk.classes(schoolId),
    queryFn: async ({ signal }) => unwrap<ClassRoom[]>(await apiGet('/api/classes', { schoolId: schoolId ?? undefined, limit: 100 }, signal)) ?? [],
    enabled: Boolean(schoolId),
    staleTime: 5 * 60_000,
  });
}

// ─── Paiements & finances ────────────────────────────────────────────────────
export interface PaymentFilters {
  schoolId?: string | null;
  studentId?: string;
  limit?: number;
  page?: number;
}

export function usePayments(filters: PaymentFilters) {
  return useQuery({
    queryKey: qk.payments(filters as Record<string, unknown>),
    queryFn: async ({ signal }) => {
      const payload = await apiGet<ListResponse<PaymentRecord>>(
        '/api/payments',
        {
          schoolId: filters.schoolId ?? undefined,
          studentId: filters.studentId || undefined,
          limit: filters.limit ?? 30,
          page: filters.page ?? 1,
        },
        signal,
      );
      return unwrap<PaymentRecord[]>(payload) ?? [];
    },
    enabled: Boolean(filters.schoolId),
    staleTime: 20_000,
  });
}

export interface NewPaymentInput {
  schoolId: string;
  studentId: string;
  amount: number;
  paidAmount: number;
  trimester: string;
  paymentMethod?: string;
}

export function useCreatePayment() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (input: NewPaymentInput) =>
      unwrap<PaymentRecord>(await apiPost('/api/payments', input)),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ['payments'] });
      void client.invalidateQueries({ queryKey: ['debts'] });
      void client.invalidateQueries({ queryKey: ['stats'] });
    },
  });
}

export function useDebts(schoolId: string | null) {
  return useQuery({
    queryKey: qk.debts(schoolId),
    // /api/debts renvoie un TABLEAU NU (pas d'enveloppe { data }).
    queryFn: async ({ signal }) => unwrap<Debt[]>(await apiGet('/api/debts', { schoolId: schoolId ?? undefined }, signal)) ?? [],
    enabled: Boolean(schoolId),
    staleTime: 60_000,
  });
}

// ─── Notes & présences ───────────────────────────────────────────────────────
export function useGrades(filters: { schoolId?: string | null; classId?: string; trimester?: string; studentId?: string }) {
  return useQuery({
    queryKey: qk.grades(filters as Record<string, unknown>),
    queryFn: async ({ signal }) =>
      unwrap<Grade[]>(
        await apiGet(
          '/api/grades',
          {
            schoolId: filters.schoolId ?? undefined,
            classId: filters.classId || undefined,
            trimester: filters.trimester || undefined,
            studentId: filters.studentId || undefined,
            limit: 200,
          },
          signal,
        ),
      ) ?? [],
    enabled: Boolean(filters.schoolId),
    staleTime: 30_000,
  });
}

export function useAttendance(classId: string | null, date: string) {
  return useQuery({
    queryKey: qk.attendance(classId ?? '', date),
    queryFn: async ({ signal }) =>
      unwrap<{ students: AttendanceRow[]; records: { studentId: string; status: string }[] }>(
        await apiGet('/api/attendance', { classId: classId ?? undefined, date }, signal),
      ),
    enabled: Boolean(classId && date),
    staleTime: 15_000,
  });
}

export function useSaveAttendance() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (input: { classId: string; date: string; entries: { studentId: string; status: string }[] }) =>
      apiPost('/api/attendance', input),
    onSuccess: (_data, variables) => {
      void client.invalidateQueries({ queryKey: qk.attendance(variables.classId, variables.date) });
      void client.invalidateQueries({ queryKey: ['stats'] });
    },
  });
}

// ─── Discipline, communications, convocations ───────────────────────────────
export function useDiscipline(schoolId: string | null) {
  return useQuery({
    queryKey: qk.discipline(schoolId),
    queryFn: async ({ signal }) =>
      unwrap<DisciplineRecord[]>(await apiGet('/api/discipline', { schoolId: schoolId ?? undefined, limit: 200 }, signal)) ?? [],
    enabled: Boolean(schoolId),
    staleTime: 30_000,
  });
}

export function useCommunications(schoolId: string | null, limit = 20) {
  return useQuery({
    queryKey: qk.communications(schoolId),
    queryFn: async ({ signal }) =>
      unwrap<Communication[]>(await apiGet('/api/communications', { schoolId: schoolId ?? undefined, limit }, signal)) ?? [],
    enabled: Boolean(schoolId),
    staleTime: 30_000,
  });
}

export function useSendCommunication() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (input: {
      schoolId: string;
      title: string;
      content: string;
      targetType?: string;
      targetId?: string | null;
      sentToApp?: boolean;
      sentToWhatsapp?: boolean;
    }) => unwrap<Communication>(await apiPost('/api/communications', input)),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ['communications'] });
    },
  });
}

export function useConvocations(schoolId: string | null) {
  return useQuery({
    queryKey: qk.convocations(schoolId),
    queryFn: async ({ signal }) =>
      unwrap<Convocation[]>(await apiGet('/api/convocations', { schoolId: schoolId ?? undefined, limit: 50 }, signal)) ?? [],
    enabled: Boolean(schoolId),
    staleTime: 30_000,
  });
}

// ─── Personnel, notifications ────────────────────────────────────────────────
export function usePersonnel(schoolId: string | null, search?: string) {
  return useQuery({
    queryKey: [...qk.personnel(schoolId), search ?? ''] as const,
    queryFn: async ({ signal }) => {
      const payload = await apiGet<ListResponse<{ id: string; name: string; role: UserRole; email: string | null; phone: string | null; isActive: boolean }>>(
        '/api/users',
        { schoolId: schoolId ?? undefined, search: search || undefined, limit: 100 },
        signal,
      );
      return unwrap<{ id: string; name: string; role: UserRole; email: string | null; phone: string | null; isActive: boolean }[]>(payload) ?? [];
    },
    enabled: Boolean(schoolId),
    staleTime: 60_000,
  });
}

export function useNotifications() {
  return useQuery({
    queryKey: qk.notifications(),
    queryFn: async ({ signal }) => unwrap<AppNotification[]>(await apiGet('/api/notifications', { limit: 50 }, signal)) ?? [],
    staleTime: 15_000,
  });
}

export function useMarkAllNotificationsRead() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async () => apiPost('/api/notifications/read-all'),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: qk.notifications() });
    },
  });
}

// ─── Plateforme ──────────────────────────────────────────────────────────────
export function useSchools(filters: { search?: string; page?: number; limit?: number } = {}) {
  return useQuery({
    queryKey: qk.schools(filters as Record<string, unknown>),
    queryFn: async ({ signal }) => {
      const payload = await apiGet<ListResponse<School>>(
        '/api/schools',
        { search: filters.search || undefined, page: filters.page ?? 1, limit: filters.limit ?? 20 },
        signal,
      );
      return {
        schools: unwrap<School[]>(payload) ?? [],
        total: (payload as { pagination?: { total?: number } }).pagination?.total ?? 0,
      };
    },
    staleTime: 5 * 60_000,
  });
}

export function useSchoolDetail(schoolId: string | null) {
  return useQuery({
    queryKey: ['school', schoolId] as const,
    queryFn: async ({ signal }) => unwrap<School & { schoolYears?: { id: string; label: string }[] }>(await apiGet(`/api/schools/${schoolId}`, undefined, signal)),
    enabled: Boolean(schoolId),
    staleTime: 5 * 60_000,
  });
}

// ─── Enseignant ──────────────────────────────────────────────────────────────
export function useTeacherAssignments(teacherId: string | null) {
  return useQuery({
    queryKey: qk.assignments(teacherId),
    queryFn: async ({ signal }) =>
      unwrap<{ classId: string; subjectId: string; class: { name: string }; subject: { name: string } }[]>(
        await apiGet('/api/teacher-assignments', { teacherId: teacherId ?? undefined }, signal),
      ) ?? [],
    enabled: Boolean(teacherId),
    staleTime: 10 * 60_000,
  });
}

// ─── Mutations transverses ───────────────────────────────────────────────────
export function useUpdateProfile() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (input: { name?: string; phone?: string; profileImageUrl?: string }) =>
      apiPut('/api/profile', input),
    onSuccess: () => {
      void client.invalidateQueries();
    },
  });
}

export function useDeleteEntity() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async ({ path, query }: { path: string; query?: Record<string, string> }) =>
      apiDelete(path, query),
    onSuccess: () => {
      void client.invalidateQueries();
    },
  });
}

/** Rechargement manuel (pull-to-refresh) de toutes les données visibles. */
export function useRefreshAll() {
  const client = useQueryClient();
  return () => client.invalidateQueries();
}

export { apiFetch };
