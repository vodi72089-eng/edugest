import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { requireAuth, checkRateLimit, sanitizeError, type AuthUser } from '@/lib/auth';
import { logAudit } from '@/lib/audit';
import { notify } from '@/lib/notify';
import { getTierLimits, canUseAgentMode, AGENT_MODE_TIERS } from '@/lib/subscription';
import { checkSubscription } from '@/lib/subscription-server';
import { chatWithAiChain } from '@/lib/ai-providers';
import {
  buildAgentSystemPrompt, knowledgeFullText, type AgentMode,
} from '@/lib/agent-knowledge';
import {
  listAvailableActions, buildActionsPromptSection, extractAgentAction,
  runReadAction, prepareWriteAction, executeWriteAction,
  type AgentActionContext, type AgentActionProposal,
} from '@/lib/agent-actions';

// ═══════════════════════════════════════════════════════════════════════════
// AGENT IA SUPPORT (« notre agent pour répondre aux clients »)
// Chatbot produit Kelasi 360 branché sur le LLM (backend uniquement).
// Deux modes :
//  • « chat »  : questions/réponses sur toute l'application (tous les forfaits,
//                quota journalier selon le forfait).
//  • « agent » : résolution de problèmes avancée, avec base documentaire
//                complète et contexte réel (cloisonné) du compte — réservé aux
//                forfaits ENTERPRISE et CORPORATE (+ comptes plateforme).
// Chaque échange est journalisé (AuditLog → Hermes en prod).
// ═══════════════════════════════════════════════════════════════════════════

interface ChatMessage { role: 'user' | 'assistant' | 'system'; content: string }

function startOfToday(): Date {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
}

function formatDateFr(d: Date | null | undefined): string {
  if (!d) return 'non définie';
  try {
    return new Date(d).toLocaleDateString('fr-FR', { day: '2-digit', month: 'long', year: 'numeric' });
  } catch {
    return 'non définie';
  }
}

interface AccountInfo {
  isPlatformStaff: boolean;
  tier: string;
  agentDaily: number | null;      // null = illimité (comptes plateforme)
  usedToday: number;
  remaining: number | null;
  canAgentMode: boolean;
  contextBlock: string;
  openTickets: number;
}

/**
 * Résout le forfait EFFECTIF et le contexte du compte, strictement cloisonné :
 * une école ne voit que ses propres chiffres, un corporate que les totaux
 * agrégés de ses écoles, le staff plateforme uniquement des métadonnées.
 */
