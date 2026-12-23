/**
 * ACTIONS AGENTIQUES — Agent IA Kelasi 360 (serveur uniquement).
 *
 * Le modèle ne touche JAMAIS la base : il émet un marqueur
 *   [[AGENT_ACTION:{"kind":"…","params":{…}}]]
 * que la route /api/support/agent extrait puis traite ici.
 *
 * • Lectures (exécutées directement, cloisonnées à l'école + permission) :
 *     - daily_summary      (school:read)
 *     - search_students    (students:read)
 *     - unpaid_families    (payments:read)
 * • Actions sensibles (JAMAIS exécutées sans confirmation explicite de
 *   l'utilisateur ; mode Agent requis ; permissions + forfait revalidés au
 *   moment de l'exécution) :
 *     - create_student     (students:create)
 *     - record_payment     (payments:create)
 *     - send_fee_reminders (payments:read)
 *
 * Chaque exécution (ou refus) est journalisée (AuditLog → Hermes).
 */
import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import { db } from './db';
import { verifySchoolAccess, userHasPermission, sanitizeError, type AuthUser } from './auth';
import { computeSchoolDebts, aggregateByStudent } from './debts';
import { checkSubscription, checkCanCreateStudent } from './subscription-server';
import { getTierLimits } from './subscription';
import { notifyEvent } from './notification-service';
import { sendWhatsAppMessage, notifyPaymentCreated } from './whatsapp-agent';
import { sendSmsViaProvider } from './sms';
import { logAudit } from './audit';

export type AgentReadKind = 'daily_summary' | 'search_students' | 'unpaid_families';
export type AgentWriteKind = 'create_student' | 'record_payment' | 'send_fee_reminders';
export type AgentActionKind = AgentReadKind | AgentWriteKind;

export interface AgentActionContext {
  user: AuthUser;
  canAgentMode: boolean;
}

export interface AgentActionProposal {
  kind: AgentWriteKind;
  params: Record<string, unknown>;
  label: string;
  summary: string;
  details: string[];
  confirmLabel: string;
}

export interface AgentActionResult {
  ok: boolean;
  label: string;
  summary: string;
  details: string[];
}

export interface AgentReadResult {
  ok: boolean;
  kind: string;
  text: string;
  error?: string;
}

export interface AgentActionSpec {
  kind: AgentActionKind;
  sensitive: boolean;
  permission: string;
  usage: string;
}

export const AGENT_ACTIONS: AgentActionSpec[] = [
  {
    kind: 'daily_summary',
    sensitive: false,
    permission: 'school:read',
    usage: 'daily_summary — params {} : résumé du jour (effectifs, classes, personnel, encaissements du jour et du mois, impayés, top débiteurs).',
  },
  {
    kind: 'search_students',
    sensitive: false,
    permission: 'students:read',
    usage: 'search_students — params {"query":"nom ou matricule (optionnel)","className":"(optionnel)","limit":10} : recherche des élèves de l’école (insensible à la casse).',
  },
  {
    kind: 'unpaid_families',
    sensitive: false,
    permission: 'payments:read',
    usage: 'unpaid_families — params {"limit":10} : familles avec impayés (total dû, classe, téléphone parent).',
  },
  {
    kind: 'create_student',
    sensitive: true,
    permission: 'students:create',
    usage: 'create_student — params {"firstName":"…","lastName":"…","className":"…","gender":"(optionnel)","dateOfBirth":"AAAA-MM-JJ (optionnel)","parentName":"(optionnel)","parentPhone":"(optionnel)"} : proposer l’inscription d’un élève.',
  },
  {
    kind: 'record_payment',
    sensitive: true,
    permission: 'payments:create',
    usage: 'record_payment — params {"student":"nom complet ou matricule","trimester":"T1|T2|T3","paidAmount":"(optionnel, par défaut la totalité des frais)","paymentMethod":"(optionnel)","referenceNumber":"(optionnel)"} : proposer l’encaissement d’un paiement.',
  },
  {
    kind: 'send_fee_reminders',
    sensitive: true,
    permission: 'payments:read',
    usage: 'send_fee_reminders — params {"channel":"whatsapp|sms","limit":10,"message":"(optionnel, variables {eleve} {montant} {devise})"} : proposer la relance WhatsApp/SMS des familles en retard (20 max).',
  },
];

const READ_KINDS: AgentReadKind[] = ['daily_summary', 'search_students', 'unpaid_families'];
const WRITE_KINDS: AgentWriteKind[] = ['create_student', 'record_payment', 'send_fee_reminders'];
const WRITE_LABELS: Record<AgentWriteKind, string> = {
  create_student: 'Inscription d’un élève',
  record_payment: 'Encaissement d’un paiement',
  send_fee_reminders: 'Relance des familles en retard',
};
const MAX_REMINDERS = 20;

// ─── Utilitaires ────────────────────────────────────────────────────────────

function asString(v: unknown, max = 200): string {
  return typeof v === 'string' ? v.trim().slice(0, max) : '';
}

function asNumber(v: unknown): number | null {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (typeof v === 'string' && v.trim() !== '') {
    const n = Number(v.trim().replace(/\s/g, '').replace(',', '.'));
    if (Number.isFinite(n)) return n;
  }
  return null;
}

function clampInt(v: unknown, fallback: number, min: number, max: number): number {
  const n = asNumber(v);
  if (n == null) return fallback;
  return Math.max(min, Math.min(max, Math.floor(n)));
}

