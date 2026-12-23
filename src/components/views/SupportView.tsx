'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useEduGestStore, authFetch } from '@/lib/store'
import { GOLD, TEXT_PRIMARY, TEXT_MUTED_LUXE, SUCCESS, WARNING, DANGER } from '@/lib/constants'
import { formatDate } from '@/lib/helpers'
import AppSelect from '@/components/ui/AppSelect'
import BrandLogo from '@/components/BrandLogo'
import { toast } from 'sonner'
import {
  LifeBuoy, Plus, Send, Bot, User, Ticket as TicketIcon, RefreshCw, Search,
  ChevronLeft, MessageSquare, CircleDot, CheckCircle2, XCircle, Clock, Headset, Bug,
  ArrowUp, RotateCcw, Sparkles, Lock, ShieldCheck,
} from 'lucide-react'

// ═══════════════════════════════════════════════════════════════════════════
// SUPPORT CLIENT — tickets (clients ⇄ support Kelasi 360) + Agent IA
// • Tout utilisateur connecté peut ouvrir un ticket et discuter avec l'agent IA
// • SUPPORT_AGENT / SUPER_ADMIN_GLOBAL traitent la file complète (statuts,
//   priorités, réponses) et accomplissent les tâches avec les corporates
// ═══════════════════════════════════════════════════════════════════════════

interface TicketItem {
  id: string; ref: string; subject: string; category: string; priority: string; status: string
  createdBy: { id: string; name: string; role: string }
  assignee: { id: string; name: string } | null
  corporate: { id: string; name: string } | null
  school: { id: string; name: string; shortName: string } | null
  firstMessage: string
  createdAt: string; updatedAt: string
}
interface TicketMessage {
  id: string; body: string; authorRole: string; createdAt: string
  author: { id: string; name: string; role: string }
}
interface TicketDetail extends TicketItem { messages: TicketMessage[] }

const CATEGORIES = [
  { value: 'GENERAL', label: 'Général' },
  { value: 'TECHNIQUE', label: 'Technique' },
  { value: 'FACTURATION', label: 'Facturation' },
  { value: 'ONBOARDING', label: 'Onboarding' },
  { value: 'DONNEES', label: 'Données' },
]
const PRIORITIES = [
  { value: 'LOW', label: 'Basse' },
  { value: 'NORMAL', label: 'Normale' },
  { value: 'HIGH', label: 'Haute' },
  { value: 'URGENT', label: 'Urgente' },
]
const STATUSES = [
  { value: 'OPEN', label: 'Ouvert' },
  { value: 'IN_PROGRESS', label: 'En cours' },
  { value: 'RESOLVED', label: 'Résolu' },
  { value: 'CLOSED', label: 'Fermé' },
]

function statusLabel(s: string) { return STATUSES.find(x => x.value === s)?.label || s }
function priorityLabel(p: string) { return PRIORITIES.find(x => x.value === p)?.label || p }
function categoryLabel(c: string) { return CATEGORIES.find(x => x.value === c)?.label || c }

function StatusPill({ status }: { status: string }) {
  const map: Record<string, { bg: string; fg: string }> = {
    OPEN: { bg: 'oklch(95% 0.05 65)', fg: 'oklch(55% 0.14 65)' },
    IN_PROGRESS: { bg: 'oklch(95% 0.04 250)', fg: 'oklch(45% 0.1 250)' },
    RESOLVED: { bg: 'oklch(95% 0.04 145)', fg: SUCCESS },
    CLOSED: { bg: 'oklch(94% 0.005 175)', fg: 'oklch(50% 0.01 175)' },
  }
  const c = map[status] || map.OPEN
  return <span className="px-2 py-0.5 rounded-full text-[10px] font-bold whitespace-nowrap" style={{ background: c.bg, color: c.fg }}>{statusLabel(status)}</span>
}
function PriorityPill({ priority }: { priority: string }) {
  const map: Record<string, { bg: string; fg: string }> = {
    LOW: { bg: 'oklch(94% 0.005 175)', fg: 'oklch(50% 0.01 175)' },
    NORMAL: { bg: 'oklch(95% 0.04 250)', fg: 'oklch(45% 0.1 250)' },
    HIGH: { bg: 'oklch(95% 0.05 65)', fg: 'oklch(55% 0.14 65)' },
    URGENT: { bg: 'oklch(95% 0.02 25)', fg: DANGER },
  }
  const c = map[priority] || map.NORMAL
  return <span className="px-2 py-0.5 rounded-full text-[10px] font-bold whitespace-nowrap" style={{ background: c.bg, color: c.fg }}>{priorityLabel(priority)}</span>
}