async function resolveAccount(user: AuthUser): Promise<AccountInfo> {
  const isPlatformStaff = user.role === 'SUPER_ADMIN_GLOBAL' || user.role === 'SUPPORT_AGENT';
  const dayStart = startOfToday();
  const usedToday = await db.auditLog.count({
    where: { action: 'AGENT_CHAT', userId: user.id, createdAt: { gte: dayStart } },
  });

  if (isPlatformStaff) {
    let openTickets = 0;
    try {
      openTickets = await db.supportTicket.count({
        where: { status: { in: ['OPEN', 'IN_PROGRESS'] } },
      });
    } catch { /* non bloquant */ }
    const contextBlock = [
      '- Compte plateforme Kelasi 360 (accès illimité à l’Agent IA, mode Agent inclus).',
      `- Tickets support ouverts sur la plateforme : ${openTickets}`,
    ].join('\n');
    return {
      isPlatformStaff: true,
      tier: 'PLATFORM',
      agentDaily: null,
      usedToday,
      remaining: null,
      canAgentMode: true,
      contextBlock,
      openTickets,
    };
  }

  // ── Corporate : forfait CORPORATE sur mesure, agrégats multi-écoles ──────
  if (user.role === 'CORPORATE_ADMIN' || user.role === 'CORPORATE_VIEWER') {
    const limits = getTierLimits('CORPORATE');
    const lines: string[] = ['- Type de compte : corporate (multi-écoles).'];
    let openTickets = 0;
    try {
      const membership = await db.corporateUser.findUnique({
        where: { userId: user.id },
        include: {
          corporate: {
            include: {
              schools: {
                include: {
                  school: {
                    select: {
                      id: true, name: true, shortName: true, city: true,
                      subscriptionTier: true, subscriptionStatus: true,
                      subscriptionEndDate: true, isActive: true, maxStudents: true,
                    },
                  },
                },
              },
            },
          },
        },
      });
      const corp = membership?.corporate;
      if (corp) {
        lines.push(`- Corporate : ${corp.name} (statut ${corp.status}).`);
        const schools = corp.schools.map(cs => cs.school);
        let totalStudents = 0;
        let totalClasses = 0;
        let totalStaff = 0;
        const details: string[] = [];
        for (const sc of schools.slice(0, 25)) {
          const [students, classes, staff] = await Promise.all([
            db.student.count({ where: { schoolId: sc.id, isArchived: false } }),
            db.class.count({ where: { schoolId: sc.id } }),
            db.user.count({ where: { schoolId: sc.id, role: { not: 'PARENT' } } }),
          ]);
          totalStudents += students;
          totalClasses += classes;
          totalStaff += staff;
          details.push(
            `  · ${sc.name} (${sc.city || 'ville non renseignée'}) — forfait ${sc.subscriptionTier}/${sc.subscriptionStatus}` +
            (sc.subscriptionEndDate ? `, échéance ${formatDateFr(sc.subscriptionEndDate)}` : '') +
            `${sc.isActive ? '' : ', ÉCOLE INACTIVE'} — ${students} élèves, ${classes} classes, ${staff} personnel, plafond ${sc.maxStudents}`
          );
        }
        lines.push(`- Écoles rattachées : ${schools.length} (élèves ${totalStudents}, classes ${totalClasses}, personnel ${totalStaff}).`);
        if (details.length > 0) lines.push(details.join('\n'));
        if (schools.length > 25) lines.push(`  · … et ${schools.length - 25} autre(s) école(s).`);
      } else {
        lines.push('- Aucun espace corporate rattaché à ce compte.');
      }
      openTickets = await db.supportTicket.count({
        where: { createdById: user.id, status: { in: ['OPEN', 'IN_PROGRESS'] } },
      });
      lines.push(`- Tickets support ouverts de ce compte : ${openTickets}`);
    } catch (e) {
      console.error('[Support:agent] Contexte corporate indisponible :', e);
    }
    return {
      isPlatformStaff: false,
      tier: 'CORPORATE',
      agentDaily: limits.agentDaily,
      usedToday,
      remaining: Math.max(0, limits.agentDaily - usedToday),
      canAgentMode: limits.agentMode,
      contextBlock: lines.join('\n'),
      openTickets,
    };
  }

  // ── École (ou utilisateur sans école → FREEMIUM) ──────────────────────────
  let tier = 'FREEMIUM';
  const lines: string[] = [];
  let openTickets = 0;
  try {
    if (user.schoolId) {
      // Forfait EFFECTIF : un abonnement expiré/suspendu retombe en FREEMIUM.
      const sub = await checkSubscription(user.schoolId);
      tier = sub.active ? sub.tier : 'FREEMIUM';
      const school = await db.school.findUnique({
        where: { id: user.schoolId },
        select: {
          name: true, shortName: true, city: true, province: true,
          subscriptionTier: true, subscriptionStatus: true,
          subscriptionStartDate: true, subscriptionEndDate: true,
          maxStudents: true, isActive: true, whatsappMonthlyUsed: true,
        },
      });
      if (school) {
        lines.push(
          `- École : ${school.name} (sigle ${school.shortName}) — ${school.city || 'ville non renseignée'}, ${school.province || 'province non renseignée'}${school.isActive ? '' : ' — ÉCOLE INACTIVE'}.`
        );
        lines.push(
          `- Abonnement : forfait déclaré ${school.subscriptionTier}, statut ${school.subscriptionStatus}, échéance ${formatDateFr(school.subscriptionEndDate)}` +
          (sub.daysRemaining != null ? ` (${sub.daysRemaining} jour(s) restant(s))` : '') +
          ` ; forfait effectif retenu : ${tier}${sub.expired ? ' (abonnement expiré/suspendu → limites FREEMIUM)' : ''}.`
        );
        const [students, archived, classes, staff, year, pendingUpgrades] = await Promise.all([
          db.student.count({ where: { schoolId: user.schoolId, isArchived: false } }),
          db.student.count({ where: { schoolId: user.schoolId, isArchived: true } }),
          db.class.count({ where: { schoolId: user.schoolId } }),
          db.user.count({ where: { schoolId: user.schoolId, role: { not: 'PARENT' } } }),
          db.schoolYear.findFirst({
            where: { schoolId: user.schoolId, isActive: true },
            select: { label: true, startDate: true, endDate: true },
          }),
          db.subscriptionRequest.count({ where: { schoolId: user.schoolId, status: 'PENDING' } }),
        ]);
        lines.push(
          `- Effectifs : ${students} élève(s) actif(s) (plafond ${school.maxStudents} du forfait déclaré), ${archived} archivé(s), ${classes} classe(s), ${staff} membre(s) du personnel.`
        );
        lines.push(
          year
            ? `- Année scolaire active : ${year.label}${year.endDate ? ` (fin ${formatDateFr(year.endDate)})` : ''}.`
            : '- Aucune année scolaire active n’est définie pour cette école.'
        );
        lines.push(`- Demandes de changement de forfait en attente : ${pendingUpgrades}.`);
        lines.push(`- Messages WhatsApp utilisés ce mois : ${school.whatsappMonthlyUsed} (quota du forfait effectif : ${getTierLimits(tier).whatsappMonthly}).`);
      }
    } else {
      lines.push('- Aucune école rattachée à ce compte (forfait effectif FREEMIUM).');
    }
    openTickets = await db.supportTicket.count({
      where: { createdById: user.id, status: { in: ['OPEN', 'IN_PROGRESS'] } },
    });
    lines.push(`- Tickets support ouverts de ce compte : ${openTickets}`);
  } catch (e) {
    console.error('[Support:agent] Contexte école indisponible :', e);
  }

  const limits = getTierLimits(tier);
  // L'admin principal de l'école (propriétaire) dispose d'un Agent IA
  // illimité, quel que soit le forfait de l'école.
  const unlimited = user.role === 'SCHOOL_ADMIN';
  if (unlimited) {
    lines.push('- Admin principal de l’école : quota Agent IA illimité (toutes questions).');
  }
  return {
    isPlatformStaff: false,
    tier,
    agentDaily: unlimited ? null : limits.agentDaily,
    usedToday,
    remaining: unlimited ? null : Math.max(0, limits.agentDaily - usedToday),
    canAgentMode: canUseAgentMode(tier),
    contextBlock: lines.join('\n'),
    openTickets,
  };
}

