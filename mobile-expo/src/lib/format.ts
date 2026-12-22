/**
 * Formatage — miroir de `src/lib/helpers.ts` (web) pour que les mêmes données
 * s'affichent à l'identique sur mobile. Aucun formatage « à la main » dans les
 * écrans : toujours passer par ces fonctions (règle 9 du DESIGN.md).
 */
import { format as formatDateFns, isValid, parseISO } from 'date-fns';
import { fr } from 'date-fns/locale';

export function formatNumber(n: number | undefined | null): string {
  return (Number(n) || 0).toLocaleString('fr-FR');
}

/** Montants : entiers en monnaie de base (CDF/USD…), comme côté serveur. */
export function formatCurrency(n: number | undefined | null, currency = 'CDF'): string {
  const value = Number(n) || 0;
  const symbol = currency === 'CDF' ? 'FC' : currency === 'USD' ? '$' : currency;
  return `${value.toLocaleString('fr-FR')} ${symbol}`;
}

/** Montant compact pour les tuiles héros (1 240 000 → 1,24 M). */
export function formatCompactCurrency(n: number | undefined | null, currency = 'CDF'): string {
  const value = Number(n) || 0;
  const symbol = currency === 'CDF' ? 'FC' : currency === 'USD' ? '$' : currency;
  if (Math.abs(value) >= 1_000_000) return `${(value / 1_000_000).toLocaleString('fr-FR', { maximumFractionDigits: 2 })} M ${symbol}`;
  if (Math.abs(value) >= 10_000) return `${(value / 1000).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} k ${symbol}`;
  return formatCurrency(value, currency);
}

export function formatDate(input: string | Date | null | undefined, pattern = 'd MMM yyyy'): string {
  if (!input) return '—';
  const date = typeof input === 'string' ? parseISO(input) : input;
  if (!isValid(date)) return '—';
  return formatDateFns(date, pattern, { locale: fr });
}

export function formatDateTime(input: string | Date | null | undefined): string {
  return formatDate(input, "d MMM yyyy 'à' HH:mm");
}

/** « il y a 3 j », « aujourd'hui » — pour les fils de notifications. */
export function formatRelative(input: string | Date | null | undefined): string {
  if (!input) return '';
  const date = typeof input === 'string' ? parseISO(input) : input;
  if (!isValid(date)) return '';
  const diffMs = Date.now() - date.getTime();
  const minutes = Math.round(diffMs / 60000);
  if (minutes < 1) return "à l'instant";
  if (minutes < 60) return `il y a ${minutes} min`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `il y a ${hours} h`;
  const days = Math.round(hours / 24);
  if (days === 1) return 'hier';
  if (days < 30) return `il y a ${days} j`;
  return formatDate(date);
}

export function getInitials(name: string | null | undefined): string {
  if (!name) return '??';
  return name
    .split(' ')
    .filter(Boolean)
    .map((w) => w[0])
    .join('')
    .substring(0, 2)
    .toUpperCase();
}

/** Statut effectif d'un paiement (miroir de `getEffectiveStatus`). */
export function getEffectiveStatus(amount: number, paidAmount: number, storedStatus: string): string {
  if (paidAmount >= amount && amount > 0) return 'PAID';
  if (paidAmount > 0 && paidAmount < amount) return 'PARTIAL';
  if (storedStatus === 'OVERDUE') return 'OVERDUE';
  return 'PENDING';
}

export function getStatusLabel(status: string): string {
  const map: Record<string, string> = {
    PAID: 'Payé',
    PARTIAL: 'Partiel',
    PENDING: 'En attente',
    OVERDUE: 'En retard',
    ACTIVE: 'Actif',
    EXPIRED: 'Expiré',
    SUSPENDED: 'Suspendu',
    APPROVED: 'Approuvé',
    REJECTED: 'Refusé',
    PRESENT: 'Présent',
    ABSENT: 'Absent',
    LATE: 'Retard',
    CONFIRMED: 'Confirmé',
  };
  return map[status] ?? status;
}

export function getRoleLabel(role: string | null | undefined): string {
  const map: Record<string, string> = {
    SUPER_ADMIN_GLOBAL: 'Administration plateforme',
    SCHOOL_ADMIN: 'Direction générale',
    DIRECTION: 'Direction',
    DIRECTION_MATERNELLE: 'Direction maternelle',
    DIRECTION_PRIMAIRE: 'Direction primaire',
    DIRECTION_SECONDAIRE: 'Direction secondaire',
    SECRETARY: 'Secrétariat',
    CASHIER: 'Caisse',
    DISCIPLINE: 'Discipline',
    DISCIPLINE_MATERNELLE: 'Discipline maternelle',
    DISCIPLINE_PRIMAIRE: 'Discipline primaire',
    DISCIPLINE_SECONDAIRE: 'Discipline secondaire',
    TEACHER: 'Enseignant',
    HEAD_TEACHER: 'Titulaire',
    PARENT: 'Parent',
    MEDICAL: 'Service médical',
    CORPORATE_ADMIN: 'Administration groupe',
    SUPPORT_AGENT: 'Support EduGest',
    EPS: 'Éducation physique',
  };
  return map[role ?? ''] ?? 'Utilisateur';
}

/** Tranches de scolarité — vocabulaire métier, jamais « trimestre 1 ». */
export const TRIMESTERS = [
  { value: 'T1', label: 'Tranche 1' },
  { value: 'T2', label: 'Tranche 2' },
  { value: 'T3', label: 'Tranche 3' },
] as const;