// ─── Panneau Agent IA ───────────────────────────────────────────────────────
// Interface d'accueil centrée (logo + accroche) façon assistant moderne, avec
// un grand champ arrondi : pastilles d'actions réelles + flèche d'envoi.
function AgentChatPanel() {
  interface Proposal {
    kind: string
    params: Record<string, unknown>
    label: string
    summary: string
    details: string[]
    confirmLabel: string
  }
  interface Msg {
    role: 'user' | 'assistant'
    content: string
    proposal?: Proposal
    status?: 'pending' | 'confirmed' | 'cancelled' | 'failed'
    result?: { ok: boolean; summary: string; details: string[] }
  }
  type Mode = 'chat' | 'agent'
  interface Access {
    tier: string
    agentDaily: number | null
    usedToday: number
    remaining: number | null
    agentModeAllowed: boolean
  }
  const [messages, setMessages] = useState<Msg[]>([])
  const [input, setInput] = useState('')
  const [sending, setSending] = useState(false)
  const [mode, setMode] = useState<Mode>('chat')
  const [access, setAccess] = useState<Access | null>(null)
  const scrollRef = useRef<HTMLDivElement>(null)
  const hasChat = messages.length > 0

  // Accès, mode Agent autorisé et quota du jour (source : serveur, forfait effectif).
  useEffect(() => {
    let alive = true
    ;(async () => {
      try {
        const res = await authFetch('/api/support/agent')
        const j = await res.json()
        if (alive && res.ok && j.data) setAccess(j.data as Access)
      } catch { /* silencieux : l'envoi revalidera côté serveur */ }
    })()
    return () => { alive = false }
  }, [])

  function switchMode(next: Mode) {
    if (next === mode) return
    if (next === 'agent' && access && !access.agentModeAllowed) {
      toast.error('Le mode Agent est réservé aux forfaits Enterprise (1 000 $) et Corporate (sur mesure). Passez au forfait supérieur depuis Mon Abonnement.', { duration: 6000 })
      return
    }
    setMode(next)
    setMessages([])
    setInput('')
  }

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' })
  }, [messages, sending])

  async function send() {
    const text = input.trim()
    if (!text || sending) return
    setInput('')
    setSending(true)
    setMessages(prev => [...prev, { role: 'user', content: text }])
    try {
      const history = messages.slice(-10)
      const res = await authFetch('/api/support/agent', { method: 'POST', body: JSON.stringify({ message: text, history, mode }) })
      const j = await res.json()
      if (j.data?.quota) setAccess(j.data.quota as Access)
      if (!res.ok && j.code === 'AGENT_MODE_LOCKED' && mode === 'agent') {
        setMode('chat')
        setMessages(prev => [...prev, { role: 'assistant', content: j.error || 'Le mode Agent n’est pas disponible pour votre forfait.' }])
      } else if (res.ok && (j.data?.reply || j.data?.proposal)) {
        const proposal = j.data?.proposal as Proposal | undefined
        setMessages(prev => [...prev, {
          role: 'assistant',
          content: j.data?.reply || (proposal ? proposal.summary : ''),
          ...(proposal ? { proposal, status: 'pending' as const } : {}),
        }])
      } else {
        setMessages(prev => [...prev, { role: 'assistant', content: j.error || 'Une erreur est survenue — réessayez ou ouvrez un ticket.' }])
      }
    } catch {
      setMessages(prev => [...prev, { role: 'assistant', content: 'Erreur réseau — vérifiez votre connexion.' }])
    } finally {
      setSending(false)
    }
  }

  // ── Confirmation / annulation d'une action sensible proposée par l'agent ──
  // Rien n'est exécuté avant le clic sur « Confirmer » ; le serveur revalide
  // alors forfait, rôle, école et données, puis journalise l'action.
  const [confirmingIndex, setConfirmingIndex] = useState<number | null>(null)

  async function confirmAction(index: number) {
    const target = messages[index]
    if (!target?.proposal || target.status !== 'pending' || confirmingIndex !== null) return
    setConfirmingIndex(index)
    try {
      const res = await authFetch('/api/support/agent', {
        method: 'POST',
        body: JSON.stringify({ confirmAction: { kind: target.proposal.kind, params: target.proposal.params } }),
      })
      const j = await res.json()
      if (j.data?.quota) setAccess(j.data.quota as Access)
      if (res.ok && j.data?.executed) {
        const ex = j.data.executed as { ok: boolean; summary: string; details: string[] }
        const result = { ok: !!ex.ok, summary: ex.summary || '', details: Array.isArray(ex.details) ? ex.details : [] }
        setMessages(prev => prev.map((m, i) => i === index
          ? { ...m, status: result.ok ? 'confirmed' as const : 'failed' as const, result }
          : m))
        if (result.ok) toast.success(result.summary || 'Action exécutée')
        else toast.error(result.summary || 'Action refusée ou échouée')
      } else {
        const errMsg = j.error || 'L’action n’a pas pu être exécutée.'
        setMessages(prev => prev.map((m, i) => i === index
          ? { ...m, status: 'failed' as const, result: { ok: false, summary: errMsg, details: [] } }
          : m))
        toast.error(errMsg)
        if (j.code === 'AGENT_MODE_LOCKED' && j.data?.quota) setAccess(j.data.quota as Access)
      }
    } catch {
      toast.error('Erreur réseau — l’action n’a pas été exécutée.')
    } finally {
      setConfirmingIndex(null)
    }
  }

  function cancelAction(index: number) {
    if (confirmingIndex !== null) return
    setMessages(prev => prev.map((m, i) => i === index && m.status === 'pending'
      ? { ...m, status: 'cancelled' as const }
      : m))
  }

  // Rapport de bug : la description (champ en cours ou dernier message client)
  // + toute la conversation partent en ticket TECHNIQUE prioritaire, notifié
  // en temps réel à l'équipe. Anti-spam côté serveur (3/heure).
  const [reporting, setReporting] = useState(false)
  async function reportBug() {
    if (sending || reporting) return
    const desc = input.trim() || [...messages].reverse().find(m => m.role === 'user')?.content || ''
    if (!desc) {
      toast.error('Décrivez d’abord le problème (message ou question ci-dessus), puis cliquez « Signaler un bug ».')
      return
    }
    setReporting(true)
    try {
      const res = await authFetch('/api/support/agent', {
        method: 'POST',
        body: JSON.stringify({ message: desc, history: messages.slice(-10), reportBug: true, mode }),
      })
      const j = await res.json()
      if (j.data?.quota) setAccess(j.data.quota as Access)
      if (res.ok && j.data?.bugTicketRef) {
        setInput('')
        setMessages(prev => [...prev, {
          role: 'assistant',
          content: `Rapport envoyé (${j.data.bugTicketRef}) — merci ! Notre équipe examine le problème et vous recontactera. En attendant, je reste disponible pour vos autres questions.`,
        }])
        toast.success(`Bug signalé : ${j.data.bugTicketRef}`)
      } else {
        toast.error(j.error || j.data?.error || 'Envoi impossible — ouvrez un ticket.')
      }
    } catch {
      toast.error('Erreur réseau — réessayez.')
    } finally {
      setReporting(false)
    }
  }

  const composer = (
    <div
      className="w-full rounded-[26px] border px-4 pt-3.5 pb-3 transition focus-within:shadow-[0_10px_30px_-18px_oklch(55%_0.12_175)]"
      style={{ borderColor: 'oklch(90% 0.01 175)', background: 'oklch(98.5% 0.004 175)' }}
    >
      <textarea
        value={input}
        onChange={e => setInput(e.target.value)}
        onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send() } }}
        placeholder={mode === 'agent'
          ? 'Décrivez le problème à résoudre (écran, message d’erreur, classe ou élève concerné)…'
          : 'Posez votre question à l’Agent Kelasi 360…'}
        rows={Math.min(4, Math.max(1, input.split('\n').length))}
        className="w-full bg-transparent text-sm sm:text-[15px] leading-relaxed outline-none resize-none placeholder:opacity-70"
        style={{ color: TEXT_PRIMARY }}
      />
      <div className="flex items-center gap-2 mt-2">
        <button
          type="button"
          onClick={reportBug} disabled={sending || reporting}
          className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-full text-xs font-semibold border transition hover:opacity-85 disabled:opacity-40"
          style={{ borderColor: 'oklch(90% 0.01 175)', color: TEXT_MUTED_LUXE, background: 'white' }}
          title="Envoyer un rapport de bug à l'équipe (avec la conversation)"
        >
          <Bug size={14} />
          <span>{reporting ? 'Envoi…' : 'Signaler un bug'}</span>
        </button>
        {hasChat && (
          <button
            type="button"
            onClick={() => { setMessages([]); setInput('') }}
            disabled={sending}
            className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-full text-xs font-semibold border transition hover:opacity-85 disabled:opacity-40"
            style={{ borderColor: 'oklch(90% 0.01 175)', color: TEXT_MUTED_LUXE, background: 'white' }}
            title="Effacer la conversation et revenir à l'accueil"
          >
            <RotateCcw size={13} />
            <span className="hidden sm:inline">Nouvelle conversation</span>
          </button>
        )}
        <span className="flex-1" />
        <button
          type="button"
          onClick={send} disabled={sending || !input.trim()}
          className="shrink-0 grid place-items-center w-10 h-10 rounded-full transition disabled:opacity-40"
          style={{ background: input.trim() && !sending ? GOLD : 'oklch(90% 0.01 175)' }}
          aria-label="Envoyer au agent"
        >
          <ArrowUp size={18} color={input.trim() && !sending ? '#0a0f0d' : 'oklch(58% 0.01 175)'} />
        </button>
      </div>
    </div>
  )

  const agentLocked = access != null && !access.agentModeAllowed
  const quotaLabel = !access
    ? null
    : access.agentDaily == null
      ? 'Questions illimitées'
      : `${access.usedToday}/${access.agentDaily} questions aujourd’hui`

  return (
    <div className="rounded-3xl border overflow-hidden flex flex-col" style={{ borderColor: 'oklch(92% 0.01 175)', background: 'white', height: 'calc(100vh - 220px)', minHeight: 460 }}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 px-3 sm:px-4 py-2.5 border-b" style={{ borderColor: 'oklch(93% 0.01 175)' }}>
        <div className="flex items-center gap-2.5 min-w-0">
          <BrandLogo height={30} variant="full" />
          <div className="min-w-0 hidden sm:block">
            <p className="text-sm font-bold leading-tight" style={{ color: TEXT_PRIMARY }}>Agent Kelasi 360</p>
            <p className="text-[11px] truncate" style={{ color: TEXT_MUTED_LUXE }}>
              {mode === 'agent'
                ? 'Analyse du compte + documentation complète · forfaits Enterprise & Corporate'
                : 'Réponses immédiates sur la plateforme · 24/7'}
            </p>
          </div>
        </div>
        <span className="flex-1" />
        {quotaLabel && (
          <span className="text-[11px] font-medium whitespace-nowrap" style={{ color: TEXT_MUTED_LUXE }} title="Questions Agent IA restantes aujourd’hui">
            {quotaLabel}
          </span>
        )}
        <div role="tablist" aria-label="Mode de l’Agent IA" className="inline-flex items-center p-0.5 rounded-full border" style={{ borderColor: 'oklch(90% 0.01 175)', background: 'oklch(98.5% 0.004 175)' }}>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'chat'}
            onClick={() => switchMode('chat')}
            className="inline-flex items-center gap-1.5 h-7 px-3 rounded-full text-[11px] font-bold transition"
            style={mode === 'chat'
              ? { background: GOLD, color: '#0a0f0d' }
              : { color: TEXT_MUTED_LUXE }}
          >
            <MessageSquare size={12} />
            Chat
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'agent'}
            onClick={() => switchMode('agent')}
            className="inline-flex items-center gap-1.5 h-7 px-3 rounded-full text-[11px] font-bold transition"
            style={mode === 'agent'
              ? { background: GOLD, color: '#0a0f0d' }
              : { color: TEXT_MUTED_LUXE }}
            title={agentLocked ? 'Mode Agent — réservé aux forfaits Enterprise et Corporate' : 'Mode Agent — résolution de problèmes avancée'}
          >
            {mode === 'agent' ? <ShieldCheck size={12} /> : <Sparkles size={12} />}
            Agent
            {agentLocked && <Lock size={10} />}
          </button>
        </div>
      </div>

      {!hasChat ? (
        <div className="flex-1 flex flex-col items-center justify-center px-4 py-8 overflow-y-auto">
          <div className="w-full max-w-2xl flex flex-col items-center text-center">
            <BrandLogo height={72} className="mb-5" />
            <h2 className="text-xl sm:text-[26px] font-extrabold tracking-tight leading-tight" style={{ color: TEXT_PRIMARY }}>
              {mode === 'agent' ? 'Décrivez le problème, je le règle avec vous.' : 'Je suis prêt quand vous l’êtes.'}
            </h2>
            <p className="text-xs sm:text-sm mt-2 mb-3 max-w-lg" style={{ color: TEXT_MUTED_LUXE }}>
              {mode === 'agent'
                ? 'Mode Agent : j’analyse le compte de votre école (forfait, effectifs, année active, abonnement) et la documentation complète pour établir un diagnostic et des étapes précises.'
                : 'Élèves, notes, paiements, passage de classe, espace corporate — posez votre question, l’Agent Kelasi 360 vous répond immédiatement.'}
            </p>
            {mode === 'agent' && (
              <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold mb-5 px-2.5 py-1 rounded-full" style={{ background: 'oklch(97% 0.03 65)', color: 'oklch(50% 0.12 65)' }}>
                <ShieldCheck size={12} /> Résolution avancée — forfaits Enterprise &amp; Corporate
              </p>
            )}
            {mode === 'chat' && <span className="mb-3" />}
            {composer}
            <p className="text-[11px] mt-3" style={{ color: TEXT_MUTED_LUXE }}>
              Réponses générées par IA · vérifiez les informations sensibles
            </p>
          </div>
        </div>
      ) : (
        <>
          <div ref={scrollRef} className="flex-1 overflow-y-auto px-4 py-5">
            <div className="max-w-2xl mx-auto space-y-4">
              {messages.map((m, i) => (
                <div key={i} className={`flex gap-2.5 ${m.role === 'user' ? 'flex-row-reverse' : ''}`}>
                  <span className="shrink-0 grid place-items-center w-7 h-7 rounded-lg mt-0.5 overflow-hidden"
                    style={m.role === 'user' ? { background: 'oklch(93% 0.01 175)' } : { background: 'white', border: '1px solid oklch(93% 0.01 175)' }}>
                    {m.role === 'user' ? <User size={14} style={{ color: TEXT_MUTED_LUXE }} /> : <BrandLogo height={20} variant="mark" />}
                  </span>
                  <div className={`max-w-[85%] sm:max-w-[78%] flex flex-col gap-2 ${m.role === 'user' ? 'items-end' : 'items-start'}`}>
                    {!!m.content && (
                      <div className={`px-4 py-2.5 rounded-2xl text-[13px] sm:text-sm leading-relaxed whitespace-pre-wrap ${m.role === 'user' ? 'rounded-tr-sm' : 'rounded-tl-sm'}`}
                        style={m.role === 'user' ? { background: 'oklch(95% 0.05 65)', color: 'oklch(25% 0.05 65)' } : { color: TEXT_PRIMARY }}>
                        {m.content}
                      </div>
                    )}
                    {m.proposal && (
                      <div
                        className="w-full rounded-2xl border px-4 py-3 text-[13px]"
                        style={{
                          borderColor: m.status === 'confirmed' ? 'oklch(85% 0.08 155)' : m.status === 'failed' ? 'oklch(85% 0.08 25)' : 'oklch(85% 0.1 75)',
                          background: m.status === 'confirmed' ? 'oklch(97.5% 0.03 155)' : m.status === 'cancelled' ? 'oklch(98.5% 0.004 175)' : 'oklch(99% 0.015 80)',
                        }}
                      >
                        <div className="flex items-center gap-1.5 font-bold mb-1" style={{ color: TEXT_PRIMARY }}>
                          <ShieldCheck size={14} style={{ color: GOLD }} />
                          {m.proposal.label}
                        </div>
                        <p className="mb-1.5" style={{ color: TEXT_MUTED_LUXE }}>{m.proposal.summary}</p>
                        {m.proposal.details?.length > 0 && (
                          <ul className="space-y-0.5 mb-1 list-disc pl-4" style={{ color: TEXT_PRIMARY }}>
                            {m.proposal.details.map((d, di) => <li key={di}>{d}</li>)}
                          </ul>
                        )}
                        {m.status === 'pending' && (
                          <div className="flex flex-wrap gap-2 mt-2.5">
                            <button
                              type="button"
                              onClick={() => confirmAction(i)}
                              disabled={confirmingIndex !== null}
                              className="inline-flex items-center gap-1.5 h-8 px-3.5 rounded-full text-xs font-bold transition hover:opacity-85 disabled:opacity-50"
                              style={{ background: GOLD, color: '#0a0f0d' }}
                            >
                              <CheckCircle2 size={13} />
                              {confirmingIndex === i ? 'Exécution…' : m.proposal.confirmLabel}
                            </button>
                            <button
                              type="button"
                              onClick={() => cancelAction(i)}
                              disabled={confirmingIndex !== null}
                              className="inline-flex items-center gap-1.5 h-8 px-3.5 rounded-full text-xs font-semibold border transition hover:opacity-85 disabled:opacity-50"
                              style={{ borderColor: 'oklch(88% 0.01 175)', color: TEXT_MUTED_LUXE, background: 'white' }}
                            >
                              <XCircle size={13} />
                              Annuler
                            </button>
                          </div>
                        )}
                        {m.status === 'cancelled' && (
                          <p className="mt-1.5 text-[11px] font-semibold" style={{ color: TEXT_MUTED_LUXE }}>
                            Action annulée — rien n’a été modifié.
                          </p>
                        )}
                        {m.result && (
                          <div
                            className="mt-2 rounded-xl px-3 py-2 text-[12px]"
                            style={{
                              background: m.result.ok ? 'oklch(96% 0.04 155)' : 'oklch(96% 0.03 25)',
                              color: m.result.ok ? 'oklch(38% 0.09 155)' : DANGER,
                            }}
                          >
                            <p className="font-bold flex items-center gap-1.5">
                              {m.result.ok ? <CheckCircle2 size={13} /> : <XCircle size={13} />}
                              {m.result.ok ? 'Action exécutée' : 'Action refusée ou échouée'}
                            </p>
                            {!!m.result.summary && <p className="mt-0.5">{m.result.summary}</p>}
                            {m.result.details?.length > 0 && (
                              <ul className="mt-1 space-y-0.5 list-disc pl-4">
                                {m.result.details.map((d, di) => <li key={di}>{d}</li>)}
                              </ul>
                            )}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              ))}
              {sending && (
                <div className="flex gap-2.5">
                  <span className="shrink-0 grid place-items-center w-7 h-7 rounded-lg mt-0.5 overflow-hidden" style={{ background: 'white', border: '1px solid oklch(93% 0.01 175)' }}>
                    <BrandLogo height={20} variant="mark" />
                  </span>
                  <div className="px-4 py-3 flex items-center gap-1">
                    <CircleDot size={10} className="animate-bounce" style={{ color: GOLD }} />
                    <CircleDot size={10} className="animate-bounce [animation-delay:120ms]" style={{ color: GOLD }} />
                    <CircleDot size={10} className="animate-bounce [animation-delay:240ms]" style={{ color: GOLD }} />
                  </div>
                </div>
              )}
            </div>
          </div>
          <div className="px-3 pb-3 sm:px-4 sm:pb-4">
            <div className="max-w-2xl mx-auto">{composer}</div>
          </div>
        </>
      )}
    </div>
  )
}

// ─── Fil d'un ticket ────────────────────────────────────────────────────────
function TicketThread({ ticketId, canHandle, onBack }: { ticketId: string; canHandle: boolean; onBack: () => void }) {
  const [ticket, setTicket] = useState<TicketDetail | null>(null)
  const [loading, setLoading] = useState(true)
  const [reply, setReply] = useState('')
  const [sending, setSending] = useState(false)
  const scrollRef = useRef<HTMLDivElement>(null)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const res = await authFetch(`/api/support/tickets/${ticketId}`)
      const j = await res.json()
      if (res.ok && j.data) setTicket(j.data)
      else toast.error(j.error || 'Ticket introuvable')
    } catch { toast.error('Erreur réseau') } finally { setLoading(false) }
  }, [ticketId])

  useEffect(() => { load() }, [load])
  useEffect(() => { scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight }) }, [ticket?.messages.length])

  async function sendReply() {
    const text = reply.trim()
    if (!text || sending) return
    setSending(true)
    try {
      const res = await authFetch(`/api/support/tickets/${ticketId}`, { method: 'POST', body: JSON.stringify({ body: text }) })
      const j = await res.json()
      if (res.ok) { setReply(''); toast.success('Réponse envoyée'); await load() }
      else toast.error(j.error || 'Envoi impossible')
    } catch { toast.error('Erreur réseau') } finally { setSending(false) }
  }

  async function patch(data: Record<string, string>) {
    try {
      const res = await authFetch(`/api/support/tickets/${ticketId}`, { method: 'PATCH', body: JSON.stringify(data) })
      const j = await res.json()
      if (res.ok) { toast.success('Ticket mis à jour'); await load() }
      else toast.error(j.error || 'Mise à jour impossible')
    } catch { toast.error('Erreur réseau') }
  }

  if (loading && !ticket) return <div className="h-64 rounded-2xl animate-pulse" style={{ background: 'oklch(95% 0.01 175)' }} />
  if (!ticket) return null

  return (
    <div className="rounded-2xl border overflow-hidden flex flex-col" style={{ borderColor: 'oklch(92% 0.01 175)', background: 'white', height: 'calc(100vh - 220px)', minHeight: 420 }}>
      <div className="px-4 py-3 border-b" style={{ borderColor: 'oklch(93% 0.01 175)' }}>
        <div className="flex items-center gap-2">
          <button onClick={onBack} className="grid place-items-center w-8 h-8 rounded-lg hover:bg-[oklch(95%_0.01_175)] transition" aria-label="Retour">
            <ChevronLeft size={17} style={{ color: TEXT_MUTED_LUXE }} />
          </button>
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-mono font-bold" style={{ color: GOLD }}>{ticket.ref}</p>
            <p className="text-sm font-bold truncate" style={{ color: TEXT_PRIMARY }}>{ticket.subject}</p>
          </div>
          <StatusPill status={ticket.status} />
          <PriorityPill priority={ticket.priority} />
        </div>
        {(ticket.corporate || ticket.school) && (
          <p className="text-[11px] mt-1.5 ml-10" style={{ color: TEXT_MUTED_LUXE }}>
            {ticket.corporate ? `Entreprise : ${ticket.corporate.name}` : ''}
            {ticket.corporate && ticket.school ? ' · ' : ''}
            {ticket.school ? `École : ${ticket.school.name}` : ''}
            {' · '}par {ticket.createdBy.name}
          </p>
        )}
        {canHandle && (
          <div className="flex flex-wrap gap-2 mt-3 ml-10">
            <AppSelect value={ticket.status} onChange={v => patch({ status: v })} options={STATUSES} className="w-36" triggerClassName="text-xs" />
            <AppSelect value={ticket.priority} onChange={v => patch({ priority: v })} options={PRIORITIES} className="w-32" triggerClassName="text-xs" />
          </div>
        )}
      </div>
      <div ref={scrollRef} className="flex-1 overflow-y-auto px-4 py-4 space-y-3" style={{ maxHeight: 'calc(100% - 140px)' }}>
        {ticket.messages.map(m => {
          const mine = m.author.id === ticket.createdBy.id
          const isSupport = m.authorRole === 'SUPPORT'
          const isAgent = m.authorRole === 'AGENT'
          return (
            <div key={m.id} className={`flex gap-2.5 ${mine ? 'flex-row-reverse' : ''}`}>
              <span className="shrink-0 grid place-items-center w-7 h-7 rounded-lg mt-0.5" style={isSupport ? { background: 'oklch(95% 0.04 145)' } : isAgent ? { background: 'oklch(95% 0.05 65)' } : { background: 'oklch(93% 0.01 175)' }}>
                {isAgent ? <Bot size={14} style={{ color: GOLD }} /> : isSupport ? <Headset size={14} style={{ color: SUCCESS }} /> : <User size={14} style={{ color: TEXT_MUTED_LUXE }} />}
              </span>
              <div className={`max-w-[85%] sm:max-w-[75%] ${mine ? 'text-right' : ''}`}>
                <p className="text-[10px] font-semibold mb-1" style={{ color: TEXT_MUTED_LUXE }}>
                  {m.author.name} · {m.authorRole === 'SUPPORT' ? 'Support Kelasi 360' : m.authorRole === 'AGENT' ? 'Agent IA' : 'Client'} · {formatDate(m.createdAt)}
                </p>
                <div className={`inline-block text-left px-3.5 py-2.5 rounded-2xl text-[13px] leading-relaxed whitespace-pre-wrap ${mine ? 'rounded-tr-sm' : 'rounded-tl-sm'}`}
                  style={isSupport ? { background: 'oklch(95% 0.04 145)', color: TEXT_PRIMARY } : { background: 'oklch(96% 0.008 175)', color: TEXT_PRIMARY }}>
                  {m.body}
                </div>
              </div>
            </div>
          )
        })}
      </div>
      <div className="p-3 border-t flex gap-2" style={{ borderColor: 'oklch(93% 0.01 175)' }}>
        <input
          value={reply} onChange={e => setReply(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendReply() } }}
          placeholder={canHandle ? 'Répondre en tant que support…' : 'Écrire au support…'}
          className="flex-1 px-4 py-2.5 rounded-xl text-sm outline-none border focus:border-[oklch(72%_0.15_65)] transition"
          style={{ borderColor: 'oklch(90% 0.01 175)', color: TEXT_PRIMARY, background: 'oklch(98% 0.005 175)' }}
        />
        <button onClick={sendReply} disabled={sending || !reply.trim()} className="px-4 rounded-xl grid place-items-center transition disabled:opacity-40" style={{ background: GOLD }} aria-label="Envoyer la réponse">
          <Send size={16} color="#0a0f0d" />
        </button>
      </div>
    </div>
  )
}