function quotaPayload(account: AccountInfo) {
  return {
    tier: account.tier,
    agentDaily: account.agentDaily,        // null = illimité
    usedToday: account.usedToday,
    remaining: account.remaining,          // null = illimité
    agentModeAllowed: account.canAgentMode,
  };
}

// ── GET : accès, mode Agent autorisé et quota du jour ───────────────────────
export async function GET(request: NextRequest) {
  try {
    const authResult = await requireAuth(request);
    if ('error' in authResult) return authResult.error;
    const account = await resolveAccount(authResult.user);
    return NextResponse.json({ data: quotaPayload(account) });
  } catch (error) {
    console.error('[Support:agent] GET error:', error);
    return NextResponse.json({ error: sanitizeError(error) }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const authResult = await requireAuth(request);
    if ('error' in authResult) return authResult.error;
    const { user } = authResult;

    const body = await request.json().catch(() => ({}));

    // ── Confirmation d'une action sensible proposée par l'agent ─────────────
    // Le client renvoie exactement l'action proposée ({ kind, params }) ; elle
    // est revalidée intégralement (forfait, permissions, école, données) puis
    // exécutée. Le quota de questions n'est pas consommé par une confirmation.
    if (body && typeof body === 'object' && body.confirmAction) {
      const confirm = body.confirmAction as { kind?: unknown; params?: unknown };
      const kind = typeof confirm.kind === 'string' ? confirm.kind : '';
      const params = confirm.params && typeof confirm.params === 'object' && !Array.isArray(confirm.params)
        ? (confirm.params as Record<string, unknown>)
        : {};
      const account = await resolveAccount(user);
      if (!account.canAgentMode) {
        return NextResponse.json({
          error: `Les actions sensibles nécessitent le mode Agent (forfaits ${AGENT_MODE_TIERS.join(' et ')}).`,
          code: 'AGENT_MODE_LOCKED',
          data: quotaPayload(account),
        }, { status: 403 });
      }
      if (!kind) return NextResponse.json({ error: 'Action manquante.' }, { status: 400 });
      if (!checkRateLimit(`agent-confirm:${user.id}`, 20, 5 * 60 * 1000)) {
        return NextResponse.json({ error: 'Trop d\u2019actions confirmées — réessayez dans quelques minutes.' }, { status: 429 });
      }
      const executed = await executeWriteAction({ user, canAgentMode: account.canAgentMode }, kind, params);
      return NextResponse.json({ data: { executed, quota: quotaPayload(account) } });
    }

    // Anti-abus : 20 messages / 5 min / utilisateur
    if (!checkRateLimit(`agent:${user.id}`, 20, 5 * 60 * 1000)) {
      return NextResponse.json({ error: 'Trop de messages — laissez l\u2019agent souffler un instant.' }, { status: 429 });
    }

    const message = String(body.message || '').trim().slice(0, 2000);
    if (!message) return NextResponse.json({ error: 'Message vide' }, { status: 400 });
    const mode: AgentMode = body.mode === 'agent' ? 'agent' : 'chat';

    // Historique court fourni par le client (max 10 échanges, purgé)
    const history: ChatMessage[] = Array.isArray(body.history)
      ? body.history
          .filter((m: ChatMessage) => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string')
          .slice(-10)
          .map((m: ChatMessage) => ({ role: m.role, content: String(m.content).slice(0, 1500) }))
      : [];

    // ── Forfait effectif, éligibilité mode Agent et quota ───────────────────
    const account = await resolveAccount(user);

    if (mode === 'agent' && !account.canAgentMode) {
      return NextResponse.json({
        error: `Le mode Agent (résolution avancée) est réservé aux forfaits ${AGENT_MODE_TIERS.join(' et ')}. Votre forfait effectif est ${account.tier} — le mode Chat reste disponible, ou passez au forfait supérieur depuis Mon Abonnement.`,
        code: 'AGENT_MODE_LOCKED',
        data: quotaPayload(account),
      }, { status: 403 });
    }

    if (account.agentDaily != null && account.usedToday >= account.agentDaily) {
      return NextResponse.json(
        {
          error: `Quota Agent IA atteint (${account.agentDaily} questions/jour en forfait ${account.tier}). Il se recharge demain — ou passez au forfait supérieur depuis Mon Abonnement.`,
          data: quotaPayload(account),
        },
        { status: 429 }
      );
    }

    // ── Prompt système : base documentaire + contexte réel du compte ────────
    const systemPrompt = buildAgentSystemPrompt({
      mode,
      query: message,
      userRole: user.role,
      tier: account.tier,
      agentDaily: account.agentDaily ?? undefined,
      usedToday: account.usedToday,
      remainingToday: account.remaining ?? undefined,
      contextBlock: account.contextBlock,
      openTickets: account.openTickets,
    });
    // ── Actions agentiques disponibles pour ce compte ───────────────────────
    // Lectures : exécutées directement (cloisonnées école + permission).
    // Actions sensibles : uniquement proposées en mode Agent, puis exécutées
    // après confirmation explicite via body.confirmAction (jamais ici).
    const actionCtx: AgentActionContext = {
      user,
      canAgentMode: mode === 'agent' && account.canAgentMode,
    };
    const availableActions = await listAvailableActions(actionCtx);
    const readKinds = new Set<string>(availableActions.filter(a => !a.sensitive).map(a => String(a.kind)));
    const actionsSection = buildActionsPromptSection(availableActions);

    // En mode Agent, la base documentaire complète est jointe (toute l'app).
    const fullPrompt = `${
      mode === 'agent'
        ? `${systemPrompt}\n\nBASE DOCUMENTAIRE COMPLÈTE :\n${knowledgeFullText()}`
        : systemPrompt
    }\n\n${actionsSection}`;

    interface ChatResult {
      reply: string;
      proposal: AgentActionProposal | null;
      proposalError: string | null;
    }

    async function runAgentConversation(): Promise<ChatResult> {
      const convo: ChatMessage[] = [
        { role: 'system', content: fullPrompt },
        ...history,
        { role: 'user', content: message },
      ];
      const MAX_STEPS = 4;
      let finalReply = '';
      let proposal: AgentActionProposal | null = null;
      let proposalError: string | null = null;

      for (let step = 0; step < MAX_STEPS; step++) {
        // Équipe configurée (bascule auto) ou config unique historique.
        const out = await chatWithAiChain(convo);
        if (out.failovers.length > 0) {
          console.warn(`[Support:agent] Bascule IA : ${out.failovers.map(f => f.from).join(' → ')} → ${out.provider}`);
        }
        const raw = out.reply || '';
        if (!raw.trim()) break;

        const parsed = extractAgentAction(raw);
        finalReply = parsed.cleanText;
        if (!parsed.action) {
          if (parsed.error && !finalReply) finalReply = 'Je n\u2019ai pas pu déclencher l\u2019action demandée — reformulez votre demande.';
          break;
        }

        const { kind, params } = parsed.action;

        // ── Lecture : exécution immédiate puis réponse rédigée sur données réelles
        if (readKinds.has(kind)) {
          const readResult = await runReadAction(actionCtx, kind, params);
          const resultText = readResult.ok ? readResult.text : `ÉCHEC : ${readResult.error || 'action impossible'}`;
          if (step === MAX_STEPS - 1) {
            finalReply = `${parsed.cleanText || 'Voici le résultat réel :'}\n\n${resultText}`;
            break;
          }
          convo.push({ role: 'assistant', content: parsed.cleanText.slice(0, 1500) || `Je consulte les données (${kind}).` });
          convo.push({
            role: 'user',
            content:
              `RÉSULTAT RÉEL DE L'ACTION « ${kind} » (${readResult.ok ? 'succès' : 'échec'}) :\n${resultText}\n\n` +
              'Rédige maintenant la réponse finale à l\u2019utilisateur en t\u2019appuyant uniquement sur ces données réelles. ' +
              'N\u2019émets un nouveau marqueur que si une autre action est strictement nécessaire.',
          });
          continue;
        }

        // ── Action sensible : préparation, jamais d'exécution automatique
        const prep = await prepareWriteAction(actionCtx, kind, params);
        if (prep.ok) {
          proposal = prep.proposal;
          if (!finalReply.trim()) finalReply = prep.proposal.summary;
          break;
        }
        proposalError = prep.error;
        if (step === MAX_STEPS - 1) {
          finalReply = `${finalReply ? `${finalReply}\n\n` : ''}⚠️ ${prep.error}`.trim();
          break;
        }
        convo.push({ role: 'assistant', content: parsed.cleanText.slice(0, 1500) || `Je prépare l\u2019action (${kind}).` });
        convo.push({
          role: 'user',
          content:
            `L'action « ${kind} » n'a pas pu être préparée : ${prep.error}\n` +
            'Explique clairement à l\u2019utilisateur ce qui bloque et ce qu\u2019il doit corriger. N\u2019émets pas de nouveau marqueur pour cette action.',
        });
      }

      if (!proposal && proposalError && finalReply && !finalReply.includes(proposalError)) {
        finalReply = `${finalReply}\n\n⚠️ ${proposalError}`.trim();
      }
      return { reply: finalReply, proposal, proposalError };
    }

    let reply = '';
    let proposal: AgentActionProposal | null = null;
    let proposalError: string | null = null;
    try {
      const result = await runAgentConversation();
      reply = result.reply;
      proposal = result.proposal;
      proposalError = result.proposalError;
    } catch (e) {
      console.error('[Support:agent] Provider error:', e instanceof Error ? e.message : e);
    }
    if (!reply.trim() && !proposal) {
      return NextResponse.json({
        error: 'L\u2019agent n\u2019a pas pu générer de réponse — reformulez ou ouvrez un ticket.',
        hint: 'Si le problème persiste : aucun fournisseur IA n\u2019est actif. Le super admin doit configurer l\u2019équipe IA (Contrôle plateforme → Assistant IA → Enregistrer l\u2019équipe).',
      }, { status: 502 });
    }

    await logAudit({
      action: 'AGENT_CHAT',
      userId: user.id, userName: user.name, userRole: user.role,
      entityType: 'SupportAgent', entityId: null,
      details: `Agent IA (${mode}) consulté : « ${message.slice(0, 80)} »`,
      meta: {
        mode, tier: account.tier, questionLength: message.length, replyLength: reply.length,
        proposalKind: proposal?.kind || null, proposalError: proposalError || undefined,
      },
    });

    const nextQuota = quotaPayload({
      ...account,
      usedToday: account.usedToday + 1,
      remaining: account.remaining == null ? null : Math.max(0, account.remaining - 1),
    });

    // ── Rapport de bug : le signalement + toute la conversation partent en
    // ticket TECHNIQUE prioritaire, notifié en temps réel à l'équipe support
    // (même canal que les tickets : cloche + push). Anti-spam : 3/heure/user.
    let bugTicketRef: string | null = null;
    if (body.reportBug === true) {
      if (!checkRateLimit(`agent-bug:${user.id}`, 3, 60 * 60 * 1000)) {
        return NextResponse.json({ data: { reply, mode, quota: nextQuota }, error: 'Trop de rapports — réessayez dans une heure.' }, { status: 429 });
      }
      const transcript = [...history, { role: 'user' as const, content: message }]
        .map(m => `${m.role === 'user' ? 'Client' : 'Agent IA'} : ${m.content}`)
        .join('\n\n');
      const firstUser = [...history, { role: 'user' as const, content: message }].find(m => m.role === 'user');
      const subject = `[Bug via Agent IA] ${(firstUser?.content || message).slice(0, 60)}`;
      const year = new Date().getFullYear();
      const ref = `TCK-${year}-${Math.random().toString(36).slice(2, 7).toUpperCase()}`;
      const schoolId = user.schoolId || null;
      const ticket = await db.supportTicket.create({
        data: {
          ref,
          subject,
          category: 'TECHNIQUE',
          priority: 'HIGH',
          status: 'OPEN',
          createdById: user.id,
          schoolId,
          messages: {
            create: {
              userId: user.id,
              authorRole: 'CLIENT',
              body: `Rapport de bug envoyé depuis l'Agent IA (mode ${mode}) par ${user.name} (${user.role}).\n\nDescription : ${message}\n\n── Transcription ──\n${transcript}`.slice(0, 8000),
            },
          },
        },
        include: { school: { select: { name: true, shortName: true } } },
      });
      bugTicketRef = ticket.ref;
      const origin = ticket.school ? ` — ${ticket.school.shortName || ticket.school.name}` : '';
      try {
        const recipients = await db.user.findMany({
          where: { isActive: true, role: { in: ['SUPPORT_AGENT', 'SUPER_ADMIN_GLOBAL'] }, id: { not: user.id } },
          select: { id: true },
          take: 20,
        });
        for (const recipient of recipients) {
          await notify({
            data: {
              type: 'SUPPORT_TICKET',
              title: `Rapport de bug ${ticket.ref}`,
              message: `${user.name} (${user.role}) signale : « ${subject} »${origin}`.slice(0, 180),
              userId: recipient.id,
              schoolId,
              relatedId: ticket.id,
              linkTo: 'support',
              linkId: ticket.id,
            },
          });
        }
      } catch (e) {
        console.error('[Support:agent] Notification rapport de bug impossible :', e);
      }
      await logAudit({
        action: 'AGENT_BUG_REPORT',
        userId: user.id, userName: user.name, userRole: user.role,
        entityType: 'SupportTicket', entityId: ticket.id, schoolId,
        details: `Rapport de bug ${ticket.ref} via Agent IA (mode ${mode}) : « ${subject} »`,
        meta: { ref: ticket.ref, mode },
      });
    }

    return NextResponse.json({
      data: {
        reply,
        proposal,
        proposalError,
        bugTicketRef,
        mode,
        quota: nextQuota,
      },
    });
  } catch (error) {
    console.error('[Support:agent] POST error:', error);
    return NextResponse.json({ error: sanitizeError(error) }, { status: 500 });
  }
}
