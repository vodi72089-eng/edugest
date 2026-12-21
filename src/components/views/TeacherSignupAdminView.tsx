'use client'

import { useState, useEffect, useCallback } from 'react'
import { useEduGestStore, authFetch, getActiveSchoolId } from '@/lib/store'
import { TEXT_MUTED_LUXE, GOLD } from '@/lib/constants'
import { Plus, QrCode, Copy, Download, Ban, Loader2, CheckCircle2, XCircle, UserRound, Phone, Mail, Users, GraduationCap, Star, Clock, KeyRound, Eye, EyeOff } from 'lucide-react'
import { toast } from 'sonner'
import QRCode from 'qrcode'
import AppSelect from '@/components/ui/AppSelect'

// Inscription des professeurs : l'admin génère un lien/QR, le professeur
// s'inscrit lui-même (formulaire pas à pas) et l'admin valide la demande.
// Le mot de passe choisi par le professeur n'est jamais visible ici.

interface InviteItem {
  id: string; token: string; label: string | null; expiresAt: string;
  maxUses: number; uses: number; isActive: boolean; createdAt: string;
}
interface SignupItem {
  id: string; inviteId: string; name: string; phone: string; email: string | null;
  photoUrl: string | null; classIds: string | null; newClasses: string | null;
  subjectNames: string | null; isTitulaire: boolean; status: string; createdAt: string;
  // Mot de passe choisi par le professeur : l'admin de l'école peut le voir
  // (l'architecture et les comptes sont chez lui). Null après décision.
  plainPassword: string | null
}

const DURATIONS = [
  { value: '24', label: '24 heures' },
  { value: '168', label: '7 jours' },
  { value: '720', label: '30 jours' },
  { value: '8760', label: '1 an' },
]

function parseList(raw: string | null): string[] {
  if (!raw) return []
  try { const v = JSON.parse(raw); return Array.isArray(v) ? v.map(String) : [] } catch { return [] }
}