// ─── Vue principale ─────────────────────────────────────────────────────────
export default function SupportView() {
  const { userRole, userData } = useEduGestStore()
  const canHandle = userRole === 'SUPPORT_AGENT' || userRole === 'SUPER_ADMIN_GLOBAL'
  const [tab, setTab] = useState<'tickets' | 'agent'>('tickets')
  const [tickets, setTickets] = useState<TicketItem[]>([])
  const [loading, setLoading] = useState(true)
  const [statusFilter, setStatusFilter] = useState('')
  const [priorityFilter, setPriorityFilter] = useState('')
  const [search, setSearch] = useState('')
  const [openTicketId, setOpenTicketId] = useState<string | null>(null)
  const [showForm, setShowForm] = useState(false)
  const [form, setForm] = useState({ subject: '', category: 'GENERAL', priority: 'NORMAL', body: '' })
  const [creating, setCreating] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const res = await authFetch('/api/support/tickets')
      const j = await res.json()
      if (res.ok) setTickets(j.data || [])
      else toast.error(j.error || 'Chargement impossible')
    } catch { toast.error('Erreur réseau') } finally { setLoading(false) }
  }, [])

  useEffect(() => { load() }, [load])

  // ── Réception de la file en temps quasi-réel ───────────────────────────────
  // • rafraîchissement automatique toutes les 30 s (cadence notifications)
  // • rafraîchissement au retour sur l'onglet
  // • ouverture directe d'un ticket via l'événement émis par la cloche de
  //   notifications (clic sur « Nouveau ticket … ») ou via le lien ?ticket=<id>
  useEffect(() => {
    const interval = setInterval(load, 30000)
    const onFocus = () => load()
    const openTicket = (e: Event) => {
      const id = (e as CustomEvent).detail?.id
      if (typeof id === 'string' && id) setOpenTicketId(id)
    }
    window.addEventListener('focus', onFocus)
    window.addEventListener('edugest:open-ticket', openTicket)
    return () => {
      clearInterval(interval)
      window.removeEventListener('focus', onFocus)
      window.removeEventListener('edugest:open-ticket', openTicket)
    }
  }, [load])

  // Lien profond /support?ticket=<id> (partage, notification native desktop).
  useEffect(() => {
    try {
      const t = new URLSearchParams(window.location.search).get('ticket')
      if (t) setOpenTicketId(t)
    } catch { /* ignore */ }
  }, [])

  const filtered = useMemo(() => tickets.filter(t =>
    (!statusFilter || t.status === statusFilter) &&
    (!priorityFilter || t.priority === priorityFilter) &&
    (!search.trim() || t.subject.toLowerCase().includes(search.toLowerCase()) || t.ref.toLowerCase().includes(search.toLowerCase()))
  ), [tickets, statusFilter, priorityFilter, search])

  const openCount = tickets.filter(t => t.status === 'OPEN').length

  async function createTicket() {
    if (form.subject.trim().length < 4 || form.body.trim().length < 5) {
      toast.error('Complétez le sujet (4+ caractères) et la description (5+ caractères)')
      return
    }
    setCreating(true)
    try {
      const res = await authFetch('/api/support/tickets', { method: 'POST', body: JSON.stringify(form) })
      const j = await res.json()
      if (res.ok) {
        toast.success(`Ticket ${j.data.ref} créé — accusé de réception envoyé`)
        setShowForm(false)
        setForm({ subject: '', category: 'GENERAL', priority: 'NORMAL', body: '' })
        await load()
      } else toast.error(j.error || 'Création impossible')
    } catch { toast.error('Erreur réseau') } finally { setCreating(false) }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tighter edu-heading-display" style={{ color: TEXT_PRIMARY }}>Support client</h1>
          <p className="text-sm mt-0.5" style={{ color: TEXT_MUTED_LUXE }}>
            {canHandle ? `File complète — ${openCount} ticket(s) à traiter` : 'Tickets avec notre équipe + Agent IA disponible 24/7'}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button onClick={() => setTab('tickets')} className={`px-4 py-2 rounded-xl text-sm font-semibold transition ${tab === 'tickets' ? 'shadow-sm' : 'hover:opacity-80'}`}
            style={tab === 'tickets' ? { background: GOLD, color: '#0a0f0d' } : { background: 'oklch(95% 0.01 175)', color: TEXT_MUTED_LUXE }}>
            <TicketIcon size={15} className="inline mr-1.5 -mt-0.5" />Tickets
          </button>
          <button onClick={() => setTab('agent')} className={`px-4 py-2 rounded-xl text-sm font-semibold transition ${tab === 'agent' ? 'shadow-sm' : 'hover:opacity-80'}`}
            style={tab === 'agent' ? { background: GOLD, color: '#0a0f0d' } : { background: 'oklch(95% 0.01 175)', color: TEXT_MUTED_LUXE }}>
            <Bot size={15} className="inline mr-1.5 -mt-0.5" />Agent IA
          </button>
        </div>
      </div>

      {tab === 'agent' ? <AgentChatPanel /> : openTicketId ? (
        <TicketThread ticketId={openTicketId} canHandle={canHandle} onBack={() => { setOpenTicketId(null); load() }} />
      ) : (
        <>
          {showForm && (
            <div className="rounded-2xl border p-5 space-y-3" style={{ borderColor: 'oklch(90% 0.01 175)', background: 'white' }}>
              <h3 className="text-sm font-bold flex items-center gap-2" style={{ color: TEXT_PRIMARY }}>
                <Plus size={15} className="text-[oklch(72%_0.15_65)]" />Nouveau ticket
              </h3>
              <input value={form.subject} onChange={e => setForm(f => ({ ...f, subject: e.target.value }))} placeholder="Sujet de la demande"
                className="w-full px-4 py-2.5 rounded-xl text-sm outline-none border focus:border-[oklch(72%_0.15_65)] transition"
                style={{ borderColor: 'oklch(90% 0.01 175)', color: TEXT_PRIMARY }} />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <AppSelect value={form.category} onChange={v => setForm(f => ({ ...f, category: v }))} options={CATEGORIES} className="w-full" />
                <AppSelect value={form.priority} onChange={v => setForm(f => ({ ...f, priority: v }))} options={PRIORITIES} className="w-full" />
              </div>
              <textarea value={form.body} onChange={e => setForm(f => ({ ...f, body: e.target.value }))} placeholder="Décrivez votre demande en détail…" rows={4}
                className="w-full px-4 py-2.5 rounded-xl text-sm outline-none border focus:border-[oklch(72%_0.15_65)] transition resize-none"
                style={{ borderColor: 'oklch(90% 0.01 175)', color: TEXT_PRIMARY }} />
              <div className="flex gap-2 justify-end">
                <button onClick={() => setShowForm(false)} className="px-4 py-2 rounded-xl text-sm font-semibold" style={{ background: 'oklch(95% 0.01 175)', color: TEXT_MUTED_LUXE }}>Annuler</button>
                <button onClick={createTicket} disabled={creating} className="px-5 py-2 rounded-xl text-sm font-bold transition disabled:opacity-50" style={{ background: GOLD, color: '#0a0f0d' }}>
                  {creating ? 'Envoi…' : 'Créer le ticket'}
                </button>
              </div>
            </div>
          )}

          <div className="flex flex-col sm:flex-row flex-wrap gap-2 sm:items-center">
            <div className="relative flex-1 min-w-0">
              <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2" style={{ color: TEXT_MUTED_LUXE }} />
              <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Rechercher (réf. ou sujet)…"
                className="w-full pl-10 pr-4 py-2.5 rounded-xl text-sm outline-none border focus:border-[oklch(72%_0.15_65)] transition"
                style={{ borderColor: 'oklch(90% 0.01 175)', color: TEXT_PRIMARY }} />
            </div>
            {canHandle && (
              <>
                <AppSelect value={statusFilter} onChange={setStatusFilter} options={[{ value: '', label: 'Tous les statuts' }, ...STATUSES]} className="w-full sm:w-40" />
                <AppSelect value={priorityFilter} onChange={setPriorityFilter} options={[{ value: '', label: 'Toutes priorités' }, ...PRIORITIES]} className="w-full sm:w-40" />
              </>
            )}
            <button onClick={() => setShowForm(v => !v)} className="w-full sm:w-auto px-4 py-2.5 rounded-xl text-sm font-bold whitespace-nowrap transition" style={{ background: GOLD, color: '#0a0f0d' }}>
              <Plus size={15} className="inline mr-1 -mt-0.5" />{showForm ? 'Fermer' : 'Nouveau ticket'}
            </button>
            <button onClick={load} className="min-h-11 px-3 py-2.5 rounded-xl grid place-items-center transition hover:opacity-80" style={{ background: 'oklch(95% 0.01 175)' }} aria-label="Rafraîchir">
              <RefreshCw size={15} style={{ color: TEXT_MUTED_LUXE }} />
            </button>
          </div>

          {loading ? (
            <div className="space-y-2">{[...Array(4)].map((_, i) => <div key={i} className="h-16 rounded-xl animate-pulse" style={{ background: 'oklch(95% 0.01 175)' }} />)}</div>
          ) : filtered.length === 0 ? (
            <div className="rounded-2xl border p-10 text-center" style={{ borderColor: 'oklch(90% 0.01 175)' }}>
              <MessageSquare size={32} className="mx-auto mb-3" style={{ color: GOLD }} />
              <p className="font-semibold" style={{ color: TEXT_PRIMARY }}>Aucun ticket</p>
              <p className="text-sm mt-1" style={{ color: TEXT_MUTED_LUXE }}>Ouvrez un ticket pour une demande à notre équipe, ou interrogez l&apos;Agent IA pour une réponse immédiate.</p>
            </div>
          ) : (
            <div className="rounded-2xl border overflow-hidden" style={{ borderColor: 'oklch(92% 0.01 175)', background: 'white' }}>
              <div className="max-h-[60vh] overflow-y-auto divide-y" style={{ borderColor: 'oklch(94% 0.005 175)' }}>
                {filtered.map(t => (
                  <button key={t.id} onClick={() => setOpenTicketId(t.id)}
                    className="w-full text-left px-4 py-3.5 hover:bg-[oklch(98%_0.005_175)] transition flex items-center gap-3">
                    <span className="shrink-0 grid place-items-center w-9 h-9 rounded-xl" style={{ background: 'oklch(95% 0.05 65)' }}>
                      <TicketIcon size={15} style={{ color: GOLD }} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="text-[10px] font-mono font-bold" style={{ color: GOLD }}>{t.ref}</span>
                        <StatusPill status={t.status} />
                        <PriorityPill priority={t.priority} />
                      </div>
                      <p className="text-sm font-semibold truncate mt-0.5" style={{ color: TEXT_PRIMARY }}>{t.subject}</p>
                      <p className="text-[11px] truncate" style={{ color: TEXT_MUTED_LUXE }}>
                        {categoryLabel(t.category)} · {t.corporate ? t.corporate.name : t.school ? t.school.name : t.createdBy.name} · {formatDate(t.createdAt)}
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  )
}