function norm(s: string): string {
  return (s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
}

function fmtMoney(n: number): string {
  return Math.round(n).toLocaleString('fr-FR');
}

function startOfToday(): Date {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
}

function startOfMonth(): Date {
  const d = new Date();
  d.setDate(1);
  d.setHours(0, 0, 0, 0);
  return d;
}

function formatDateFr(d: Date | null | undefined): string {
  if (!d) return '';
  try {
    return new Date(d).toLocaleDateString('fr-FR', { day: '2-digit', month: 'long', year: 'numeric' });
  } catch {
    return '';
  }
}

function requireSchool(ctx: AgentActionContext): { schoolId: string } | { error: string } {
  const schoolId = ctx.user.schoolId;
  if (!schoolId) {
    return { error: 'Ce compte n’est rattaché à aucune école : ces actions ne portent que sur les données d’une école.' };
  }
  if (!verifySchoolAccess(ctx.user, schoolId)) {
    return { error: 'Accès non autorisé à cette école.' };
  }
  return { schoolId };
}

async function beginWrite(ctx: AgentActionContext, permission: string): Promise<{ schoolId: string } | { error: string }> {
  if (!ctx.canAgentMode) {
    return { error: 'Les actions sensibles nécessitent le mode Agent (forfaits ENTERPRISE ou CORPORATE).' };
  }
  const sc = requireSchool(ctx);
  if ('error' in sc) return sc;
  if (!(await userHasPermission(ctx.user, permission))) {
    return { error: 'Permission insuffisante pour cette action.' };
  }
  return { schoolId: sc.schoolId };
}

async function getCurrency(schoolId: string): Promise<string> {
  try {
    const cfg = await db.schoolCurrencyConfig.findUnique({ where: { schoolId }, select: { baseCurrency: true } });
    return cfg?.baseCurrency || 'USD';
  } catch {
    return 'USD';
  }
}

function generateRandomPassword(length = 12): string {
  return crypto.randomBytes(length).toString('base64').slice(0, length);
}

// ─── Catalogue pour le prompt & disponibilité ───────────────────────────────

export async function listAvailableActions(ctx: AgentActionContext): Promise<AgentActionSpec[]> {
  if (!ctx.user.schoolId) return [];
  const available: AgentActionSpec[] = [];
  for (const action of AGENT_ACTIONS) {
    if (action.sensitive && !ctx.canAgentMode) continue;
    if (await userHasPermission(ctx.user, action.permission)) available.push(action);
  }
  return available;
}

export function buildActionsPromptSection(actions: AgentActionSpec[]): string {
  if (actions.length === 0) {
    return [
      'ACTIONS RÉELLES : aucune action de données n’est disponible pour ce compte (pas d’école rattachée ou permissions insuffisantes).',
      'N’émets jamais de marqueur [[AGENT_ACTION:…]].',
    ].join('\n');
  }
  const reads = actions.filter(a => !a.sensitive);
  const writes = actions.filter(a => a.sensitive);
  const lines: string[] = [
    'ACTIONS RÉELLES DISPONIBLES (le serveur les exécute pour toi — tu n’as aucun accès direct aux données) :',
    'Pour déclencher une action, ajoute UNE SEULE FOIS, tout à la fin de ta réponse, le marqueur exact :',
    '[[AGENT_ACTION:{"kind":"<action>","params":{…}}]]',
    'Règles absolues :',
    '- N’utilise QUE les actions listées ci-dessous, avec des paramètres JSON valides (jamais de commentaire dans le JSON).',
    '- Un seul marqueur par réponse. N’invente jamais de données : sans résultat d’action, tu ne connais pas les chiffres.',
    '- Ne prétends JAMAIS qu’une action sensible est faite : elle est seulement PROPOSÉE puis exécutée après confirmation de l’utilisateur.',
    '- Si l’utilisateur demande « combien », « liste », « cherche », « résume » → utilise d’abord une action de lecture ; le serveur te renverra le résultat réel pour rédiger la réponse.',
    '- Pour une action sensible, tu peux émettre directement le marqueur : l’utilisateur verra un récapitulatif à confirmer ou annuler.',
  ];
  if (reads.length > 0) {
    lines.push('Lectures (exécutées immédiatement, sans confirmation) :');
    for (const a of reads) lines.push(`- ${a.usage}`);
  }
  if (writes.length > 0) {
    lines.push('Actions sensibles (JAMAIS exécutées automatiquement — proposées à la confirmation de l’utilisateur) :');
    for (const a of writes) lines.push(`- ${a.usage}`);
  }
  return lines.join('\n');
}

// ─── Extraction du marqueur ─────────────────────────────────────────────────

export interface ExtractedAction {
  kind: string;
  params: Record<string, unknown>;
}

export function extractAgentAction(raw: string): {
  cleanText: string;
  action: ExtractedAction | null;
  error?: string;
} {
  const text = typeof raw === 'string' ? raw : '';
  const marker = '[[AGENT_ACTION:';
  const start = text.indexOf(marker);
  if (start === -1) return { cleanText: text.trim(), action: null };

  // Supprime tous les marqueurs du texte affiché (le modèle n’en émet qu’un).
  const stripAll = (s: string) => s.replace(/\[\[AGENT_ACTION:[\s\S]*?\]\]/g, '').replace(/\[\[AGENT_ACTION:[\s\S]*$/g, '').trim();

  const braceStart = text.indexOf('{', start + marker.length);
  let braceEnd = -1;
  let markerEnd = -1;
  if (braceStart !== -1) {
    let depth = 0;
    let inStr = false;
    let esc = false;
    for (let j = braceStart; j < text.length; j++) {
      const ch = text[j];
      if (inStr) {
        if (esc) esc = false;
        else if (ch === '\\') esc = true;
        else if (ch === '"') inStr = false;
      } else if (ch === '"') {
        inStr = true;
      } else if (ch === '{') {
        depth++;
      } else if (ch === '}') {
        depth--;
        if (depth === 0) { braceEnd = j + 1; break; }
      }
    }
  }
  if (braceEnd === -1) {
    // Marqueur incomplet : on retire le fragment pour ne rien laisser fuiter.
    const cleaned = (text.slice(0, start) + text.slice(start).replace(/\[\[AGENT_ACTION:[\s\S]*$/, '')).trim();
    return { cleanText: cleaned, action: null, error: 'Marqueur d’action incomplet.' };
  }
  const close = text.indexOf(']]', braceEnd);
  markerEnd = close === -1 ? braceEnd : close + 2;
  const cleanText = (text.slice(0, start) + text.slice(markerEnd)).replace(/\[\[AGENT_ACTION:[\s\S]*?\]\]/g, '').trim() || stripAll(text);

  let parsed: unknown;
  try {
    parsed = JSON.parse(text.slice(braceStart, braceEnd));
  } catch {
    return { cleanText, action: null, error: 'Action illisible (JSON invalide).' };
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { cleanText, action: null, error: 'Action illisible (format inattendu).' };
  }
  const obj = parsed as Record<string, unknown>;
  const kind = asString(obj.kind, 60);
  if (!kind) return { cleanText, action: null, error: 'Action sans type (kind manquant).' };
  const rawParams = obj.params;
  const params: Record<string, unknown> = rawParams && typeof rawParams === 'object' && !Array.isArray(rawParams)
    ? (rawParams as Record<string, unknown>)
    : {};
  return { cleanText, action: { kind, params } };
}

// ─── Lectures (exécutées directement) ──────────────────────────────────────

export async function runReadAction(
  ctx: AgentActionContext,
  kindRaw: string,
  paramsRaw: Record<string, unknown> | null | undefined
): Promise<AgentReadResult> {
  const kind = typeof kindRaw === 'string' ? kindRaw : '';
  const spec = AGENT_ACTIONS.find(a => a.kind === kind && !a.sensitive);
  if (!spec || !READ_KINDS.includes(kind as AgentReadKind)) {
    return { ok: false, kind, text: '', error: `Action de lecture inconnue : ${kind || '(vide)'}.` };
  }
  const sc = requireSchool(ctx);
  if ('error' in sc) return { ok: false, kind, text: '', error: sc.error };
  if (!(await userHasPermission(ctx.user, spec.permission))) {
    return { ok: false, kind, text: '', error: 'Permission insuffisante pour consulter ces données.' };
  }
  const params = paramsRaw && typeof paramsRaw === 'object' ? paramsRaw : {};
  try {
    if (kind === 'daily_summary') return await runDailySummary(sc.schoolId);
    if (kind === 'search_students') return await runSearchStudents(sc.schoolId, params);
    return await runUnpaidFamilies(sc.schoolId, params);
  } catch (e) {
    console.error('[AgentActions] read error:', e);
    return { ok: false, kind, text: '', error: sanitizeError(e) };
  }
}

async function runDailySummary(schoolId: string): Promise<AgentReadResult> {
  const dayStart = startOfToday();
  const monthStart = startOfMonth();
  const [school, currency, students, archived, classes, staff, year, todayAgg, monthAgg, debts] = await Promise.all([
    db.school.findUnique({ where: { id: schoolId }, select: { name: true, shortName: true } }),
    getCurrency(schoolId),
    db.student.count({ where: { schoolId, isArchived: false } }),
    db.student.count({ where: { schoolId, isArchived: true } }),
    db.class.count({ where: { schoolId } }),
    db.user.count({ where: { schoolId, role: { not: 'PARENT' } } }),
    db.schoolYear.findFirst({
      where: { schoolId, isActive: true },
      orderBy: { createdAt: 'desc' },
      select: { label: true, endDate: true },
    }),
    db.paymentRecord.aggregate({
      where: { schoolId, status: { in: ['PAID', 'PARTIAL'] }, paidAt: { gte: dayStart } },
      _sum: { paidAmount: true },
      _count: { _all: true },
    }),
    db.paymentRecord.aggregate({
      where: { schoolId, status: { in: ['PAID', 'PARTIAL'] }, paidAt: { gte: monthStart } },
      _sum: { paidAmount: true },
      _count: { _all: true },
    }),
    computeSchoolDebts(schoolId),
  ]);

  const families = aggregateByStudent(debts);
  const totalRemaining = Math.round(families.reduce((a, f) => a + f.total, 0));
  const top = families.slice(0, 5);
  const todaySum = Math.round(todayAgg._sum.paidAmount || 0);
  const monthSum = Math.round(monthAgg._sum.paidAmount || 0);
  const nowLabel = new Date().toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

  const lines: string[] = [
    `RÉSUMÉ DU JOUR — ${school?.name || 'École'} (${nowLabel})`,
    `Année scolaire active : ${year ? `${year.label}${year.endDate ? ` (fin ${formatDateFr(year.endDate)})` : ''}` : 'aucune année active définie'}`,
    `Effectifs : ${students} élève(s) actif(s), ${archived} archivé(s) ; ${classes} classe(s) ; ${staff} membre(s) du personnel.`,
    `Encaissements aujourd’hui : ${todayAgg._count._all} paiement(s), ${fmtMoney(todaySum)} ${currency}.`,
    `Encaissements ce mois : ${monthAgg._count._all} paiement(s), ${fmtMoney(monthSum)} ${currency}.`,
    `Impayés : ${fmtMoney(totalRemaining)} ${currency} sur ${families.length} famille(s) (${families.filter(f => f.parentPhone).length} avec téléphone parent).`,
  ];
  if (top.length > 0) {
    lines.push('Principaux impayés :');
    for (const f of top) {
      lines.push(`- ${f.name} (${f.className || 'classe ?'}) — ${fmtMoney(f.total)} ${currency} — ${f.trimesters.join(', ')}${f.parentPhone ? ` — tél. ${f.parentPhone}` : ' — sans téléphone parent'}`);
    }
  }
  return { ok: true, kind: 'daily_summary', text: lines.join('\n') };
}

async function runSearchStudents(schoolId: string, params: Record<string, unknown>): Promise<AgentReadResult> {
  const query = asString(params.query, 120);
  const className = asString(params.className, 100);
  const limit = clampInt(params.limit, 10, 1, 25);

  const where: Record<string, unknown> = { schoolId, isArchived: false };
  if (className) {
    const cls = await db.class.findMany({ where: { schoolId }, select: { id: true, name: true } });
    const matchingIds = cls.filter(c => norm(c.name) === norm(className) || norm(c.name).includes(norm(className))).map(c => c.id);
    if (matchingIds.length === 0) {
      return { ok: false, kind: 'search_students', text: '', error: `Aucune classe ne correspond à « ${className} » dans cette école.` };
    }
    where.classId = { in: matchingIds };
  }
  const tokens = query ? query.split(/\s+/).filter(Boolean) : [];
  if (tokens.length > 0) {
    where.AND = tokens.map(t => ({
      OR: [
        { firstName: { contains: t, mode: 'insensitive' } },
        { lastName: { contains: t, mode: 'insensitive' } },
        { matricule: { contains: t, mode: 'insensitive' } },
      ],
    }));
  }

  const rows = await db.student.findMany({
    where,
    orderBy: [{ lastName: 'asc' }, { firstName: 'asc' }],
    take: limit + 1,
    select: {
      id: true, firstName: true, lastName: true, matricule: true,
      class: { select: { name: true, section: true } },
      parent: { select: { name: true, phone: true } },
    },
  });
  const shown = rows.slice(0, limit);
  if (shown.length === 0) {
    return {
      ok: true,
      kind: 'search_students',
      text: `Aucun élève trouvé pour ${query ? `« ${query} »` : 'cette recherche'}${className ? ` en classe ${className}` : ''}.`,
    };
  }
  const lines = [`${shown.length}${rows.length > limit ? '+' : ''} élève(s) trouvé(s)${query ? ` pour « ${query} »` : ''}${className ? ` (classe ${className})` : ''} :`];
  for (const s of shown) {
    const parent = s.parent ? ` — parent : ${s.parent.name}${s.parent.phone ? ` (${s.parent.phone})` : ''}` : ' — aucun parent lié';
    lines.push(`- ${s.firstName} ${s.lastName} — matricule ${s.matricule} — classe ${s.class?.name || '?'}${s.class?.section ? ` (${s.class.section})` : ''}${parent}`);
  }
  if (rows.length > limit) lines.push(`(liste limitée à ${limit} résultats — précisez la recherche ou la classe)`);
  return { ok: true, kind: 'search_students', text: lines.join('\n') };
}

async function runUnpaidFamilies(schoolId: string, params: Record<string, unknown>): Promise<AgentReadResult> {
  const limit = clampInt(params.limit, 10, 1, 25);
  const [currency, debts] = await Promise.all([getCurrency(schoolId), computeSchoolDebts(schoolId)]);
  const families = aggregateByStudent(debts);
  if (families.length === 0) {
    return { ok: true, kind: 'unpaid_families', text: 'Aucune famille n’a d’impayé enregistré pour l’année scolaire active.' };
  }
  const total = Math.round(families.reduce((a, f) => a + f.total, 0));
  const shown = families.slice(0, limit);
  const lines = [
    `Impayés : ${fmtMoney(total)} ${currency} sur ${families.length} famille(s) — ${families.filter(f => f.parentPhone).length} avec téléphone parent, ${families.filter(f => !f.parentPhone).length} sans téléphone.`,
    `Top ${shown.length} famille(s) :`,
  ];
  for (const f of shown) {
    lines.push(`- ${f.name} — matricule ${f.matricule} — ${f.className || 'classe ?'} — ${fmtMoney(f.total)} ${currency} (${f.trimesters.join(', ')}) — parent : ${f.parentName || 'non renseigné'}${f.parentPhone ? `, tél. ${f.parentPhone}` : ', sans téléphone'}`);
  }
  if (families.length > shown.length) lines.push(`(${families.length - shown.length} autre(s) famille(s) non listée(s))`);
  return { ok: true, kind: 'unpaid_families', text: lines.join('\n') };
}

// ─── Actions sensibles : normalisation / préparation ───────────────────────

interface NormalizedWrite {
  params: Record<string, unknown>;
  label: string;
  summary: string;
  details: string[];
  confirmLabel: string;
  resolved?: Record<string, unknown>;
}

type NormalizeResult = ({ ok: true } & NormalizedWrite) | { ok: false; error: string };

async function normalizeCreateStudent(ctx: AgentActionContext, raw: Record<string, unknown>): Promise<NormalizeResult> {
  const access = await beginWrite(ctx, 'students:create');
  if ('error' in access) return { ok: false, error: access.error };
  const schoolId = access.schoolId;

  const firstName = asString(raw.firstName, 80);
  const lastName = asString(raw.lastName, 80);
  if (!firstName || !lastName) return { ok: false, error: 'Le prénom et le nom de l’élève sont obligatoires.' };
  const className = asString(raw.className, 100);
  if (!className) return { ok: false, error: 'La classe est obligatoire pour inscrire un élève.' };
  const genderRaw = asString(raw.gender, 20);
  const genderMap: Record<string, string> = {
    m: 'M', masculin: 'M', male: 'M', h: 'M', homme: 'M', garcon: 'M',
    f: 'F', feminin: 'F', female: 'F', fille: 'F',
  };
  const gender = genderRaw ? (genderMap[norm(genderRaw)] || genderRaw) : null;
  let dateOfBirth: string | null = null;
  const dobRaw = asString(raw.dateOfBirth, 30);
  if (dobRaw) {
    if (!/^\d{4}-\d{2}-\d{2}/.test(dobRaw) || Number.isNaN(new Date(dobRaw).getTime())) {
      return { ok: false, error: 'Date de naissance invalide (format attendu : AAAA-MM-JJ).' };
    }
    dateOfBirth = dobRaw.slice(0, 10);
  }

  let parentName: string | null = null;
  let parentPhone: string | null = null;
  const pn = asString(raw.parentName, 120);
  const ppRaw = asString(raw.parentPhone, 30);
  if (pn || ppRaw) {
    if (!pn || !ppRaw) {
      return { ok: false, error: 'Pour lier un parent, indiquez à la fois le nom complet ET le numéro de téléphone du parent.' };
    }
    const cleaned = ppRaw.replace(/[\s.-]/g, '');
    if (!/^\+?\d{8,15}$/.test(cleaned)) {
      return { ok: false, error: `Numéro de téléphone parent invalide : « ${ppRaw} » (8 à 15 chiffres, ex. 0812345678 ou +243812345678).` };
    }
    parentName = pn;
    parentPhone = cleaned;
  }

  const sub = await checkSubscription(schoolId);
  if (!sub.active) {
    return { ok: false, error: sub.error || 'Abonnement inactif ou expiré : nouvelle inscription impossible pour le moment.' };
  }
  const limitCheck = await checkCanCreateStudent(schoolId);
  if (!limitCheck.ok) return { ok: false, error: limitCheck.error };

  const year = await db.schoolYear.findFirst({
    where: { schoolId, isActive: true },
    orderBy: { createdAt: 'desc' },
    select: { id: true, label: true },
  });
  if (!year) return { ok: false, error: 'Aucune année scolaire active n’est définie pour cette école : activez une année scolaire avant d’inscrire un élève.' };

  const classes = await db.class.findMany({
    where: { schoolId, schoolYearId: year.id },
    select: { id: true, name: true, section: true },
    orderBy: { name: 'asc' },
  });
  const cls = classes.find(c => norm(c.name) === norm(className));
  if (!cls) {
    const list = classes.slice(0, 15).map(c => c.name).join(', ') || '(aucune classe)';
    return { ok: false, error: `Classe « ${className} » introuvable pour l’année ${year.label}. Classes disponibles : ${list}.` };
  }

  let parentLine = 'Aucun parent lié';
  if (parentName && parentPhone) {
    const existing = await db.user.findUnique({
      where: { phone: parentPhone },
      select: { id: true, role: true, name: true },
    });
    if (existing) {
      if (existing.role !== 'PARENT') {
        return { ok: false, error: `Le numéro ${parentPhone} appartient déjà à un compte du personnel (${existing.name}). Utilisez un numéro dédié au parent.` };
      }
      parentLine = `Parent existant lié : ${existing.name} (${parentPhone})`;
    } else {
      if (!getTierLimits(sub.tier).canManageParentAccounts) {
        return { ok: false, error: `Le forfait ${sub.tier} ne permet pas de créer des comptes parents.` };
      }
      parentLine = `Nouveau compte parent à créer : ${parentName} (${parentPhone}) — mot de passe aléatoire à réinitialiser.`;
    }
  }

  const details: string[] = [
    `Élève : ${firstName} ${lastName}${gender ? ` — ${gender === 'M' ? 'masculin' : gender === 'F' ? 'féminin' : gender}` : ''}${dateOfBirth ? ` — né(e) le ${formatDateFr(new Date(dateOfBirth))}` : ''}`,
    `Classe : ${cls.name}${cls.section ? ` (${cls.section})` : ''} — année ${year.label}`,
    parentLine,
    'Matricule : généré automatiquement (SIGLE-ANNÉE-N°).',
  ];
  return {
    ok: true,
    params: { firstName, lastName, className: cls.name, gender, dateOfBirth, parentName, parentPhone },
    label: `Inscrire ${firstName} ${lastName}`,
    summary: `Inscription de ${firstName} ${lastName} en ${cls.name}`,
    details,
    confirmLabel: 'Confirmer l’inscription',
    resolved: { classId: cls.id, className: cls.name, schoolYearId: year.id, yearLabel: year.label },
  };
}

interface PaymentStudent {
  id: string;
  firstName: string;
  lastName: string;
  matricule: string;
  classId: string;
  class: { name: string; section: string | null } | null;
  parent: { name: string; phone: string | null } | null;
}

async function resolvePaymentStudent(schoolId: string, rawId: unknown, rawRef: string): Promise<{ student: PaymentStudent } | { error: string; suggestions?: string[] }> {
  const select = {
    id: true, firstName: true, lastName: true, matricule: true, classId: true,
    class: { select: { name: true, section: true } },
    parent: { select: { name: true, phone: true } },
  } as const;
  const id = asString(rawId, 60);
  if (id) {
    const s = await db.student.findFirst({ where: { id, schoolId, isArchived: false }, select });
    if (!s) return { error: 'Élève introuvable dans cette école.' };
    return { student: s as PaymentStudent };
  }
  if (!rawRef) return { error: 'Indiquez l’élève (nom complet ou matricule) pour encaisser un paiement.' };
  const refNorm = norm(rawRef);
  const all = await db.student.findMany({ where: { schoolId, isArchived: false }, select });
  // 1) matricule exact (insensible à la casse)
  const byMatricule = all.filter(s => norm(s.matricule) === refNorm);
  if (byMatricule.length === 1) return { student: byMatricule[0] as PaymentStudent };
  // 2) nom complet exact (dans les deux ordres)
  const exact = all.filter(s => {
    const a = norm(`${s.firstName} ${s.lastName}`);
    const b = norm(`${s.lastName} ${s.firstName}`);
    return a === refNorm || b === refNorm;
  });
  let matches = exact;
  if (matches.length === 0) {
    const tokens = refNorm.split(' ').filter(Boolean);
    matches = all.filter(s => {
      const hay = norm(`${s.firstName} ${s.lastName} ${s.matricule}`);
      return tokens.every(t => hay.includes(t));
    });
  }
  if (matches.length === 0) return { error: `Aucun élève ne correspond à « ${rawRef} » dans cette école.` };
  if (matches.length > 1) {
    const suggestions = matches.slice(0, 6).map(s => `${s.firstName} ${s.lastName} (${s.matricule}, ${s.class?.name || '?'})`);
    return { error: `Plusieurs élèves correspondent à « ${rawRef} » : ${suggestions.join(' ; ')}. Précisez le nom complet ou le matricule.`, suggestions };
  }
  return { student: matches[0] as PaymentStudent };
}

function normalizeTrimester(v: unknown): string | null {
  const t = asString(v, 10).toUpperCase().replace(/^TRIMESTRE\s*/, '');
  if (['T1', '1', 'T I', 'I'].includes(t)) return 'T1';
  if (['T2', '2', 'T II', 'II'].includes(t)) return 'T2';
  if (['T3', '3', 'T III', 'III'].includes(t)) return 'T3';
  return null;
}

async function normalizeRecordPayment(ctx: AgentActionContext, raw: Record<string, unknown>): Promise<NormalizeResult> {
  const access = await beginWrite(ctx, 'payments:create');
  if ('error' in access) return { ok: false, error: access.error };
  const schoolId = access.schoolId;

  const trimester = normalizeTrimester(raw.trimester);
  if (!trimester) return { ok: false, error: 'Trimestre invalide : indiquez T1, T2 ou T3.' };

  const rawRef = asString(raw.student, 120) || asString(raw.studentName, 120);
  const found = await resolvePaymentStudent(schoolId, raw.studentId, rawRef);
  if ('error' in found) return { ok: false, error: found.error };
  const student = found.student;

  const [currency, feeAgg, feeCount] = await Promise.all([
    getCurrency(schoolId),
    db.schoolFee.aggregate({
      where: { schoolId, classId: student.classId, trimester, isActive: true },
      _sum: { amount: true },
    }),
    db.schoolFee.count({ where: { schoolId, classId: student.classId, trimester, isActive: true } }),
  ]);
  if (feeCount === 0 || !feeAgg._sum.amount || feeAgg._sum.amount <= 0) {
    return {
      ok: false,
      error: `Aucun frais scolaire actif n’est configuré pour la classe ${student.class?.name || '?'} au trimestre ${trimester}. L’admin doit d’abord créer les frais (Paramètres → Frais scolaires).`,
    };
  }
  const feeTotal = Math.round(feeAgg._sum.amount);
  const amountRaw = asNumber(raw.amount);
  const totalAmount = amountRaw != null && amountRaw > 0 ? Math.round(amountRaw) : feeTotal;
  const paidRaw = raw.paidAmount === undefined || raw.paidAmount === null || raw.paidAmount === '' ? null : asNumber(raw.paidAmount);
  const paidAmount = paidRaw == null ? totalAmount : Math.round(paidRaw);
  if (!Number.isFinite(totalAmount) || totalAmount <= 0) return { ok: false, error: 'Montant total invalide.' };
  if (!Number.isFinite(paidAmount) || paidAmount <= 0) {
    return { ok: false, error: 'Le montant encaissé doit être un nombre strictement positif.' };
  }
  if (paidAmount > totalAmount) {
    return { ok: false, error: `Le montant encaissé (${fmtMoney(paidAmount)} ${currency}) dépasse le total dû (${fmtMoney(totalAmount)} ${currency}).` };
  }
  const paymentMethod = asString(raw.paymentMethod, 30) || null;
  const referenceNumber = asString(raw.referenceNumber, 60) || null;
  const remaining = totalAmount - paidAmount;
  const status = paidAmount >= totalAmount ? 'PAID' : paidAmount > 0 ? 'PARTIAL' : 'PENDING';
  const studentName = `${student.firstName} ${student.lastName}`;

  const details: string[] = [
    `Élève : ${studentName} — matricule ${student.matricule} — ${student.class?.name || '?'}`,
    `Trimestre : ${trimester} — frais configurés : ${fmtMoney(feeTotal)} ${currency}`,
    `Total dû : ${fmtMoney(totalAmount)} ${currency} — encaissé : ${fmtMoney(paidAmount)} ${currency} — reste : ${fmtMoney(remaining)} ${currency}`,
    `Statut résultant : ${status === 'PAID' ? 'payé' : status === 'PARTIAL' ? 'paiement partiel' : 'en attente'}${paymentMethod ? ` — mode : ${paymentMethod}` : ''}${referenceNumber ? ` — réf. ${referenceNumber}` : ''}`,
    'Un reçu sera généré automatiquement et les notifications de paiement seront envoyées.',
  ];
  return {
    ok: true,
    params: {
      studentId: student.id,
      trimester,
      amount: totalAmount,
      paidAmount,
      paymentMethod,
      referenceNumber,
    },
    label: `Encaisser ${fmtMoney(paidAmount)} ${currency} pour ${studentName}`,
    summary: `Paiement ${trimester} de ${fmtMoney(paidAmount)} ${currency} pour ${studentName} (${student.class?.name || '?'})`,
    details,
    confirmLabel: 'Confirmer l’encaissement',
    resolved: {
      studentId: student.id,
      studentName,
      matricule: student.matricule,
      classId: student.classId,
      className: student.class?.name || '',
      classSection: student.class?.section ?? null,
      trimester,
      totalAmount,
      paidAmount,
      remaining,
      status,
      currency,
      paymentMethod,
      referenceNumber,
    },
  };
}

async function normalizeSendFeeReminders(ctx: AgentActionContext, raw: Record<string, unknown>): Promise<NormalizeResult> {
  const access = await beginWrite(ctx, 'payments:read');
  if ('error' in access) return { ok: false, error: access.error };
  const schoolId = access.schoolId;

  const channel = raw.channel === 'sms' ? 'sms' : 'whatsapp';
  const channelLabel = channel === 'sms' ? 'SMS' : 'WhatsApp';
  const message = asString(raw.message, 400);
  const [currency, debts] = await Promise.all([getCurrency(schoolId), computeSchoolDebts(schoolId)]);
  const families = aggregateByStudent(debts);
  if (families.length === 0) return { ok: false, error: 'Aucune famille n’a d’impayé : rien à relancer.' };

  let selected: typeof families;
  if (Array.isArray(raw.studentIds) && raw.studentIds.length > 0) {
    const ids = [...new Set(raw.studentIds.map(v => asString(v, 60)).filter(Boolean))];
    if (ids.length > MAX_REMINDERS) return { ok: false, error: `${MAX_REMINDERS} destinataires maximum par relance.` };
    selected = families.filter(f => ids.includes(f.studentId));
    if (selected.length === 0) return { ok: false, error: 'Aucune famille débitrice ne correspond aux élèves indiqués.' };
    const noPhone = selected.filter(f => !f.parentPhone);
    if (noPhone.length === selected.length) {
      return { ok: false, error: `Aucune des familles sélectionnées n’a de téléphone parent enregistré (${noPhone.length} famille(s)).` };
    }
  } else {
    const limit = clampInt(raw.limit, 10, 1, MAX_REMINDERS);
    const withPhone = families.filter(f => f.parentPhone);
    if (withPhone.length === 0) return { ok: false, error: 'Aucune famille débitrice n’a de téléphone parent enregistré : relance impossible.' };
    selected = withPhone.slice(0, limit);
  }

  const total = Math.round(selected.reduce((a, f) => a + f.total, 0));
  const withPhone = selected.filter(f => f.parentPhone);
  const details: string[] = [
    `Canal : ${channelLabel} — ${withPhone.length} destinataire(s) avec téléphone${selected.length > withPhone.length ? ` (${selected.length - withPhone.length} sans téléphone ignorée(s))` : ''}`,
    `Montant total dû par ces familles : ${fmtMoney(total)} ${currency}`,
    message ? `Message personnalisé : « ${message.slice(0, 200)} »` : 'Message type : rappel du reste à payer avec élève, montant et devise.',
  ];
  for (const f of withPhone.slice(0, 6)) {
    details.push(`- ${f.name} (${f.className || '?'}) — ${fmtMoney(f.total)} ${currency} — ${f.parentPhone}`);
  }
  if (withPhone.length > 6) details.push(`… et ${withPhone.length - 6} autre(s) famille(s).`);

  return {
    ok: true,
    params: { channel, message, studentIds: withPhone.map(f => f.studentId) },
    label: `Relancer ${withPhone.length} famille(s) en retard`,
    summary: `Relance ${channelLabel} de ${withPhone.length} famille(s) pour un total de ${fmtMoney(total)} ${currency}`,
    details,
    confirmLabel: `Confirmer l’envoi des relances ${channelLabel}`,
    resolved: { channel, message, withPhoneCount: withPhone.length },
  };
}

export async function prepareWriteAction(
  ctx: AgentActionContext,
  kindRaw: string,
  paramsRaw: Record<string, unknown> | null | undefined
): Promise<{ ok: true; proposal: AgentActionProposal } | { ok: false; error: string }> {
  const kind = typeof kindRaw === 'string' ? kindRaw : '';
  if (!WRITE_KINDS.includes(kind as AgentWriteKind)) {
    return { ok: false, error: `Action sensible inconnue : ${kind || '(vide)'}.` };
  }
  if (!ctx.canAgentMode) {
    return { ok: false, error: 'Les actions sensibles nécessitent le mode Agent (forfaits ENTERPRISE ou CORPORATE).' };
  }
  const raw = paramsRaw && typeof paramsRaw === 'object' && !Array.isArray(paramsRaw) ? paramsRaw : {};
  const normalized = await normalizeWrite(ctx, kind as AgentWriteKind, raw);
  if (!normalized.ok) return { ok: false, error: normalized.error };
  return {
    ok: true,
    proposal: {
      kind: kind as AgentWriteKind,
      params: normalized.params,
      label: normalized.label,
      summary: normalized.summary,
      details: normalized.details,
      confirmLabel: normalized.confirmLabel,
    },
  };
}

function normalizeWrite(ctx: AgentActionContext, kind: AgentWriteKind, raw: Record<string, unknown>): Promise<NormalizeResult> {
  if (kind === 'create_student') return normalizeCreateStudent(ctx, raw);
  if (kind === 'record_payment') return normalizeRecordPayment(ctx, raw);
  return normalizeSendFeeReminders(ctx, raw);
}

// ─── Actions sensibles : exécution réelle (après confirmation) ─────────────

export async function executeWriteAction(
  ctx: AgentActionContext,
  kindRaw: string,
  paramsRaw: Record<string, unknown> | null | undefined
): Promise<AgentActionResult> {
  const kind = typeof kindRaw === 'string' ? kindRaw : '';
  const spec = AGENT_ACTIONS.find(a => a.kind === kind && a.sensitive);
  const baseLabel = spec ? WRITE_LABELS[kind as AgentWriteKind] : 'Action agent';
  let result: AgentActionResult;

  if (!spec) {
    result = { ok: false, label: baseLabel, summary: `Action inconnue : ${kind || '(vide)'}.`, details: [] };
  } else if (!ctx.canAgentMode) {
    result = { ok: false, label: baseLabel, summary: 'Les actions sensibles nécessitent le mode Agent (forfaits ENTERPRISE ou CORPORATE).', details: [] };
  } else {
    try {
      const raw = paramsRaw && typeof paramsRaw === 'object' && !Array.isArray(paramsRaw) ? paramsRaw : {};
      const normalized = await normalizeWrite(ctx, kind as AgentWriteKind, raw);
      if (!normalized.ok) {
        result = { ok: false, label: baseLabel, summary: normalized.error, details: [] };
      } else if (kind === 'create_student') {
        result = await performCreateStudent(ctx, normalized);
      } else if (kind === 'record_payment') {
        result = await performRecordPayment(ctx, normalized);
      } else {
        result = await performSendFeeReminders(ctx, normalized);
      }
    } catch (e) {
      console.error('[AgentActions] execute error:', e);
      result = { ok: false, label: baseLabel, summary: `L’action a échoué : ${sanitizeError(e)}`, details: [] };
    }
  }

  try {
    const metaParams: Record<string, unknown> = {};
    if (paramsRaw && typeof paramsRaw === 'object' && !Array.isArray(paramsRaw)) {
      for (const [k, v] of Object.entries(paramsRaw as Record<string, unknown>)) {
        if (typeof v === 'string') metaParams[k] = v.slice(0, 80);
        else if (typeof v === 'number' || typeof v === 'boolean') metaParams[k] = v;
        else if (Array.isArray(v)) metaParams[k] = v.slice(0, MAX_REMINDERS).map(x => String(x).slice(0, 40));
      }
    }
    await logAudit({
      action: 'AGENT_ACTION_EXECUTED',
      userId: ctx.user.id,
      userName: ctx.user.name || '',
      userRole: ctx.user.role,
      entityType: 'SupportAgent',
      entityId: null,
      schoolId: ctx.user.schoolId || null,
      details: `Action agent « ${kind || 'inconnue'} » ${result.ok ? 'exécutée' : 'refusée/échouée'} : ${result.summary}`.slice(0, 500),
      meta: { kind, ok: result.ok, params: metaParams },
    });
  } catch { /* journal non bloquant */ }

  return result;
}

async function performCreateStudent(ctx: AgentActionContext, n: NormalizedWrite): Promise<AgentActionResult> {
  const access = await beginWrite(ctx, 'students:create');
  if ('error' in access) return { ok: false, label: n.label, summary: access.error, details: [] };
  const schoolId = access.schoolId;
  const resolved = n.resolved || {};
  const classId = String(resolved.classId || '');
  const schoolYearId = String(resolved.schoolYearId || '');
  const className = String(resolved.className || n.params.className || '');
  if (!classId || !schoolYearId) return { ok: false, label: n.label, summary: 'Classe ou année scolaire introuvable.', details: [] };

  const firstName = String(n.params.firstName || '');
  const lastName = String(n.params.lastName || '');
  const gender = (n.params.gender as string | null) || null;
  const dateOfBirth = (n.params.dateOfBirth as string | null) || null;
  const parentName = (n.params.parentName as string | null) || null;
  const parentPhone = (n.params.parentPhone as string | null) || null;

  // Parent : compte existant (PARENT) ou création si le forfait le permet.
  let resolvedParentId: string | null = null;
  let parentNote = 'Aucun parent lié';
  if (parentName && parentPhone) {
    const existing = await db.user.findUnique({ where: { phone: parentPhone }, select: { id: true, role: true, name: true } });
    if (existing) {
      if (existing.role !== 'PARENT') {
        return { ok: false, label: n.label, summary: `Le numéro ${parentPhone} appartient déjà à un compte du personnel (${existing.name}).`, details: [] };
      }
      resolvedParentId = existing.id;
      parentNote = `Parent existant lié : ${existing.name} (${parentPhone})`;
    } else {
      const sub = await checkSubscription(schoolId);
      const tier = sub.active ? sub.tier : 'FREEMIUM';
      if (!getTierLimits(tier).canManageParentAccounts) {
        return { ok: false, label: n.label, summary: `Le forfait ${tier} ne permet pas de créer des comptes parents.`, details: [] };
      }
      let newParentId: string | null = null;
      try {
        const hashedPassword = await bcrypt.hash(generateRandomPassword(), 12);
        const created = await db.user.create({
          data: { name: parentName, email: null, phone: parentPhone, password: hashedPassword, role: 'PARENT', schoolId, isActive: true },
          select: { id: true },
        });
        newParentId = created.id;
      } catch (e) {
        // Course possible sur téléphone unique : on relie le parent désormais existant.
        const again = await db.user.findUnique({ where: { phone: parentPhone }, select: { id: true, role: true } });
        if (again && again.role === 'PARENT') newParentId = again.id;
        else throw e;
      }
      resolvedParentId = newParentId;
      parentNote = `Nouveau compte parent créé : ${parentName} (${parentPhone})`;
    }
  }

  const school = await db.school.findUnique({ where: { id: schoolId }, select: { shortName: true } });
  if (!school) return { ok: false, label: n.label, summary: 'École introuvable.', details: [] };

  const year = new Date().getFullYear();
  const matriculePrefix = `${school.shortName}-${year}`;
  const createStudent = async (extra: number) => {
    const existingCount = await db.student.count({ where: { schoolId, matricule: { startsWith: matriculePrefix } } });
    const matricule = `${matriculePrefix}-${String(existingCount + 1 + extra).padStart(3, '0')}`;
    return db.student.create({
      data: {
        matricule,
        firstName,
        lastName,
        dateOfBirth: dateOfBirth ? new Date(dateOfBirth) : null,
        gender,
        classId,
        parentId: resolvedParentId,
        schoolId,
        schoolYearId,
      },
      select: { id: true, matricule: true, firstName: true, lastName: true, class: { select: { name: true, section: true } } },
    });
  };
  let student: Awaited<ReturnType<typeof createStudent>> | null = null;
  for (let attempt = 0; attempt < 5 && !student; attempt++) {
    try {
      student = await createStudent(attempt);
    } catch (e) {
      const code = (e as { code?: string })?.code;
      if ((code === 'P2002' || code === '23505') && attempt < 4) continue;
      throw e;
    }
  }
  if (!student) {
    return { ok: false, label: n.label, summary: 'Impossible de générer un matricule unique pour cet élève — réessayez.', details: [] };
  }

  try {
    await db.school.update({ where: { id: schoolId }, data: { studentCount: { increment: 1 } } });
  } catch { /* compteur non bloquant */ }

  try {
    await notifyEvent(
      { type: 'STUDENT_ENROLLED', schoolId, studentId: student.id, classId, actorId: ctx.user.id, section: student.class?.section ?? null },
      {
        title: 'Nouvel élève inscrit',
        message: `${firstName} ${lastName} - ${student.class?.name || className} - Matricule: ${student.matricule}`,
        relatedId: student.id,
      }
    );
  } catch { /* notifications non bloquantes */ }

  return {
    ok: true,
    label: n.label,
    summary: `${firstName} ${lastName} inscrit(e) en ${student.class?.name || className} — matricule ${student.matricule}.`,
    details: [
      `Matricule : ${student.matricule}`,
      `Classe : ${student.class?.name || className} — année ${String(resolved.yearLabel || '')}`,
      parentNote,
      'Élève créé par l’Agent IA après confirmation (journal d’audit).',
    ],
  };
}

async function performRecordPayment(ctx: AgentActionContext, n: NormalizedWrite): Promise<AgentActionResult> {
  const access = await beginWrite(ctx, 'payments:create');
  if ('error' in access) return { ok: false, label: n.label, summary: access.error, details: [] };
  const schoolId = access.schoolId;
  const r = n.resolved || {};
  const studentId = String(r.studentId || '');
  const studentName = String(r.studentName || '');
  const className = String(r.className || '');
  const trimester = String(r.trimester || '');
  const totalAmount = Number(r.totalAmount || 0);
  const paidAmount = Number(r.paidAmount || 0);
  const status = String(r.status || 'PENDING');
  const currency = String(r.currency || 'USD');
  const paymentMethod = (r.paymentMethod as string | null) || null;
  const referenceNumber = (r.referenceNumber as string | null) || null;
  const paidAt = status === 'PENDING' ? null : new Date();
  const receiptNumber = `REC-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;

  const payment = await db.paymentRecord.create({
    data: {
      studentId,
      schoolId,
      amount: totalAmount,
      paidAmount,
      trimester,
      paymentMethod,
      referenceNumber,
      status,
      receiptNumber,
      paidAt,
    },
    select: { id: true, receiptNumber: true, status: true },
  });

  // Notifications in-app + push + WhatsApp (best effort, mêmes destinataires que /api/payments).
  try {
    const notifyResult = await notifyEvent(
      { type: 'PAYMENT_CREATED', schoolId, studentId, actorId: ctx.user.id },
      {
        title: 'Nouveau paiement',
        message: `${studentName} - ${fmtMoney(paidAmount)} ${currency} - ${trimester}`,
        parentMessage: `Paiement de ${fmtMoney(paidAmount)} ${currency} pour ${studentName} - ${trimester}`,
        relatedId: payment.id,
      }
    );
    try {
      const [schoolData, staffPhones, studentData] = await Promise.all([
        db.school.findUnique({ where: { id: schoolId }, select: { name: true } }),
        db.user.findMany({
          where: { id: { in: notifyResult.recipients.filter(x => x.role !== 'PARENT').map(x => x.userId) } },
          select: { phone: true, name: true },
        }),
        db.student.findUnique({ where: { id: studentId }, select: { parent: { select: { phone: true, name: true } } } }),
      ]);
      const recipients = staffPhones.filter(u => u.phone).map(u => ({ phone: u.phone as string, name: u.name }));
      if (studentData?.parent?.phone) recipients.push({ phone: studentData.parent.phone, name: studentData.parent.name });
      if (recipients.length > 0) {
        await notifyPaymentCreated(recipients, studentName, className, totalAmount, trimester, schoolData?.name || '', schoolId);
      }
    } catch { /* WhatsApp non bloquant */ }
  } catch { /* notifications non bloquantes */ }

  return {
    ok: true,
    label: n.label,
    summary: `Paiement ${trimester} encaissé pour ${studentName} : ${fmtMoney(paidAmount)} ${currency} (reçu ${payment.receiptNumber}).`,
    details: [
      `Reçu : ${payment.receiptNumber} — statut : ${status === 'PAID' ? 'payé' : status === 'PARTIAL' ? 'partiel' : 'en attente'}`,
      `Total dû : ${fmtMoney(totalAmount)} ${currency} — encaissé : ${fmtMoney(paidAmount)} ${currency} — reste : ${fmtMoney(totalAmount - paidAmount)} ${currency}`,
      `Paiement enregistré par l’Agent IA après confirmation (journal d’audit).`,
    ],
  };
}

async function performSendFeeReminders(ctx: AgentActionContext, n: NormalizedWrite): Promise<AgentActionResult> {
  const access = await beginWrite(ctx, 'payments:read');
  if ('error' in access) return { ok: false, label: n.label, summary: access.error, details: [] };
  const schoolId = access.schoolId;
  const channel = n.params.channel === 'sms' ? 'sms' : 'whatsapp';
  const channelLabel = channel === 'sms' ? 'SMS' : 'WhatsApp';
  const customMessage = typeof n.params.message === 'string' ? n.params.message : '';
  const studentIds: string[] = Array.isArray(n.params.studentIds) ? n.params.studentIds.map(x => String(x)) : [];
  if (studentIds.length === 0) return { ok: false, label: n.label, summary: 'Aucun destinataire à relancer.', details: [] };

  const [school, currency, debts] = await Promise.all([
    db.school.findUnique({ where: { id: schoolId }, select: { name: true } }),
    getCurrency(schoolId),
    computeSchoolDebts(schoolId),
  ]);
  const families = aggregateByStudent(debts).filter(f => studentIds.includes(f.studentId) && f.parentPhone);

  const results: Array<{ studentId: string; name: string; phone: string | null; sent: boolean; message: string }> = [];
  for (const family of families) {
    const phone = family.parentPhone;
    if (!phone) {
      results.push({ studentId: family.studentId, name: family.name, phone: null, sent: false, message: 'Aucun téléphone parent enregistré' });
      continue;
    }
    const text = customMessage
      ? customMessage.replaceAll('{eleve}', family.name).replaceAll('{montant}', String(Math.round(family.total))).replaceAll('{devise}', currency)
      : `Bonjour, les frais scolaires de ${family.name} (${family.className}) présentent un reste à payer de ${Math.round(family.total)} ${currency} (${family.trimesters.join(', ')}). Merci de bien vouloir régulariser auprès de l'école. ${school?.name || ''}`;
    let sent = false;
    if (channel === 'sms') {
      const res = await sendSmsViaProvider(phone, text);
      sent = !!res.success;
    } else {
      sent = await sendWhatsAppMessage(phone, text, schoolId);
    }
    results.push({ studentId: family.studentId, name: family.name, phone, sent, message: sent ? 'Envoyé' : 'Échec d’envoi' });
  }

  const sent = results.filter(x => x.sent).length;
  const failed = results.length - sent;
  try {
    await logAudit({
      action: 'DEBT_REMINDERS_SENT',
      userId: ctx.user.id,
      userName: ctx.user.name || '',
      userRole: ctx.user.role,
      entityType: 'Student',
      details: `Relance impayés ${channel} (Agent IA) : ${sent}/${results.length} envoyée(s)`,
      schoolId,
      meta: { channel, requested: studentIds.length, sent, failed, via: 'agent' },
    });
  } catch { /* journal non bloquant */ }

  const details = results.slice(0, 12).map(x => `- ${x.name} (${x.phone || 'sans téléphone'}) : ${x.message}`);
  if (results.length > 12) details.push(`… et ${results.length - 12} autre(s).`);
  if (results.length === 0) details.push('Les familles sélectionnées n’ont plus d’impayé ou n’ont pas de téléphone parent.');

  return {
    ok: sent > 0,
    label: n.label,
    summary: results.length === 0
      ? 'Aucune famille à relancer (impayés soldés ou téléphone manquant).'
      : `${sent}/${results.length} relance(s) ${channelLabel} envoyée(s)${failed > 0 ? ` — ${failed} échec(s)` : ''}.`,
    details,
  };
}