export default function TeacherSignupAdminView() {
  const { userRole } = useEduGestStore()
  const activeSchoolId = useEduGestStore((s) => s.activeSchoolId)
  const schoolId = userRole === 'SUPER_ADMIN_GLOBAL' ? (activeSchoolId || '') : getActiveSchoolId()

  const [invites, setInvites] = useState<InviteItem[]>([])
  const [requests, setRequests] = useState<SignupItem[]>([])
  const [loading, setLoading] = useState(true)
  const [creating, setCreating] = useState(false)
  const [label, setLabel] = useState('')
  const [hours, setHours] = useState('168')
  const [maxUses, setMaxUses] = useState('10')
  const [qrUrls, setQrUrls] = useState<Record<string, string>>({})
  const [reviewing, setReviewing] = useState<string | null>(null)
  const [shownPw, setShownPw] = useState<Record<string, boolean>>({})

  const load = useCallback(async () => {
    if (!schoolId) { setLoading(false); return }
    setLoading(true)
    try {
      const r = await authFetch(`/api/teacher-invites?schoolId=${encodeURIComponent(schoolId)}`)
      const j = await r.json()
      if (!r.ok) throw new Error(j.error || 'Chargement impossible')
      setInvites(j.data?.invites || [])
      setRequests(j.data?.requests || [])
    } catch (e) {
      toast.error((e as Error).message)
    } finally {
      setLoading(false)
    }
  }, [schoolId])

  useEffect(() => { load() }, [load])

  function signupUrl(token: string): string {
    const base = typeof window !== 'undefined' ? window.location.origin : ''
    return `${base}/teacher-signup?token=${encodeURIComponent(token)}`
  }

  async function showQr(invite: InviteItem) {
    if (qrUrls[invite.id]) { setQrUrls(prev => { const c = { ...prev }; delete c[invite.id]; return c }); return }
    try {
      const url = await QRCode.toDataURL(signupUrl(invite.token), { width: 512, margin: 2, errorCorrectionLevel: 'M' })
      setQrUrls(prev => ({ ...prev, [invite.id]: url }))
    } catch { toast.error('QR impossible à générer') }
  }

  async function createInvite() {
    if (!schoolId) return
    setCreating(true)
    try {
      const r = await authFetch(`/api/teacher-invites?schoolId=${encodeURIComponent(schoolId)}`, {
        method: 'POST',
        body: JSON.stringify({ label, hours: parseInt(hours), maxUses: parseInt(maxUses) }),
      })
      const j = await r.json()
      if (!r.ok) throw new Error(j.error || 'Création impossible')
      toast.success('Lien d’inscription créé')
      setLabel('')
      load()
    } catch (e) {
      toast.error((e as Error).message)
    } finally {
      setCreating(false)
    }
  }

  async function revoke(invite: InviteItem) {
    try {
      const r = await authFetch(`/api/teacher-invites?id=${encodeURIComponent(invite.id)}&schoolId=${encodeURIComponent(schoolId)}`, { method: 'DELETE' })
      const j = await r.json()
      if (!r.ok) throw new Error(j.error || 'Révocation impossible')
      toast.success('Lien révoqué')
      load()
    } catch (e) {
      toast.error((e as Error).message)
    }
  }

  async function review(req: SignupItem, decision: 'APPROVE' | 'REJECT') {
    setReviewing(req.id)
    try {
      const r = await authFetch(`/api/teacher-invites/requests/${encodeURIComponent(req.id)}`, {
        method: 'PATCH',
        body: JSON.stringify({ decision }),
      })
      const j = await r.json()
      if (!r.ok) throw new Error(j.error || 'Action impossible')
      toast.success(decision === 'APPROVE' ? 'Professeur approuvé et compte créé' : 'Demande refusée')
      load()
    } catch (e) {
      toast.error((e as Error).message)
    } finally {
      setReviewing(null)
    }
  }

  const pending = requests.filter(r => r.status === 'PENDING')
  const treated = requests.filter(r => r.status !== 'PENDING')

  return (
    <div className="p-4 sm:p-6 space-y-6 max-w-5xl mx-auto">
      <div>
        <h1 className="text-xl font-bold" style={{ color: '#1a1a1a' }}>Inscription des professeurs</h1>
        <p className="text-sm mt-1" style={{ color: TEXT_MUTED_LUXE }}>
          Partagez un lien ou un QR code : le professeur crée sa demande lui-même, puis vous validez.
        </p>
      </div>

      {/* Génération du lien */}
      <div className="rounded-2xl border p-4" style={{ borderColor: 'oklch(90% 0.01 175)', background: 'white' }}>
        <div className="flex flex-col sm:flex-row gap-3 sm:items-end">
          <div className="flex-1">
            <label className="text-xs font-medium mb-1 block" style={{ color: TEXT_MUTED_LUXE }}>Libellé (optionnel)</label>
            <input value={label} onChange={e => setLabel(e.target.value)} placeholder="Ex : Rentrée 2026" className="w-full px-3 py-2.5 border rounded-xl text-sm outline-none" style={{ borderColor: 'oklch(90% 0.01 175)' }} />
          </div>
          <div className="w-full sm:w-36">
            <label className="text-xs font-medium mb-1 block" style={{ color: TEXT_MUTED_LUXE }}>Validité</label>
            <AppSelect value={hours} onChange={setHours} options={DURATIONS} />
          </div>
          <div className="w-full sm:w-28">
            <label className="text-xs font-medium mb-1 block" style={{ color: TEXT_MUTED_LUXE }}>Places</label>
            <input type="number" min={1} value={maxUses} onChange={e => setMaxUses(e.target.value)} className="w-full px-3 py-2.5 border rounded-xl text-sm outline-none" style={{ borderColor: 'oklch(90% 0.01 175)' }} />
          </div>
          <button onClick={createInvite} disabled={creating || !schoolId} className="px-4 py-2.5 rounded-xl text-sm font-semibold text-white inline-flex items-center justify-center gap-2 disabled:opacity-50" style={{ background: GOLD }}>
            {creating ? <Loader2 size={15} className="animate-spin" /> : <Plus size={15} />} Générer
          </button>
        </div>
      </div>

      {/* Liens actifs */}
      <div className="rounded-2xl border overflow-hidden" style={{ borderColor: 'oklch(90% 0.01 175)', background: 'white' }}>
        <div className="px-4 py-3 border-b text-sm font-semibold" style={{ borderColor: 'oklch(94% 0.01 175)' }}>Liens d’inscription</div>
        {loading && <div className="p-4 text-sm flex items-center gap-2" style={{ color: TEXT_MUTED_LUXE }}><Loader2 size={14} className="animate-spin" /> Chargement…</div>}
        {!loading && invites.length === 0 && <div className="p-4 text-sm" style={{ color: TEXT_MUTED_LUXE }}>Aucun lien pour l’instant.</div>}
        {invites.map(inv => {
          const expired = new Date(inv.expiresAt).getTime() < Date.now()
          const full = inv.uses >= inv.maxUses
          const usable = inv.isActive && !expired && !full
          return (
            <div key={inv.id} className="px-4 py-3 border-b last:border-0 space-y-2" style={{ borderColor: 'oklch(96% 0.01 175)' }}>
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <span className="font-medium">{inv.label || 'Lien sans libellé'}</span>
                <span className={`text-[11px] px-2 py-0.5 rounded-full ${usable ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-600'}`}>
                  {!inv.isActive ? 'révoqué' : expired ? 'expiré' : full ? 'complet' : 'actif'}
                </span>
                <span className="text-[11px] inline-flex items-center gap-1" style={{ color: TEXT_MUTED_LUXE }}><Users size={11} /> {inv.uses}/{inv.maxUses}</span>
                <span className="text-[11px] inline-flex items-center gap-1" style={{ color: TEXT_MUTED_LUXE }}><Clock size={11} /> {new Date(inv.expiresAt).toLocaleDateString('fr-FR')}</span>
                <div className="ml-auto flex items-center gap-1.5">
                  <button onClick={() => { navigator.clipboard?.writeText(signupUrl(inv.token)); toast.success('Lien copié') }} className="p-1.5 rounded-lg hover:bg-gray-100" title="Copier le lien"><Copy size={14} /></button>
                  <button onClick={() => showQr(inv)} className="p-1.5 rounded-lg hover:bg-gray-100" title="QR code"><QrCode size={14} /></button>
                  {inv.isActive && <button onClick={() => revoke(inv)} className="p-1.5 rounded-lg hover:bg-red-50 text-red-500" title="Révoquer"><Ban size={14} /></button>}
                </div>
              </div>
              {qrUrls[inv.id] && (
                <div className="flex items-start gap-3 p-2 rounded-xl bg-[oklch(98%_0.01_80)]">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={qrUrls[inv.id]} alt="QR d’inscription" width={140} height={140} />
                  <div className="text-[11px] break-all flex-1" style={{ color: TEXT_MUTED_LUXE }}>
                    {signupUrl(inv.token)}
                    <a href={qrUrls[inv.id]} download={`qr-prof-${inv.id}.png`} className="mt-2 flex items-center gap-1 font-semibold" style={{ color: GOLD }}><Download size={12} /> Télécharger le QR</a>
                  </div>
                </div>
              )}
            </div>
          )
        })}
      </div>

      {/* Demandes */}
      <div className="rounded-2xl border overflow-hidden" style={{ borderColor: 'oklch(90% 0.01 175)', background: 'white' }}>
        <div className="px-4 py-3 border-b text-sm font-semibold flex items-center gap-2" style={{ borderColor: 'oklch(94% 0.01 175)' }}>
          Demandes des professeurs
          {pending.length > 0 && <span className="text-[11px] px-2 py-0.5 rounded-full bg-amber-100 text-amber-700">{pending.length} en attente</span>}
        </div>
        {pending.length === 0 && <div className="p-4 text-sm" style={{ color: TEXT_MUTED_LUXE }}>Aucune demande en attente.</div>}
        {pending.map(req => (
          <div key={req.id} className="px-4 py-4 border-b last:border-0 space-y-3" style={{ borderColor: 'oklch(96% 0.01 175)' }}>
            <div className="flex items-start gap-3">
              <div className="w-11 h-11 rounded-full overflow-hidden bg-gray-100 flex items-center justify-center shrink-0">
                {req.photoUrl
                  // eslint-disable-next-line @next/next/no-img-element
                  ? <img src={req.photoUrl} alt="" className="w-full h-full object-cover" />
                  : <UserRound size={18} className="text-gray-400" />}
              </div>
              <div className="min-w-0 flex-1">
                <div className="font-semibold text-sm flex items-center gap-2 flex-wrap">
                  {req.name}
                  {req.isTitulaire && <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-50 text-amber-700 inline-flex items-center gap-1"><Star size={9} /> Titulaire</span>}
                </div>
                <div className="text-[12px] flex flex-wrap gap-x-3 gap-y-0.5 mt-0.5" style={{ color: TEXT_MUTED_LUXE }}>
                  <span className="inline-flex items-center gap-1"><Phone size={11} /> {req.phone}</span>
                  {req.email && <span className="inline-flex items-center gap-1"><Mail size={11} /> {req.email}</span>}
                </div>
              </div>
            </div>
            <div className="text-[12px] space-y-1" style={{ color: TEXT_MUTED_LUXE }}>
              <div className="flex items-start gap-1.5"><GraduationCap size={12} className="mt-0.5 shrink-0" /> Cours : <span style={{ color: '#1a1a1a' }}>{parseList(req.subjectNames).join(', ') || '—'}</span></div>
              <div className="flex items-start gap-1.5"><Users size={12} className="mt-0.5 shrink-0" /> Classes : <span style={{ color: '#1a1a1a' }}>{parseList(req.classIds).length} existante(s){parseList(req.newClasses).length ? ` + ${parseList(req.newClasses).length} à créer` : ''}</span></div>
            </div>
            {req.plainPassword && (
              <div className="flex items-center gap-2 text-[12px] rounded-xl px-3 py-2 bg-[oklch(97%_0.01_80)]">
                <KeyRound size={12} className="shrink-0" style={{ color: GOLD }} />
                <span style={{ color: TEXT_MUTED_LUXE }}>Mot de passe :</span>
                <code className="font-mono font-semibold" style={{ color: '#1a1a1a' }}>{shownPw[req.id] ? req.plainPassword : '••••••••'}</code>
                <button onClick={() => setShownPw(p => ({ ...p, [req.id]: !p[req.id] }))} className="ml-auto p-1 rounded hover:bg-gray-200" title={shownPw[req.id] ? 'Masquer' : 'Afficher'}>
                  {shownPw[req.id] ? <EyeOff size={13} /> : <Eye size={13} />}
                </button>
                <button onClick={() => { navigator.clipboard?.writeText(req.plainPassword!); toast.success('Mot de passe copié') }} className="p-1 rounded hover:bg-gray-200" title="Copier"><Copy size={13} /></button>
              </div>
            )}
            <div className="flex gap-2">
              <button onClick={() => review(req, 'APPROVE')} disabled={reviewing === req.id} className="flex-1 py-2 rounded-xl text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 inline-flex items-center justify-center gap-1.5">
                {reviewing === req.id ? <Loader2 size={14} className="animate-spin" /> : <CheckCircle2 size={14} />} Approuver
              </button>
              <button onClick={() => review(req, 'REJECT')} disabled={reviewing === req.id} className="flex-1 py-2 rounded-xl text-sm font-semibold text-red-600 border border-red-200 hover:bg-red-50 disabled:opacity-50 inline-flex items-center justify-center gap-1.5">
                <XCircle size={14} /> Refuser
              </button>
            </div>
          </div>
        ))}
        {treated.length > 0 && (
          <div className="px-4 py-3 text-[12px] space-y-1" style={{ color: TEXT_MUTED_LUXE }}>
            {treated.slice(0, 10).map(r => (
              <div key={r.id} className="flex items-center gap-2">
                <span className={r.status === 'APPROVED' ? 'text-emerald-600' : 'text-red-500'}>●</span>
                {r.name} — {r.status === 'APPROVED' ? 'approuvé' : 'refusé'}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
