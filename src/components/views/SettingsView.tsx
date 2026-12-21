'use client'

import { useState, useEffect, useRef, useCallback } from 'react'
import { useEduGestStore, authFetch, getActiveSchoolId, isDesktopApp } from '@/lib/store'
import type { SchoolData } from '@/lib/types'
import { GOLD, TEXT_PRIMARY, TEXT_MUTED_LUXE, ACCENT, GOLD_SOFT, SUCCESS, DANGER } from '@/lib/constants'
import { getInitials } from '@/lib/helpers'
import { compressImage } from '@/lib/image-compress'
import { Building2, MapPin, FileText, Save, Star, MessageCircle, Trash2, Camera, ImagePlus, Plus, Edit, X, GraduationCap, Monitor, Smartphone, LogOut, Tablet, Globe, Fingerprint, Palette, HardDriveDownload, LifeBuoy, RefreshCw, WifiOff, CheckCircle2, AlertTriangle } from 'lucide-react'
import PersonalizationView from './PersonalizationView'
import HelpView from './HelpView'
import { toast } from 'sonner'
import {
  activateAutoSync, clearSyncConfig, readSyncConfig, readSyncLast,
  runAutoSync, fetchSyncStatus, readSyncHistory, DEFAULT_PLATFORM_URL,
  type SyncAutoConfig, type SyncLastResult, type SyncStatusResult,
} from '@/lib/sync-auto'
import { detectDevice, formatDeviceTitle, formatDeviceSummary, isLoopbackIp } from '@/lib/detect-device'
import CurrentDeviceInfo from '@/components/CurrentDeviceInfo'
import AppSelect from '@/components/ui/AppSelect'
import { EDUCATIONAL_SYSTEMS_LIST } from '@/lib/educational-systems'
import { getTierLimits } from '@/lib/subscription'
import type { SchoolPhotoData } from '@/lib/types'

/* ⚙️ Synchronisation automatique vers Neon (exe uniquement) ─────────
   Activation UNIQUE (mot de passe jamais stocké) → jeton lié à l'école.
   MODE HORS-LIGNE : tout reste enregistré localement dans SQLite ; une
   sonde locale (10 s) compte les modifications en attente et l'envoi part
   automatiquement dès que le réseau répond (ainsi qu'à chaque retour
   réseau). INTERFACE DE STATUT : modifications en attente par type,
   extraits des dernières modifications, dernier envoi, historique.
   Insert + mise à jour « dernière écriture gagne » côté Neon ;
   les suppressions locales ne sont jamais propagées. */
function syncRelTime(isoStr: string): string {
  const t = new Date(isoStr).getTime();
  if (!isFinite(t)) return '';
  const diff = Date.now() - t;
  if (diff < 60_000) return "à l'instant";
  if (diff < 3_600_000) return `il y a ${Math.max(1, Math.floor(diff / 60_000))} min`;
  if (diff < 86_400_000) return `il y a ${Math.floor(diff / 3_600_000)} h`;
  return new Date(isoStr).toLocaleDateString('fr-FR');
}

function SyncNeonSection() {
  const [cfg, setCfg] = useState<SyncAutoConfig | null>(() => readSyncConfig());
  const [issuerUrl, setIssuerUrl] = useState(DEFAULT_PLATFORM_URL);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [working, setWorking] = useState(false);
  const [error, setError] = useState('');
  const [last, setLast] = useState<SyncLastResult | null>(() => readSyncLast());
  const [status, setStatus] = useState<SyncStatusResult | null>(null);
  const [history, setHistory] = useState<SyncLastResult[]>(() => readSyncHistory());
  const [online, setOnline] = useState(() => (typeof navigator === 'undefined' ? true : navigator.onLine));

  const refresh = useCallback(async () => {
    setStatus(await fetchSyncStatus());
    setHistory(readSyncHistory());
    setLast(readSyncLast());
  }, []);

  useEffect(() => {
    if (!cfg) return;
    void refresh();
    const iv = window.setInterval(() => { if (!document.hidden) void refresh(); }, 10000);
    const onFocus = () => { void refresh(); };
    const onNet = () => setOnline(typeof navigator === 'undefined' ? true : navigator.onLine);
    window.addEventListener('focus', onFocus);
    window.addEventListener('online', onNet);
    window.addEventListener('offline', onNet);
    return () => {
      window.clearInterval(iv);
      window.removeEventListener('focus', onFocus);
      window.removeEventListener('online', onNet);
      window.removeEventListener('offline', onNet);
    };
  }, [cfg, refresh]);

  async function handleActivate() {
    setError('');
    if (!email.trim() || !password) {
      setError('Indiquez votre email et votre mot de passe.');
      return;
    }
    setWorking(true);
    try {
      const c = await activateAutoSync(issuerUrl, email, password);
      setCfg(c);
      setPassword('');
      toast.success(`Synchronisation activée pour ${c.neonSchoolName || 'votre école'}`);
      void refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Activation impossible');
    } finally {
      setWorking(false);
    }
  }

  async function handleManual() {
    setError('');
    setWorking(true);
    try {
      const out = await runAutoSync();
      if (out.ok) {
        toast.success(out.message);
      } else {
        setError(out.message);
      }
    } finally {
      setLast(readSyncLast());
      setWorking(false);
      void refresh();
    }
  }

  function handleDisable() {
    clearSyncConfig();
    setCfg(null);
    setLast(null);
    setStatus(null);
    setHistory([]);
    toast.success('Synchronisation automatique désactivée');
  }

  const pendingTotal = status?.pendingTotal ?? 0;
  const lastFailed = last?.ok === false;
  const state = !online
    ? {
        icon: <WifiOff size={15} aria-hidden="true" />,
        title: 'Hors ligne',
        text: "Aucune connexion : vos modifications sont enregistrées localement et partiront automatiquement au retour du réseau.",
        bg: 'rgba(180,83,9,0.08)', border: 'rgba(180,83,9,0.35)', fg: '#b45309',
      }
    : pendingTotal > 0
      ? {
          icon: <RefreshCw size={15} aria-hidden="true" />,
          title: `${pendingTotal} modification${pendingTotal > 1 ? 's' : ''} en attente d'envoi`,
          text: "L'application envoie ces modifications automatiquement (toutes les 10 secondes environ).",
          bg: 'rgba(37,99,235,0.08)', border: 'rgba(37,99,235,0.3)', fg: '#1d4ed8',
        }
      : lastFailed
        ? {
            icon: <AlertTriangle size={15} aria-hidden="true" />,
            title: 'Dernier envoi en échec',
            text: last?.message || "La plateforme n'a pas répondu. La prochaine tentative partira automatiquement.",
            bg: 'rgba(186,26,26,0.08)', border: 'rgba(186,26,26,0.35)', fg: '#b91c1c',
          }
        : {
            icon: <CheckCircle2 size={15} aria-hidden="true" />,
            title: 'À jour',
            text: last
              ? `Toutes vos modifications ont été envoyées ${syncRelTime(last.at)}.`
              : 'Toutes vos modifications sont envoyées.',
            bg: 'rgba(60,145,100,0.1)', border: 'rgba(60,145,100,0.35)', fg: '#2f7d4f',
          };

  const chips: { label: string; n: number }[] = status ? [
    { label: 'Élèves', n: status.pending.students },
    { label: 'Notes', n: status.pending.grades },
    { label: 'Paiements', n: status.pending.paymentRecords },
    { label: 'Frais', n: status.pending.schoolFees },
    { label: 'Classes', n: status.pending.classes },
    { label: 'Communications', n: status.pending.communications || 0 },
    { label: 'Comptes', n: status.pending.fullAdded.users },
    { label: 'Matières', n: status.pending.fullAdded.subjects },
    { label: 'Années', n: status.pending.fullAdded.schoolYears },
  ].filter(c => c.n > 0) : [];

  return (
    <div className="rounded-2xl p-5 mb-6 border" style={{ borderColor: 'rgba(60,145,100,0.35)', background: 'linear-gradient(135deg, rgba(60,145,100,0.08), rgba(60,145,100,0.02))' }}>
      <div className="flex items-start gap-3.5 mb-4">
        <div className="w-10 h-10 rounded-xl grid place-items-center shrink-0" style={{ background: 'rgba(60,145,100,0.12)' }}>
          <RefreshCw size={18} style={{ color: SUCCESS }} aria-hidden="true" />
        </div>
        <div>
          <p className="font-bold text-[15px]" style={{ color: TEXT_PRIMARY }}>Synchronisation avec la plateforme</p>
          <p className="text-[12.5px] leading-relaxed mt-0.5" style={{ color: TEXT_MUTED_LUXE }}>
            {cfg
              ? `Active pour ${cfg.neonSchoolName || 'votre école'} : vous pouvez travailler hors ligne, les modifications partent seules dès que le réseau revient.`
              : "Mode hors-ligne : travaillez normalement sans internet. Une fois la synchronisation activée, vos modifications sont envoyées automatiquement dès que la connexion revient, et vous voyez ici leur état d'envoi."}
          </p>
        </div>
      </div>
      {!cfg ? (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-3">
            <div>
              <label className="text-xs font-medium block mb-1" style={{ color: TEXT_MUTED_LUXE }}>Adresse de la plateforme</label>
              <input value={issuerUrl} onChange={e => setIssuerUrl(e.target.value)} placeholder="https://." className="w-full rounded-xl px-3 py-2 text-sm outline-none bg-white" style={{ border: '1px solid oklch(88% 0.06 75)', color: TEXT_PRIMARY }} />
            </div>
            <div>
              <label className="text-xs font-medium block mb-1" style={{ color: TEXT_MUTED_LUXE }}>Email (compte plateforme)</label>
              <input type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="admin@ecole.cd" className="w-full rounded-xl px-3 py-2 text-sm outline-none bg-white" style={{ border: '1px solid oklch(88% 0.06 75)', color: TEXT_PRIMARY }} />
            </div>
            <div>
              <label className="text-xs font-medium block mb-1" style={{ color: TEXT_MUTED_LUXE }}>Mot de passe (demandé une seule fois)</label>
              <input type="password" value={password} onChange={e => setPassword(e.target.value)} placeholder="" className="w-full rounded-xl px-3 py-2 text-sm outline-none bg-white" style={{ border: '1px solid oklch(88% 0.06 75)', color: TEXT_PRIMARY }} />
            </div>
          </div>
          {error && (
            <div className="rounded-xl px-4 py-3 text-[13px] mb-3" style={{ background: 'rgba(186,26,26,0.08)', border: '1px solid rgba(186,26,26,0.35)', color: '#b91c1c' }}>{error}</div>
          )}
          <button
            onClick={handleActivate}
            disabled={working}
            className="px-5 py-2.5 rounded-xl text-[13px] font-semibold text-white transition disabled:opacity-50"
            style={{ background: 'linear-gradient(135deg, #2f7d4f, #3c9164)' }}
          >
            {working ? 'Activation…' : 'Activer la synchronisation'}
          </button>
        </>
      ) : (
        <>
          {/* ?? Bandeau d'état (en ligne / hors ligne / en attente / échec) */}
          <div className="rounded-xl px-4 py-3 mb-3 flex items-start gap-2.5" style={{ background: state.bg, border: `1px solid ${state.border}` }}>
            <span style={{ color: state.fg, marginTop: 1 }}>{state.icon}</span>
            <div>
              <p className="font-semibold text-[13px]" style={{ color: state.fg }}>{state.title}</p>
              <p className="text-[12px] leading-relaxed" style={{ color: TEXT_MUTED_LUXE }}>{state.text}</p>
            </div>
          </div>

          {/* ?? Détail par type + dernières modifications ?????????????? */}
          {chips.length > 0 && (
            <div className="flex gap-2 flex-wrap mb-3">
              {chips.map(c => (
                <span key={c.label} className="text-[12px] font-semibold px-2.5 py-1 rounded-full" style={{ background: 'rgba(37,99,235,0.1)', color: '#1d4ed8', border: '1px solid rgba(37,99,235,0.25)' }}>
                  {c.label} : {c.n}
                </span>
              ))}
            </div>
          )}
          {status && status.samples.length > 0 && (
            <div className="rounded-xl px-4 py-3 mb-3" style={{ background: 'rgba(255,255,255,0.6)', border: '1px solid oklch(92% 0.04 75)' }}>
              <p className="text-[12px] font-semibold mb-1.5" style={{ color: TEXT_PRIMARY }}>Dernières modifications en attente</p>
              <ul className="space-y-1">
                {status.samples.slice(0, 6).map((s, i) => (
                  <li key={i} className="flex items-center justify-between gap-3 text-[12px]">
                    <span style={{ color: TEXT_PRIMARY }}>
                      <span className="font-semibold" style={{ color: TEXT_MUTED_LUXE }}>{s.type} · </span>
                      {s.label}
                    </span>
                    <span className="shrink-0" style={{ color: TEXT_MUTED_LUXE }}>{syncRelTime(s.at)}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {error && (
            <div className="rounded-xl px-4 py-3 text-[13px] mb-3" style={{ background: 'rgba(186,26,26,0.08)', border: '1px solid rgba(186,26,26,0.35)', color: '#b91c1c' }}>{error}</div>
          )}

          {/* ?? Actions ????????????????????????????????????????????????? */}
          <div className="flex gap-2 flex-wrap mb-3">
            {/* « Envoyer maintenant » ne s'affiche QUE s'il y a quelque chose
                en attente (crée hors ligne ou pas encore remonté), en cas
                d'échec, ou si l'état est inconnu — sinon le bandeau « À jour »
                suffit. La boucle automatique envoie de toute façon tout seul. */}
            {(pendingTotal > 0 || !status || lastFailed) && (
              <button
                onClick={handleManual}
                disabled={working}
                className="px-5 py-2.5 rounded-xl text-[13px] font-semibold text-white transition disabled:opacity-50"
                style={{ background: 'linear-gradient(135deg, #2f7d4f, #3c9164)' }}
              >
                {working ? 'Envoi en cours…' : online ? 'Envoyer maintenant' : 'Hors ligne - réessayer'}
              </button>
            )}
            <button
              onClick={handleDisable}
              className="px-5 py-2.5 rounded-xl text-[13px] font-semibold transition"
              style={{ border: '1px solid oklch(88% 0.06 75)', color: TEXT_MUTED_LUXE }}
            >
              Désactiver
            </button>
          </div>

          {/* ?? Historique des envois ???????????????????????????????????? */}
          {history.length > 0 && (
            <div className="rounded-xl px-4 py-3" style={{ background: 'rgba(255,255,255,0.5)', border: '1px solid oklch(92% 0.04 75)' }}>
              <p className="text-[12px] font-semibold mb-1.5" style={{ color: TEXT_PRIMARY }}>Historique des envois</p>
              <ul className="space-y-1">
                {history.slice(0, 5).map((h, i) => (
                  <li key={i} className="flex items-center justify-between gap-3 text-[12px]">
                    <span style={{ color: h.ok ? TEXT_PRIMARY : '#b91c1c' }}>
                      {h.ok ? '✓' : '✗'} {h.message}
                    </span>
                    <span className="shrink-0" style={{ color: TEXT_MUTED_LUXE }}>{new Date(h.at).toLocaleString('fr-FR')}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </>
      )}
    </div>
  );
}

export default function SettingsView() {
  const { userRole, userData, setCurrentView } = useEduGestStore()

  // ── Defense-in-depth role guard ────────────────────────────────────────
  // Paramètres école : réservés à SUPER_ADMIN_GLOBAL et SCHOOL_ADMIN
  // (personnalisation). Le secrétaire et les DIRECTION_* n'y ont plus
  // AUCUN accès — décision produit, le menu ne leur est plus non plus
  // affiché, et l'API refuse leurs demandes de changement.
  const personalizationOnly = userRole === 'SCHOOL_ADMIN'
  const canManageSchool = userRole === 'SUPER_ADMIN_GLOBAL' || personalizationOnly
  if (!canManageSchool) {
    return (
      <div className="max-w-md mx-auto mt-16 text-center">
        <div className="w-16 h-16 rounded-full grid place-items-center mx-auto mb-4" style={{ background: GOLD_SOFT }}>
          <Building2 size={28} style={{ color: GOLD }} />
        </div>
        <h2 className="text-xl font-bold mb-2" style={{ color: TEXT_PRIMARY }}>Accès restreint</h2>
        <p className="text-sm mb-6" style={{ color: TEXT_MUTED_LUXE }}>
          Seuls les administrateurs peuvent accéder aux paramètres de l&apos;école.
          Vous pouvez consulter et modifier votre profil personnel.
        </p>
        <button onClick={() => setCurrentView('profile')} className="edu-gold-cta px-6 py-2.5 rounded-xl text-sm font-semibold">
          Aller à mon profil
        </button>
      </div>
    )
  }

  return <SettingsViewInner />
}

function SettingsViewInner() {
  const { userData, userRole, setCurrentView } = useEduGestStore()
  // SCHOOL_ADMIN : uniquement l'onglet Personnalisation (intègre l'ancienne
  // vue « Personnalisation » — demande utilisateur)
  const personalizationOnly = userRole === 'SCHOOL_ADMIN'
  const canPersonalize = userRole === 'SUPER_ADMIN_GLOBAL' || userRole === 'SCHOOL_ADMIN'
  // Modération des avis : réservée aux rôles disposant de « comments:approve »
  // (SCHOOL_ADMIN + super admin). Évite un 403 systématique + une carte
  // trompeuse « Aucun commentaire en attente » pour secrétaire / direction.
  const canModerateComments = userRole === 'SUPER_ADMIN_GLOBAL' || userRole === 'SCHOOL_ADMIN'
  const [school, setSchool] = useState<SchoolData | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [uploadingLogo, setUploadingLogo] = useState(false)
  const [uploadingCover, setUploadingCover] = useState(false)
  const [comments, setComments] = useState<{ id: string; authorName: string; rating: number; comment: string; isApproved: boolean; createdAt: string }[]>([])
  const logoInputRef = useRef<HTMLInputElement | null>(null)
  const coverInputRef = useRef<HTMLInputElement | null>(null)
  const [activeTab, setActiveTab] = useState<'info' | 'fees' | 'devices' | 'personalization' | 'aide'>(personalizationOnly ? 'personalization' : 'info')
  const [fees, setFees] = useState<any[]>([])
  const [classes, setClasses] = useState<any[]>([])
  // Galerie photo publique (page vitrique) — onglet Personnalisation.
  const [photos, setPhotos] = useState<SchoolPhotoData[]>([])
  const [captions, setCaptions] = useState<Record<string, string>>({})
  const [photoTier, setPhotoTier] = useState('FREEMIUM')
  const [uploadingPhoto, setUploadingPhoto] = useState(false)
  const [deletingPhotoId, setDeletingPhotoId] = useState<string | null>(null)
  const [savingCaptionId, setSavingCaptionId] = useState<string | null>(null)
  const photoInputRef = useRef<HTMLInputElement | null>(null)
  const [showFeeModal, setShowFeeModal] = useState(false)
  const [feeForm, setFeeForm] = useState({ name: '', amount: '', currency: 'CDF', trimester: 'T1', classId: '', tranches: [] as { name: string; amount: string; isOptional: boolean }[] })
  const [editingFee, setEditingFee] = useState<any>(null)
  const [selectedFeeClass, setSelectedFeeClass] = useState<string | null>(null)

  // Form fields
  const [name, setName] = useState('')
  const [shortName, setShortName] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [address, setAddress] = useState('')
  const [city, setCity] = useState('')
  const [province, setProvince] = useState('')
  const [country, setCountry] = useState('')
  const [description, setDescription] = useState('')
  const [history, setHistory] = useState('')
  const [mission, setMission] = useState('')
  const [establishmentYear, setEstablishmentYear] = useState('')
  const [schoolType, setSchoolType] = useState('MIXTE')
  const [schoolCategory, setSchoolCategory] = useState('PRIVEE')
  // Système éducatif + niveau : modifiables par l'admin d'école
  // (SCHOOL_ADMIN_EDITABLE dans PUT /api/schools/[id]). Un changement
  // réaligne les classes de l'année active côté serveur.
  const [educationalSystem, setEducationalSystem] = useState('RDC')
  const [schoolLevel, setSchoolLevel] = useState('')
  const [maxStudents, setMaxStudents] = useState('')
  const [logoUrl, setLogoUrl] = useState('')
  const [coverUrl, setCoverUrl] = useState('')

  const [sessions, setSessions] = useState<any[]>([])
  const [loadingSessions, setLoadingSessions] = useState(false)
  const [revokingSid, setRevokingSid] = useState<string | null>(null)
  const [revokingAll, setRevokingAll] = useState(false)
  const [pendingApprovals, setPendingApprovals] = useState<any[]>([])
  // Enregistrement direct (PUT) : super admin partout + admin d'école sur SA
  // propre école (miroir de la règle `isSchoolAdminSelf` de PUT /api/schools/[id]).
  // Les autres rôles passent par le flux d'approbation.
  const isAdmin = userRole === 'SUPER_ADMIN_GLOBAL' ||
    (userRole === 'SCHOOL_ADMIN' && !!userData?.schoolId && userData.schoolId === getActiveSchoolId())

  function loadSessions() {
    setLoadingSessions(true)
    authFetch('/api/sessions')
      .then(r => r.json())
      .then(j => { setSessions(j.data || []); setLoadingSessions(false) })
      .catch(() => setLoadingSessions(false))
  }

  useEffect(() => {
    if (activeTab === 'devices') loadSessions()
  }, [activeTab])

  async function handleRevokeSession(sid: string) {
    setRevokingSid(sid)
    try {
      const res = await authFetch(`/api/sessions/revoke`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sid }),
      })
      if (res.ok) {
        setSessions(prev => prev.filter(s => s.sid !== sid))
        toast.success('Appareil déconnecté')
      } else toast.error('Erreur lors de la déconnexion')
    } catch { toast.error('Erreur réseau') }
    finally { setRevokingSid(null) }
  }

  async function handleRevokeAll() {
    setRevokingAll(true)
    try {
      const res = await authFetch('/api/sessions/revoke-all', { method: 'POST' })
      if (res.ok) {
        setSessions(prev => prev.filter(s => !s.isCurrent))
        toast.success('Tous les autres appareils déconnectés')
      } else toast.error('Erreur lors de la déconnexion')
    } catch { toast.error('Erreur réseau') }
    finally { setRevokingAll(false) }
  }

  useEffect(() => {
    if (getActiveSchoolId()) {
      authFetch(`/api/schools/${getActiveSchoolId()}`)
        .then(r => r.json())
        .then(j => {
          const s = j.data
          if (s) {
            setSchool(s)
            setName(s.name || '')
            setShortName(s.shortName || '')
            setEmail(s.email || '')
            setPhone(s.phone || '')
            setAddress(s.address || '')
            setCity(s.city || '')
            setProvince(s.province || '')
            setCountry(s.country || '')
            setDescription(s.description || '')
            setHistory(s.history || '')
            setMission(s.mission || '')
            setEstablishmentYear(s.establishmentYear ? String(s.establishmentYear) : '')
            setSchoolType(s.schoolType || 'MIXTE')
            setSchoolCategory(s.schoolCategory || 'PRIVEE')
            setEducationalSystem(s.educationalSystem || 'RDC')
            setSchoolLevel(s.schoolLevel || '')
            setMaxStudents(String(s.maxStudents || 100))
            setLogoUrl(s.logo || '')
            setCoverUrl(s.coverImage || '')
            setPhotos(s.schoolPhotos || [])
            setCaptions(Object.fromEntries((s.schoolPhotos || []).map((p: SchoolPhotoData) => [p.id, p.caption || ''])))
            setPhotoTier(s.subscriptionTier || 'FREEMIUM')
          }
          setLoading(false)
        })
        .catch(() => setLoading(false))
      // Fetch pending comments (modérateurs uniquement — sinon 403)
      if (canModerateComments) {
        authFetch(`/api/school-comments?schoolId=${getActiveSchoolId()}&approved=false`)
          .then(r => r.json())
          .then(j => setComments(j.data || []))
          .catch(() => {})
      }
      // Fetch pending settings approvals (approvers : admin école + super admin)
      if (userRole === 'SUPER_ADMIN_GLOBAL' || userRole === 'SCHOOL_ADMIN') {
        authFetch(`/api/settings-approval?status=PENDING`)
          .then(r => r.json())
          .then(j => setPendingApprovals(j.data || []))
          .catch(() => {})
      }
    } else {
      // Pas d'école de contexte (ex. SUPER_ADMIN_GLOBAL en vue plateforme) :
      // on sort du « Chargement... » — la vue s'affiche (onglet Aide, sessions,
      // sections plateforme) avec les formulaires d'école vides.
      setLoading(false)
    }
  }, [getActiveSchoolId()])

  useEffect(() => {
    if (getActiveSchoolId()) {
      // res.ok + .catch : sans eux, un 403/500 (ou une coupure réseau) laissait
      // la grille tarifaire et la liste des classes VIDES, sans aucun message —
      // l'utilisateur croyait que l'école n'avait aucun frais configuré.
      authFetch(`/api/school-fees?schoolId=${getActiveSchoolId()}`)
        .then(r => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
        .then(j => setFees(j.data || []))
        .catch(() => { setFees([]); toast.error('Impossible de charger les frais scolaires') })
      authFetch(`/api/classes?schoolId=${getActiveSchoolId()}`)
        .then(r => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
        .then(j => setClasses(j.data || []))
        .catch(() => { setClasses([]); toast.error('Impossible de charger la liste des classes') })
    }
  }, [getActiveSchoolId()])

  async function handleSave() {
    if (!getActiveSchoolId()) return
    setSaving(true)
    try {
      if (!isAdmin) {
        // Non-admin: create approval request instead of saving directly
        const changeData = {
          name, shortName, email, phone, address, city, province, country,
          description, history, mission,
          establishmentYear: establishmentYear ? parseInt(establishmentYear) : null,
          schoolType, schoolCategory,
          maxStudents: parseInt(maxStudents) || 100,
          educationalSystem, schoolLevel: schoolLevel || null,
        }
        const currentData = school ? {
          name: school.name, shortName: school.shortName, email: school.email, phone: school.phone,
          address: school.address, city: school.city, province: school.province, country: school.country,
          description: school.description, history: school.history, mission: school.mission,
          establishmentYear: school.establishmentYear, schoolType: school.schoolType,
          schoolCategory: school.schoolCategory, maxStudents: school.maxStudents,
          educationalSystem: school.educationalSystem, schoolLevel: school.schoolLevel,
        } : null
        const res = await authFetch('/api/settings-approval', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ changeType: 'school_info', changeData, currentData }),
        })
        if (res.ok) {
          toast.success('Demande d\'approbation envoyée à l\'administrateur')
        } else {
          toast.error('Erreur lors de l\'envoi')
        }
      } else {
        // Admin: save directly
        const res = await authFetch(`/api/schools/${getActiveSchoolId()}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name, shortName, email, phone, address, city, province, country,
            description, history, mission,
            establishmentYear: establishmentYear ? parseInt(establishmentYear) : null,
            schoolType, schoolCategory,
            maxStudents: parseInt(maxStudents) || 100,
            educationalSystem, schoolLevel: schoolLevel || null,
          }),
        })
        if (res.ok) {
          const j = await res.json()
          setSchool(j.data)
          toast.success('Paramètres mis à jour avec succès !')
        } else {
          const j = await res.json().catch(() => ({}))
          toast.error(j.error || 'Erreur lors de la mise à jour')
        }
      }
    } catch {
      toast.error('Erreur de connexion')
    }
    setSaving(false)
  }

  // ── Galerie photo publique ─────────────────────────────────────────────
  // Limite forfait (getTierLimits().maxPhotos) vérifiée côté client (blocage
  // immédiat) ET côté serveur (POST /api/school-photos → 403 au-delà).
  const maxPhotos = getTierLimits(photoTier).maxPhotos
  const photoLimitReached = photos.length >= maxPhotos

  async function handlePhotoUpload(file: File) {
    const schoolId = getActiveSchoolId()
    if (!schoolId) return
    if (photoLimitReached) {
      toast.error(`Limite du forfait atteinte (${maxPhotos} photo${maxPhotos > 1 ? 's' : ''} maximum) — passez à l'offre supérieure`)
      return
    }
    if (!file.type.startsWith('image/')) { toast.error('Format non supporté. Utilisez une image (PNG, JPEG, WebP…)'); return }
    if (file.size > 10 * 1024 * 1024) { toast.error('Image trop lourde (max 10 Mo)'); return }
    setUploadingPhoto(true)
    try {
      const uploadFile = await compressImage(file)
      const formData = new FormData()
      formData.append('file', uploadFile)
      const upRes = await authFetch('/api/upload', { method: 'POST', body: formData })
      const upJson = await upRes.json().catch(() => ({}))
      if (!upRes.ok || !upJson.url) { toast.error(upJson.error || "Envoi de l'image impossible"); return }
      const res = await authFetch('/api/school-photos', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ schoolId, url: upJson.url }),
      })
      const j = await res.json().catch(() => ({}))
      if (res.ok) {
        const created = j.data as SchoolPhotoData
        setPhotos((prev) => [created, ...prev])
        setCaptions((prev) => ({ ...prev, [created.id]: created.caption || '' }))
        toast.success('Photo ajoutée à la galerie')
      } else {
        toast.error(j.error || "Erreur lors de l'ajout")
      }
    } catch {
      toast.error('Erreur réseau')
    } finally {
      setUploadingPhoto(false)
    }
  }

  async function handleDeletePhoto(id: string) {
    if (!window.confirm('Supprimer cette photo ?')) return
    setDeletingPhotoId(id)
    try {
      const res = await authFetch(`/api/school-photos/${id}`, { method: 'DELETE' })
      if (res.ok) {
        setPhotos((prev) => prev.filter((p) => p.id !== id))
        setCaptions((prev) => {
          const next = { ...prev }
          delete next[id]
          return next
        })
        toast.success('Photo supprimée')
      } else {
        const j = await res.json().catch(() => ({}))
        toast.error(j.error || 'Erreur lors de la suppression')
      }
    } catch {
      toast.error('Erreur réseau')
    } finally {
      setDeletingPhotoId(null)
    }
  }

  async function handleSaveCaption(id: string, value?: string) {
    const caption = (value ?? captions[id] ?? '').trim()
    const photo = photos.find((p) => p.id === id)
    if (!photo || (photo.caption ?? '') === caption) return
    setSavingCaptionId(id)
    try {
      const res = await authFetch(`/api/school-photos/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ caption }),
      })
      if (res.ok) {
        setPhotos((prev) => prev.map((p) => (p.id === id ? { ...p, caption: caption || null } : p)))
        toast.success('Description enregistrée')
      } else {
        const j = await res.json().catch(() => ({}))
        toast.error(j.error || "Erreur lors de l'enregistrement")
      }
    } catch {
      toast.error('Erreur réseau')
    } finally {
      setSavingCaptionId(null)
    }
  }

  async function handleImageUpload(file: File, type: 'logo' | 'coverImage') {    if (type === 'logo') setUploadingLogo(true)
    else setUploadingCover(true)
    try {
      const uploadFile = await compressImage(file)
      const formData = new FormData()
      formData.append('file', uploadFile)
      formData.append('category', 'schools')
      const uploadRes = await authFetch('/api/upload', { method: 'POST', body: formData })
      if (uploadRes.ok) {
        const uploadJson = await uploadRes.json()
        const url = uploadJson.url
        const res = await authFetch(`/api/schools/${getActiveSchoolId()}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ [type]: url }),
        })
        if (res.ok) {
          if (type === 'logo') setLogoUrl(url)
          else setCoverUrl(url)
          toast.success(type === 'logo' ? 'Logo mis à jour !' : 'Image de couverture mise à jour !')
        } else {
          toast.error('Erreur lors de la mise à jour de l\'école')
        }
      } else {
        toast.error('Erreur lors de l\'import de l\'image')
      }
    } catch {
      toast.error('Erreur lors du téléchargement')
    }
    if (type === 'logo') setUploadingLogo(false)
    else setUploadingCover(false)
  }

  async function handleApprovalDecision(id: string, decision: 'APPROVED' | 'REJECTED') {
    try {
      const approval = pendingApprovals.find(a => a.id === id)
      if (!approval) return
      if (decision === 'APPROVED' && approval.changeType === 'school_info') {
        // school_info : application côté client (PUT école) — réservé au super admin
        const changeData = JSON.parse(approval.changeData)
        const res = await authFetch(`/api/schools/${getActiveSchoolId()}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(changeData),
        })
        if (!res.ok) { toast.error('Erreur lors de l\'application'); return }
        const j = await res.json()
        setSchool(j.data)
        setName(changeData.name || '')
        setShortName(changeData.shortName || '')
        setEmail(changeData.email || '')
        setPhone(changeData.phone || '')
        setAddress(changeData.address || '')
        setCity(changeData.city || '')
        setProvince(changeData.province || '')
        setCountry(changeData.country || '')
        setDescription(changeData.description || '')
        setHistory(changeData.history || '')
        setMission(changeData.mission || '')
        setEstablishmentYear(changeData.establishmentYear ? String(changeData.establishmentYear) : '')
        setSchoolType(changeData.schoolType || 'MIXTE')
        if (changeData.educationalSystem) setEducationalSystem(changeData.educationalSystem)
        if (changeData.schoolLevel !== undefined) setSchoolLevel(changeData.schoolLevel || '')
        setSchoolCategory(changeData.schoolCategory || 'PRIVEE')
        setMaxStudents(String(changeData.maxStudents || 100))
      }
      // qr_create / class_delete : exécutés côté serveur au moment du PATCH
      await authFetch('/api/settings-approval', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, status: decision }),
      }).then(async res => {
        if (!res.ok) {
          const j = await res.json().catch(() => ({}))
          throw new Error(j.error || 'Erreur')
        }
      })
      setPendingApprovals(prev => prev.filter(a => a.id !== id))
      toast.success(decision === 'APPROVED' ? (approval.changeType === 'school_info' ? 'Changements appliqués' : 'Demande approuvée et appliquée') : 'Demande rejetée')
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Erreur')
    }
  }

  async function handleApproveComment(id: string) {
    try {
      const res = await authFetch('/api/school-comments', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, isApproved: true }),
      })
      if (res.ok) {
        setComments(prev => prev.filter(c => c.id !== id))
        toast.success('Commentaire approuvé !')
      }
    } catch {
      toast.error('Erreur')
    }
  }

  async function handleDeleteComment(id: string) {
    try {
      const res = await authFetch(`/api/school-comments?id=${id}`, { method: 'DELETE' })
      if (res.ok) {
        setComments(prev => prev.filter(c => c.id !== id))
        toast.success('Commentaire supprimé')
      }
    } catch {
      toast.error('Erreur')
    }
  }

  // Base de données déjà connectée (élèves importés ou créés) : la carte
  // d'import ne sert plus — elle n'apparaît que sur une base vide.
  const dbConnected = (school?._count?.students ?? 0) > 0

  if (loading) return <div className="text-center py-8" style={{ color: TEXT_MUTED_LUXE }}>Chargement...</div>

  return (
    <div>
      <div className="flex items-center gap-3 mb-6">
        <div className="w-1 h-8 rounded-full" style={{ background: GOLD }} />
        <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tighter edu-heading-display" style={{ color: TEXT_PRIMARY }}>Paramètres de l&apos;école</h1>
      </div>

      {/* Sans école active (ex. super admin en vue plateforme) : les onglets
          Frais scolaires et Personnalisation sont inertes (toutes les actions
          exigent une école). On l'explique au lieu de laisser des boutons morts. */}
      {!getActiveSchoolId() && (
        <div className="rounded-2xl p-4 mb-6 text-sm" style={{ background: 'oklch(97% 0.02 65)', border: '1px solid oklch(88% 0.06 75)', color: TEXT_PRIMARY }}>
          <span className="font-semibold">Aucune école active.</span> <span style={{ color: TEXT_MUTED_LUXE }}>Sélectionnez une école dans la barre latérale pour gérer ses frais, sa galerie et sa personnalisation.</span>
        </div>
      )}

      {/* Base de données : carte visible uniquement si la base n'est PAS encore
          connectée (0 élève). En web, le clic ouvre le modal « Application
          desktop requis » (import + téléchargement de l'exe) ; dans l'exe,
          c'est le modal d'import classique. */}
      {userRole === 'SCHOOL_ADMIN' && !dbConnected && (
        <div
          className="rounded-2xl p-5 mb-6 flex flex-col sm:flex-row sm:items-center gap-4 justify-between border"
          style={{ borderColor: 'rgba(245,166,35,0.35)', background: 'linear-gradient(135deg, rgba(245,166,35,0.08), rgba(245,166,35,0.02))' }}
        >
          <div className="flex items-start gap-3.5">
            <div className="w-10 h-10 rounded-xl grid place-items-center shrink-0" style={{ background: GOLD_SOFT }}>
              <HardDriveDownload size={18} style={{ color: GOLD }} aria-hidden="true" />
            </div>
            <div>
              <p className="font-bold text-[15px]" style={{ color: TEXT_PRIMARY }}>Base de données de l&apos;école</p>
              <p className="text-[12.5px] leading-relaxed mt-0.5" style={{ color: TEXT_MUTED_LUXE }}>
                Importez vos fichiers (.db) : élèves, classes, matières, notes et professeurs.
                Les doublons sont ignorés — réimportez sans risque, autant de fois que nécessaire.
              </p>
            </div>
          </div>
          <button
            onClick={() => window.dispatchEvent(new CustomEvent('edugest:open-import-db'))}
            className="edu-gold-cta px-5 py-2.5 rounded-xl text-[13px] font-semibold shrink-0 self-start sm:self-center"
          >
            Importer une base
          </button>
        </div>
      )}

      {/* Synchronisation vers Neon (application desktop uniquement) : quand
          internet est présent, pousse les lignes créées hors-ligne (années,
          classes, matières, enseignants/parents, élèves, notes, frais) vers
          la plateforme. INSERT-ONLY : jamais d'écrasement, doublons ignorés,
          comptes limités aux enseignants/parents. */}
      {userRole === 'SCHOOL_ADMIN' && isDesktopApp() && (
        <SyncNeonSection />
      )}

      <div className="flex gap-2 mb-6 flex-wrap">
        {!personalizationOnly && (
          <button onClick={() => setActiveTab('info')} className={`px-4 py-2 rounded-xl text-sm font-medium transition ${activeTab === 'info' ? 'text-white' : ''}`} style={activeTab === 'info' ? { background: `linear-gradient(135deg, ${ACCENT}, ${GOLD})` } : { color: TEXT_MUTED_LUXE }}>
            Informations
          </button>
        )}
        {!personalizationOnly && (
          <button onClick={() => setActiveTab('fees')} className={`px-4 py-2 rounded-xl text-sm font-medium transition ${activeTab === 'fees' ? 'text-white' : ''}`} style={activeTab === 'fees' ? { background: `linear-gradient(135deg, ${ACCENT}, ${GOLD})` } : { color: TEXT_MUTED_LUXE }}>
            <GraduationCap size={14} className="inline mr-1" /> Frais scolaires
          </button>
        )}
        {!personalizationOnly && (
          <button onClick={() => setActiveTab('devices')} className={`px-4 py-2 rounded-xl text-sm font-medium transition ${activeTab === 'devices' ? 'text-white' : ''}`} style={activeTab === 'devices' ? { background: `linear-gradient(135deg, ${ACCENT}, ${GOLD})` } : { color: TEXT_MUTED_LUXE }}>
            <Monitor size={14} className="inline mr-1" /> Appareils connectés
          </button>
        )}
        {canPersonalize && (
          <button onClick={() => setActiveTab('personalization')} className={`px-4 py-2 rounded-xl text-sm font-medium transition ${activeTab === 'personalization' ? 'text-white' : ''}`} style={activeTab === 'personalization' ? { background: `linear-gradient(135deg, ${ACCENT}, ${GOLD})` } : { color: TEXT_MUTED_LUXE }}>
            <Palette size={14} className="inline mr-1" /> Personnalisation
          </button>
        )}
        <button onClick={() => setActiveTab('aide')} className={`px-4 py-2 rounded-xl text-sm font-medium transition ${activeTab === 'aide' ? 'text-white' : ''}`} style={activeTab === 'aide' ? { background: `linear-gradient(135deg, ${ACCENT}, ${GOLD})` } : { color: TEXT_MUTED_LUXE }}>
          <LifeBuoy size={14} className="inline mr-1" /> Aide
        </button>
      </div>

      {/* Pending Approvals (approbateurs : admin école + super admin) */}
      {(isAdmin || userRole === 'SCHOOL_ADMIN') && pendingApprovals.length > 0 && (
        <div className="mb-6 bg-white border-2 border-[oklch(72%_0.15_65_/_0.3)] rounded-2xl p-6 shadow-sm">
          <h3 className="font-semibold mb-4 flex items-center gap-2" style={{ color: ACCENT }}>
            <Star size={16} style={{ color: ACCENT }} /> Demandes d&apos;approbation en attente ({pendingApprovals.length})
          </h3>
          <div className="space-y-3">
            {pendingApprovals.map(a => {
              const data = JSON.parse(a.changeData || '{}')
              const typeLabel = a.changeType === 'qr_create' ? 'Création QR code'
                : a.changeType === 'class_delete' ? 'Suppression de classe'
                : a.changeType === 'school_info' ? 'Infos école'
                : a.changeType === 'school_fee' ? 'Frais scolaires'
                : a.changeType === 'currency' ? 'Devise'
                : a.changeType
              return (
                <div key={a.id} className="flex items-center justify-between p-3 rounded-xl border border-[oklch(90%_0.01_175)]" style={{ background: GOLD_SOFT }}>
                  <div className="text-sm">
                    <span className="font-semibold" style={{ color: TEXT_PRIMARY }}>{typeLabel}</span>
                    {a.changeType === 'class_delete' && data.className && <span className="text-xs ml-2" style={{ color: TEXT_PRIMARY }}>« {data.className} »</span>}
                    {a.changeType === 'qr_create' && data.label && <span className="text-xs ml-2" style={{ color: TEXT_PRIMARY }}>« {data.label} »</span>}
                    <span className="text-xs ml-2" style={{ color: TEXT_MUTED_LUXE }}>par {a.requestedBy}</span>
                    {data.name && <div className="text-xs mt-1" style={{ color: TEXT_MUTED_LUXE }}>Nom: {data.name}</div>}
                  </div>
                  <div className="flex gap-2">
                    <button onClick={() => handleApprovalDecision(a.id, 'APPROVED')} className="px-3 py-1.5 rounded-lg text-xs font-semibold text-white" style={{ background: SUCCESS }}>Approuver</button>
                    <button onClick={() => handleApprovalDecision(a.id, 'REJECTED')} className="px-3 py-1.5 rounded-lg text-xs font-semibold border" style={{ color: DANGER, borderColor: DANGER + '40' }}>Rejeter</button>
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )}

      {/* Cover Image */}
      <div className="mb-6 rounded-2xl overflow-hidden border border-[oklch(90%_0.01_175)] shadow-sm">
        <div className="relative h-40 sm:h-52" style={{ background: coverUrl ? `url(${coverUrl}) center/cover` : `linear-gradient(135deg, ${ACCENT}, ${GOLD})` }}>
          <div className="absolute inset-0 bg-gradient-to-t from-black/40 to-transparent" />
          <div className="absolute bottom-4 left-5 flex items-center gap-4">
            {/* Logo */}
            <div className="relative group">
              {logoUrl ? (
                <img src={logoUrl} alt="Logo" className="w-20 h-20 rounded-2xl object-cover border-4 border-white shadow-lg" />
              ) : (
                <div className="w-20 h-20 rounded-2xl grid place-items-center text-white text-2xl font-bold border-4 border-white shadow-lg" style={{ background: `linear-gradient(135deg, ${ACCENT}, ${GOLD})` }}>
                  {getInitials(name || 'S')}
                </div>
              )}
              <button
                onClick={() => logoInputRef.current?.click()}
                className="absolute inset-0 rounded-2xl bg-black/50 grid place-items-center opacity-0 group-hover:opacity-100 transition cursor-pointer"
              >
                {uploadingLogo ? <div className="h-5 w-5 border-2 border-white border-t-transparent rounded-full animate-spin" /> : <Camera size={20} className="text-white" />}
              </button>
              <input ref={logoInputRef} type="file" accept="image/*" className="hidden" onChange={e => { const f = e.target.files?.[0]; if (f) handleImageUpload(f, 'logo') }} />
            </div>
            <div>
              <h2 className="text-white text-xl font-bold drop-shadow">{name || 'Mon École'}</h2>
              <p className="text-white/80 text-sm">{city}{province ? `, ${province}` : ''} · {schoolCategory === 'PRIVEE' ? 'Privée' : 'Publique'}</p>
            </div>
          </div>
          <button
            onClick={() => coverInputRef.current?.click()}
            disabled={!getActiveSchoolId()}
            title={!getActiveSchoolId() ? 'Sélectionnez d’abord une école active' : undefined}
            className="absolute top-4 right-4 px-3 py-1.5 rounded-xl bg-white/90 text-xs font-medium flex items-center gap-1.5 hover:bg-white transition shadow-sm disabled:opacity-50"
            style={{ color: TEXT_PRIMARY }}
          >
            {uploadingCover ? <div className="h-3 w-3 border-2 border-current border-t-transparent rounded-full animate-spin" /> : <ImagePlus size={13} />}
            Changer la couverture
          </button>
          <input ref={coverInputRef} type="file" accept="image/*" className="hidden" onChange={e => { const f = e.target.files?.[0]; if (f) handleImageUpload(f, 'coverImage') }} />
        </div>
      </div>

      {activeTab === 'info' && (
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Main form */}
        <div className="lg:col-span-2 space-y-6">
          {/* Informations générales */}
          <div className="bg-white border border-[oklch(90%_0.01_175)] rounded-2xl p-6 shadow-sm">
            <h3 className="font-semibold mb-4 flex items-center gap-2" style={{ color: TEXT_PRIMARY }}>
              <Building2 size={16} style={{ color: GOLD }} /> Informations générales
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="text-xs font-medium mb-1 block" style={{ color: TEXT_MUTED_LUXE }}>Nom de l&apos;école</label>
                <input value={name} onChange={e => setName(e.target.value)} className="w-full px-3 py-2.5 border border-[oklch(90%_0.01_175)] rounded-xl text-sm outline-none focus:ring-2 focus:ring-[oklch(72%_0.15_65_/_0.3)]" />
              </div>
              <div>
                <label className="text-xs font-medium mb-1 block" style={{ color: TEXT_MUTED_LUXE }}>Abréviation</label>
                <input value={shortName} onChange={e => setShortName(e.target.value)} className="w-full px-3 py-2.5 border border-[oklch(90%_0.01_175)] rounded-xl text-sm outline-none focus:ring-2 focus:ring-[oklch(72%_0.15_65_/_0.3)]" />
              </div>
              <div>
                <label className="text-xs font-medium mb-1 block" style={{ color: TEXT_MUTED_LUXE }}>Email</label>
                <input type="email" value={email} onChange={e => setEmail(e.target.value)} className="w-full px-3 py-2.5 border border-[oklch(90%_0.01_175)] rounded-xl text-sm outline-none focus:ring-2 focus:ring-[oklch(72%_0.15_65_/_0.3)]" />
              </div>
              <div>
                <label className="text-xs font-medium mb-1 block" style={{ color: TEXT_MUTED_LUXE }}>Téléphone</label>
                <input value={phone} onChange={e => setPhone(e.target.value)} className="w-full px-3 py-2.5 border border-[oklch(90%_0.01_175)] rounded-xl text-sm outline-none focus:ring-2 focus:ring-[oklch(72%_0.15_65_/_0.3)]" />
              </div>
              <div>
                <label className="text-xs font-medium mb-1 block" style={{ color: TEXT_MUTED_LUXE }}>Type d&apos;école</label>
                <AppSelect value={schoolType} onChange={setSchoolType} options={[{ value: 'MIXTE', label: 'Mixte' }, { value: 'GARCONS', label: 'Garçons' }, { value: 'FILLES', label: 'Filles' }]} />
              </div>
              <div>
                <label className="text-xs font-medium mb-1 block" style={{ color: TEXT_MUTED_LUXE }}>Système éducatif</label>
                <AppSelect value={educationalSystem} onChange={setEducationalSystem} options={EDUCATIONAL_SYSTEMS_LIST.map(s => ({ value: s.id, label: `${s.name} (${s.country})` }))} />
              </div>
              <div>
                <label className="text-xs font-medium mb-1 block" style={{ color: TEXT_MUTED_LUXE }}>Niveau de l&apos;école</label>
                <AppSelect value={schoolLevel} onChange={setSchoolLevel} options={[{ value: '', label: 'Tous les niveaux' }, { value: 'MATERNELLE', label: 'Maternelle' }, { value: 'PRIMAIRE', label: 'Primaire' }, { value: 'SECONDAIRE', label: 'Secondaire' }, { value: 'POLYVALENTE', label: 'Polyvalente' }]} />
                <p className="text-[11px] mt-1" style={{ color: TEXT_MUTED_LUXE }}>Modifier le système ou le niveau réaligne les classes. Celles qui contiennent des élèves, notes, matières ou devoirs ne sont jamais supprimées.</p>
              </div>
              <div>
                <label className="text-xs font-medium mb-1 block" style={{ color: TEXT_MUTED_LUXE }}>Catégorie</label>
                <AppSelect value={schoolCategory} onChange={setSchoolCategory} options={[{ value: 'PRIVEE', label: 'Privée' }, { value: 'PUBLIQUE', label: 'Publique' }, { value: 'CONVENTIONNEE', label: 'Conventionnée' }]} />
              </div>
              <div>
                <label className="text-xs font-medium mb-1 block" style={{ color: TEXT_MUTED_LUXE }}>Année de fondation</label>
                <input type="number" value={establishmentYear} onChange={e => setEstablishmentYear(e.target.value)} className="w-full px-3 py-2.5 border border-[oklch(90%_0.01_175)] rounded-xl text-sm outline-none focus:ring-2 focus:ring-[oklch(72%_0.15_65_/_0.3)]" />
              </div>
              <div>
                <label className="text-xs font-medium mb-1 block" style={{ color: TEXT_MUTED_LUXE }}>Max élèves</label>
                <input type="number" value={maxStudents} onChange={e => setMaxStudents(e.target.value)} className="w-full px-3 py-2.5 border border-[oklch(90%_0.01_175)] rounded-xl text-sm outline-none focus:ring-2 focus:ring-[oklch(72%_0.15_65_/_0.3)]" />
              </div>
            </div>
          </div>

          {/* Adresse */}
          <div className="bg-white border border-[oklch(90%_0.01_175)] rounded-2xl p-6 shadow-sm">
            <h3 className="font-semibold mb-4 flex items-center gap-2" style={{ color: TEXT_PRIMARY }}>
              <MapPin size={16} style={{ color: GOLD }} /> Adresse
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <label className="text-xs font-medium mb-1 block" style={{ color: TEXT_MUTED_LUXE }}>Adresse</label>
                <input value={address} onChange={e => setAddress(e.target.value)} className="w-full px-3 py-2.5 border border-[oklch(90%_0.01_175)] rounded-xl text-sm outline-none focus:ring-2 focus:ring-[oklch(72%_0.15_65_/_0.3)]" />
              </div>
              <div>
                <label className="text-xs font-medium mb-1 block" style={{ color: TEXT_MUTED_LUXE }}>Ville</label>
                <input value={city} onChange={e => setCity(e.target.value)} className="w-full px-3 py-2.5 border border-[oklch(90%_0.01_175)] rounded-xl text-sm outline-none focus:ring-2 focus:ring-[oklch(72%_0.15_65_/_0.3)]" />
              </div>
              <div>
                <label className="text-xs font-medium mb-1 block" style={{ color: TEXT_MUTED_LUXE }}>Province</label>
                <input value={province} onChange={e => setProvince(e.target.value)} className="w-full px-3 py-2.5 border border-[oklch(90%_0.01_175)] rounded-xl text-sm outline-none focus:ring-2 focus:ring-[oklch(72%_0.15_65_/_0.3)]" />
              </div>
              <div>
                <label className="text-xs font-medium mb-1 block" style={{ color: TEXT_MUTED_LUXE }}>Pays</label>
                <input value={country} onChange={e => setCountry(e.target.value)} className="w-full px-3 py-2.5 border border-[oklch(90%_0.01_175)] rounded-xl text-sm outline-none focus:ring-2 focus:ring-[oklch(72%_0.15_65_/_0.3)]" />
              </div>
            </div>
          </div>

          {/* Description */}
          <div className="bg-white border border-[oklch(90%_0.01_175)] rounded-2xl p-6 shadow-sm">
            <h3 className="font-semibold mb-4 flex items-center gap-2" style={{ color: TEXT_PRIMARY }}>
              <FileText size={16} style={{ color: GOLD }} /> Descriptif
            </h3>
            <div className="space-y-4">
              <div>
                <label className="text-xs font-medium mb-1 block" style={{ color: TEXT_MUTED_LUXE }}>Description</label>
                <textarea value={description} onChange={e => setDescription(e.target.value)} rows={3} className="w-full px-3 py-2.5 border border-[oklch(90%_0.01_175)] rounded-xl text-sm outline-none focus:ring-2 focus:ring-[oklch(72%_0.15_65_/_0.3)] resize-none" />
              </div>
              <div>
                <label className="text-xs font-medium mb-1 block" style={{ color: TEXT_MUTED_LUXE }}>Historique</label>
                <textarea value={history} onChange={e => setHistory(e.target.value)} rows={3} className="w-full px-3 py-2.5 border border-[oklch(90%_0.01_175)] rounded-xl text-sm outline-none focus:ring-2 focus:ring-[oklch(72%_0.15_65_/_0.3)] resize-none" />
              </div>
              <div>
                <label className="text-xs font-medium mb-1 block" style={{ color: TEXT_MUTED_LUXE }}>Mission</label>
                <textarea value={mission} onChange={e => setMission(e.target.value)} rows={3} className="w-full px-3 py-2.5 border border-[oklch(90%_0.01_175)] rounded-xl text-sm outline-none focus:ring-2 focus:ring-[oklch(72%_0.15_65_/_0.3)] resize-none" />
              </div>
            </div>
          </div>

          {/* Save button */}
          {!isAdmin && (
            <div className="px-4 py-2.5 rounded-xl text-xs mb-3" style={{ background: `${ACCENT}10`, color: ACCENT }}>
              Les modifications seront envoyées à l&apos;administrateur pour approbation avant d&apos;être appliquées.
            </div>
          )}
          <button onClick={handleSave} disabled={saving} className="edu-gold-cta px-8 py-3 rounded-xl font-semibold text-sm inline-flex items-center justify-center gap-2 disabled:opacity-50">
            {saving ? <div className="h-4 w-4 border-2 border-[oklch(15%_0.02_250)] border-t-transparent rounded-full animate-spin" /> : <Save size={16} />}
            {isAdmin ? 'Enregistrer les modifications' : 'Demander l\'approbation'}
          </button>
        </div>

        {/* Sidebar - Stats + Comments */}
        <div className="space-y-6">
          {/* School Stats */}
          <div className="bg-white border border-[oklch(90%_0.01_175)] rounded-2xl p-6 shadow-sm">
            <h3 className="font-semibold mb-4" style={{ color: TEXT_PRIMARY }}>Statistiques</h3>
            <div className="space-y-3">
              <div className="flex justify-between text-sm">
                <span style={{ color: TEXT_MUTED_LUXE }}>Élèves inscrits</span>
                <span className="font-semibold" style={{ color: TEXT_PRIMARY }}>{school?.studentCount || 0}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span style={{ color: TEXT_MUTED_LUXE }}>Classes</span>
                <span className="font-semibold" style={{ color: TEXT_PRIMARY }}>{school?.classCount || 0}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span style={{ color: TEXT_MUTED_LUXE }}>Note moyenne</span>
                <span className="font-semibold flex items-center gap-1" style={{ color: GOLD }}>
                  <Star size={13} fill={GOLD} /> {school?.averageRating || 0}/5
                </span>
              </div>
              <div className="flex justify-between text-sm">
                <span style={{ color: TEXT_MUTED_LUXE }}>Avis</span>
                <span className="font-semibold" style={{ color: TEXT_PRIMARY }}>{school?.totalReviews || 0}</span>
              </div>
              <div className="flex justify-between text-sm items-center">
                <span style={{ color: TEXT_MUTED_LUXE }}>Abonnement</span>
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold" style={{ background: GOLD_SOFT, color: GOLD }}>{school?.subscriptionTier || 'FREEMIUM'}</span>
                  <button
                    onClick={() => setCurrentView('my-subscription')}
                    className="text-[10px] font-semibold px-2 py-0.5 rounded-full transition hover:opacity-80"
                    style={{ background: GOLD, color: '#0a0f0d' }}
                  >
                    Upgrade
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Pending Comments — modérateurs uniquement (sinon 403 API) */}
          {canModerateComments && (
          <div className="bg-white border border-[oklch(90%_0.01_175)] rounded-2xl p-6 shadow-sm">
            <h3 className="font-semibold mb-4 flex items-center gap-2" style={{ color: TEXT_PRIMARY }}>
              <MessageCircle size={16} style={{ color: GOLD }} /> Commentaires en attente
              {comments.length > 0 && <span className="ml-1 px-1.5 py-0.5 rounded-full text-[10px] font-bold text-white" style={{ background: DANGER }}>{comments.length}</span>}
            </h3>
            {comments.length === 0 ? (
              <p className="text-sm" style={{ color: TEXT_MUTED_LUXE }}>Aucun commentaire en attente</p>
            ) : (
              <div className="space-y-3 max-h-80 overflow-y-auto custom-scrollbar">
                {comments.map(c => (
                  <div key={c.id} className="p-3 rounded-xl border border-[oklch(90%_0.01_175)]">
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-sm font-medium" style={{ color: TEXT_PRIMARY }}>{c.authorName}</span>
                      <div className="flex items-center gap-0.5">
                        {Array.from({ length: 5 }).map((_, i) => (
                          <Star key={i} size={10} fill={i < c.rating ? GOLD : 'none'} style={{ color: i < c.rating ? GOLD : 'oklch(85%_0.01_175)' }} />
                        ))}
                      </div>
                    </div>
                    <p className="text-xs mb-2" style={{ color: TEXT_MUTED_LUXE }}>{c.comment}</p>
                    <div className="flex gap-2">
                      <button onClick={() => handleApproveComment(c.id)} className="flex-1 py-1 rounded-lg text-[11px] font-semibold text-white" style={{ background: SUCCESS }}>Approuver</button>
                      <button onClick={() => handleDeleteComment(c.id)} className="py-1 px-2 rounded-lg text-[11px] font-medium border border-[oklch(90%_0.01_175)] hover:bg-[oklch(97%_0.005_175)]" style={{ color: DANGER }}>
                        <Trash2 size={12} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
          )}
        </div>
      </div>
      )}

      {activeTab === 'fees' && (
        <div className="bg-white border border-[oklch(90%_0.01_175)] rounded-2xl p-6 shadow-sm">
          <div className="flex items-center justify-between mb-6">
            <h3 className="font-semibold flex items-center gap-2" style={{ color: TEXT_PRIMARY }}>
              <GraduationCap size={16} style={{ color: GOLD }} /> Frais scolaires
            </h3>
            <button
              onClick={() => { setEditingFee(null); setFeeForm({ name: '', amount: '', currency: 'CDF', trimester: 'T1', classId: '', tranches: [] }); setShowFeeModal(true) }}
              disabled={!getActiveSchoolId()}
              title={!getActiveSchoolId() ? 'Sélectionnez d’abord une école active' : undefined}
              className="px-4 py-2 rounded-xl text-sm font-semibold text-white inline-flex items-center gap-1.5 disabled:opacity-50"
              style={{ background: `linear-gradient(135deg, ${ACCENT}, ${GOLD})` }}
            >
              <Plus size={14} /> Ajouter
            </button>
          </div>

          {fees.length === 0 ? (
            <p className="text-sm text-center py-8" style={{ color: TEXT_MUTED_LUXE }}>Aucun frais scolaire enregistré</p>
          ) : (
            <>
              {/* Class filter chips */}
              <div className="flex flex-wrap gap-2 mb-4">
                <button onClick={() => setSelectedFeeClass(null)} className={`px-3 py-1 rounded-lg text-xs font-medium transition ${!selectedFeeClass ? 'text-white' : ''}`} style={!selectedFeeClass ? { background: `linear-gradient(135deg, ${ACCENT}, ${GOLD})` } : { color: TEXT_MUTED_LUXE, border: '1px solid oklch(90% 0.01 175)' }}>
                  Toutes les classes
                </button>
                {[...new Set(fees.map(f => f.classId))].map(classId => {
                  const cls = classes.find(c => c.id === classId)
                  if (!cls) return null
                  const classFees = fees.filter(f => f.classId === classId)
                  return (
                    <button key={classId} onClick={() => setSelectedFeeClass(selectedFeeClass === classId ? null : classId)} className={`px-3 py-1 rounded-lg text-xs font-medium transition ${selectedFeeClass === classId ? 'text-white' : ''}`} style={selectedFeeClass === classId ? { background: `linear-gradient(135deg, ${ACCENT}, ${GOLD})` } : { color: TEXT_MUTED_LUXE, border: '1px solid oklch(90% 0.01 175)' }}>
                      {cls.name} ({classFees.length})
                    </button>
                  )
                })}
              </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-[oklch(90%_0.01_175)]">
                    <th className="text-left py-3 px-2 font-medium" style={{ color: TEXT_MUTED_LUXE }}>Nom</th>
                    <th className="text-left py-3 px-2 font-medium" style={{ color: TEXT_MUTED_LUXE }}>Montant</th>
                    <th className="text-left py-3 px-2 font-medium" style={{ color: TEXT_MUTED_LUXE }}>Frais</th>
                    <th className="text-left py-3 px-2 font-medium" style={{ color: TEXT_MUTED_LUXE }}>Classe</th>
                    <th className="text-right py-3 px-2 font-medium" style={{ color: TEXT_MUTED_LUXE }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {fees.filter(f => !selectedFeeClass || f.classId === selectedFeeClass).map(fee => (
                    <tr key={fee.id} className="border-b border-[oklch(92%_0.008_175)] last:border-0">
                      <td className="py-3 px-2 font-medium" style={{ color: TEXT_PRIMARY }}>
                        {fee.name}
                        {Array.isArray(fee.tranches) && fee.tranches.length > 0 && (
                          <div className="flex flex-wrap gap-1 mt-1">
                            {fee.tranches.map((t: { name: string; amount: number; isOptional?: boolean }, ti: number) => (
                              <span key={ti} className="px-1.5 py-0.5 rounded-md text-[10px] font-semibold" style={{ background: GOLD_SOFT, color: GOLD }} title={`${Number(t.amount).toLocaleString()} ${fee.currency || 'CDF'}${t.isOptional ? ' — facultatif' : ''}`}>
                                {t.name}{t.isOptional ? ' (fac.)' : ''}
                              </span>
                            ))}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-2" style={{ color: TEXT_PRIMARY }}>{Number(fee.amount).toLocaleString()} {fee.currency || 'CDF'}</td>
                      <td className="py-3 px-2">
                        <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold" style={{ background: GOLD_SOFT, color: GOLD }}>{fee.trimester === 'T1' ? 'Trimestre 1' : fee.trimester === 'T2' ? 'Trimestre 2' : fee.trimester === 'T3' ? 'Trimestre 3' : fee.trimester}</span>
                      </td>
                      <td className="py-3 px-2">
                        <button onClick={() => setSelectedFeeClass(selectedFeeClass === fee.classId ? null : fee.classId)} className="text-xs font-medium underline" style={{ color: ACCENT }}>
                          {classes.find(c => c.id === fee.classId)?.name || '—'}
                        </button>
                      </td>
                      <td className="py-3 px-2 text-right">
                        <div className="flex items-center justify-end gap-2">
                          <button
                            onClick={() => { setEditingFee(fee); setFeeForm({ name: fee.name, amount: String(fee.amount), currency: fee.currency || 'CDF', trimester: fee.trimester || 'T1', classId: fee.classId || '', tranches: Array.isArray(fee.tranches) ? fee.tranches.map((t: { name: string; amount: number; isOptional?: boolean }) => ({ name: t.name, amount: String(t.amount), isOptional: !!t.isOptional })) : [] }); setShowFeeModal(true) }}
                            className="p-1.5 rounded-lg border border-[oklch(90%_0.01_175)] hover:bg-[oklch(97%_0.005_175)] transition"
                            style={{ color: ACCENT }}
                          >
                            <Edit size={13} />
                          </button>
                          <button
                            onClick={async () => {
                              if (!confirm('Supprimer ce frais ?')) return
                              const res = await authFetch(`/api/school-fees/${fee.id}`, { method: 'DELETE' })
                              if (res.ok) {
                                setFees(prev => prev.filter(f => f.id !== fee.id))
                                toast.success('Frais supprimé')
                              }
                            }}
                            className="p-1.5 rounded-lg border border-[oklch(90%_0.01_175)] hover:bg-[oklch(97%_0.005_175)] transition"
                            style={{ color: DANGER }}
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            </>
          )}
        </div>
      )}

      {activeTab === 'personalization' && (
      <div className="space-y-6">
        {/* ── Galerie photos publique (page vitrine de l'école) ── */}
        <div className="bg-white border border-[oklch(90%_0.01_175)] rounded-2xl p-6 shadow-sm">
          <div className="flex items-center justify-between flex-wrap gap-3 mb-1">
            <h3 className="font-semibold" style={{ color: TEXT_PRIMARY }}>Galerie photos</h3>
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full" style={{ background: GOLD_SOFT, color: GOLD }}>
                {photos.length}/{maxPhotos}
              </span>
              <input ref={photoInputRef} type="file" accept="image/*" className="hidden"
                onChange={e => { const f = e.target.files?.[0]; if (f) handlePhotoUpload(f); e.target.value = '' }} />
              <button
                onClick={() => photoInputRef.current?.click()}
                disabled={uploadingPhoto || photoLimitReached || !getActiveSchoolId()}
                title={!getActiveSchoolId() ? 'Sélectionnez d’abord une école active' : undefined}
                className="edu-gold-cta px-4 py-2 rounded-xl text-[13px] font-semibold inline-flex items-center gap-2 disabled:opacity-50"
              >
                {uploadingPhoto ? <div className="h-3.5 w-3.5 border-2 border-[oklch(15%_0.02_250)] border-t-transparent rounded-full animate-spin" /> : <ImagePlus size={14} />}
                Ajouter une photo
              </button>
            </div>
          </div>
          <p className="text-xs mb-4" style={{ color: TEXT_MUTED_LUXE }}>
            {photoLimitReached
              ? `Limite du forfait ${photoTier} atteinte (${maxPhotos} photo${maxPhotos > 1 ? 's' : ''}) — retirez une photo ou passez à l'offre supérieure pour en ajouter.`
              : `Ces photos sont visibles sur la page publique de votre école — forfait ${photoTier} : ${maxPhotos} photo${maxPhotos > 1 ? 's' : ''} maximum.`}
          </p>

          {photos.length === 0 ? (
            <div className="border-2 border-dashed border-[oklch(90%_0.01_175)] rounded-2xl py-12 text-center">
              <ImagePlus size={26} className="mx-auto mb-2 opacity-30" style={{ color: TEXT_MUTED_LUXE }} />
              <p className="text-sm font-medium" style={{ color: TEXT_PRIMARY }}>Aucune photo pour le moment</p>
              <p className="text-xs mt-1" style={{ color: TEXT_MUTED_LUXE }}>Ajoutez jusqu'à {maxPhotos} photo{maxPhotos > 1 ? 's' : ''} pour présenter votre école.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {photos.map(ph => (
                <div key={ph.id} className="rounded-xl overflow-hidden border border-[oklch(90%_0.01_175)] bg-white">
                  <img src={ph.url} alt={ph.caption || 'Photo de l\'école'} className="w-full h-36 object-cover" />
                  <div className="p-2.5 space-y-2">
                    <input
                      type="text"
                      value={captions[ph.id] ?? ''}
                      placeholder="Description de la photo…"
                      maxLength={140}
                      onChange={e => setCaptions(prev => ({ ...prev, [ph.id]: e.target.value }))}
                      onBlur={(e) => handleSaveCaption(ph.id, e.target.value)}
                      onKeyDown={e => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur() }}
                      aria-label="Description de la photo"
                      className="w-full px-2.5 py-1.5 text-[11px] border rounded-lg outline-none focus:ring-2"
                      style={{ borderColor: 'oklch(90% 0.01 175)', color: TEXT_PRIMARY }}
                    />
                    <div className="flex items-center justify-between">
                      <span className="text-[10px]" style={{ color: TEXT_MUTED_LUXE }}>
                        {savingCaptionId === ph.id ? 'Enregistrement…' : 'Description enregistrée automatiquement'}
                      </span>
                      <button
                        onClick={() => handleDeletePhoto(ph.id)}
                        disabled={deletingPhotoId === ph.id}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold transition hover:bg-[oklch(95%_0.04_25)] disabled:opacity-40"
                        style={{ color: DANGER }}
                      >
                        {deletingPhotoId === ph.id
                          ? <div className="h-3 w-3 border-2 border-current border-t-transparent rounded-full animate-spin" />
                          : <Trash2 size={12} />}
                        Supprimer
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <PersonalizationView />
      </div>
      )}

      {activeTab === 'aide' && <HelpView />}

      {activeTab === 'devices' && (
        <div className="bg-white border border-[oklch(90%_0.01_175)] rounded-2xl p-6 shadow-sm">
          <div className="flex items-center justify-between flex-wrap gap-2 mb-4">
            <div className="flex items-center gap-2">
              <div className="w-9 h-9 rounded-xl grid place-items-center" style={{ background: GOLD_SOFT }}>
                <Monitor size={16} style={{ color: GOLD }} />
              </div>
              <div>
                <h3 className="text-base font-bold" style={{ color: TEXT_PRIMARY }}>Appareils connectés</h3>
                <p className="text-xs" style={{ color: TEXT_MUTED_LUXE }}>
                  {sessions.length} session(s) active(s) · expire dans 24 h
                </p>
              </div>
            </div>
            {sessions.filter(s => !s.isCurrent).length > 0 && (
              <button
                onClick={handleRevokeAll}
                disabled={revokingAll}
                className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-2 rounded-xl border transition disabled:opacity-50"
                style={{ color: DANGER, borderColor: DANGER + '40' }}
              >
                {revokingAll ? <div className="h-3 w-3 border-2 border-current border-t-transparent rounded-full animate-spin" /> : <LogOut size={12} />}
                Tout déconnecter ({sessions.filter(s => !s.isCurrent).length})
              </button>
            )}
          </div>

          {loadingSessions ? (
            <div className="py-8 text-center">
              <div className="h-6 w-6 border-2 border-[oklch(72%_0.15_65)] border-t-transparent rounded-full animate-spin mx-auto" />
              <p className="text-xs mt-2" style={{ color: TEXT_MUTED_LUXE }}>Chargement...</p>
            </div>
          ) : sessions.length === 0 ? (
            <div className="py-8 text-center">
              <p className="text-sm" style={{ color: TEXT_MUTED_LUXE }}>Aucune session active</p>
            </div>
          ) : (
            <div className="space-y-2 max-h-96 overflow-y-auto">
              <CurrentDeviceInfo />
              {sessions.map(s => {
                const info = detectDevice(s.userAgent)
                const DeviceIcon = info.isMobile ? Smartphone : info.isTablet ? Tablet : Monitor
                return (
                  <div
                    key={s.sid}
                    className="flex items-center gap-3 p-3 rounded-xl border transition"
                    style={{
                      borderColor: s.isCurrent ? GOLD + '60' : 'oklch(90% 0.01 175)',
                      background: s.isCurrent ? GOLD_SOFT + '40' : 'transparent',
                    }}
                  >
                    <div className="w-10 h-10 rounded-xl grid place-items-center shrink-0" style={{ background: s.isCurrent ? GOLD_SOFT : 'oklch(95% 0.01 175)' }}>
                      <DeviceIcon size={18} style={{ color: s.isCurrent ? GOLD : TEXT_MUTED_LUXE }} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-semibold" style={{ color: TEXT_PRIMARY }}>{formatDeviceTitle(info)}</span>
                        {s.fingerprintId && (
                          <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full inline-flex items-center gap-1" style={{ color: GOLD, background: GOLD_SOFT }}>
                            <Fingerprint size={9} />{s.fingerprintId.slice(0, 8)}
                          </span>
                        )}
                        {s.isCurrent && (
                          <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full" style={{ color: GOLD, background: GOLD_SOFT }}>CET APPAREIL</span>
                        )}
                      </div>
                      <div className="text-xs flex items-center gap-1 flex-wrap" style={{ color: TEXT_MUTED_LUXE }}>
                        <span>{formatDeviceSummary(info)}</span>
                        {s.ip && !isLoopbackIp(s.ip) && <><span>·</span><span className="inline-flex items-center gap-0.5"><Globe size={10} />{s.ip}</span></>}
                        {s.location?.city && (
                          <>
                            <span>·</span>
                            <span className="inline-flex items-center gap-0.5"><MapPin size={10} />{s.location.city}{s.location.country ? `, ${s.location.country}` : ''}</span>
                          </>
                        )}
                      </div>
                      <div className="text-[11px] mt-0.5" style={{ color: TEXT_MUTED_LUXE }}>
                        {s.isCurrent ? 'Session actuelle' : `Dernière activité ${new Date(s.lastUsedAt).toLocaleString('fr-FR')}`}
                      </div>
                    </div>
                    {!s.isCurrent && (
                      <button
                        onClick={() => handleRevokeSession(s.sid)}
                        disabled={revokingSid === s.sid}
                        className="shrink-0 inline-flex items-center gap-1 text-xs font-semibold px-3 py-2 rounded-xl border transition disabled:opacity-50 hover:bg-red-50"
                        style={{ color: DANGER, borderColor: DANGER + '40' }}
                      >
                        {revokingSid === s.sid ? <div className="h-3 w-3 border-2 border-current border-t-transparent rounded-full animate-spin" /> : <LogOut size={12} />}
                        Déconnecter
                      </button>
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </div>
      )}

      {/* Fee Modal */}
      {showFeeModal && (
        <div className="fixed inset-0 bg-black/40 grid place-items-center z-50 p-4" onClick={() => setShowFeeModal(false)}>
          <div className="bg-white rounded-2xl p-6 w-full max-w-md shadow-xl" onClick={e => e.stopPropagation()}>
            <h3 className="font-semibold mb-4 flex items-center gap-2" style={{ color: TEXT_PRIMARY }}>
              <GraduationCap size={16} style={{ color: GOLD }} /> {editingFee ? 'Modifier le frais' : 'Ajouter un frais'}
            </h3>
            <div className="space-y-4">
              <div>
                <label className="text-xs font-medium mb-1 block" style={{ color: TEXT_MUTED_LUXE }}>Nom du frais</label>
                <input value={feeForm.name} onChange={e => setFeeForm(f => ({ ...f, name: e.target.value }))} className="w-full px-3 py-2.5 border border-[oklch(90%_0.01_175)] rounded-xl text-sm outline-none focus:ring-2 focus:ring-[oklch(72%_0.15_65_/_0.3)]" />
              </div>
              <div>
                <label className="text-xs font-medium mb-1 block" style={{ color: TEXT_MUTED_LUXE }}>Montant{feeForm.tranches.length > 0 && ' (somme des tranches)'}</label>
                <input type="number" value={feeForm.tranches.length > 0 ? feeForm.tranches.reduce((s, t) => s + (Number(t.amount) || 0), 0) : feeForm.amount} onChange={e => setFeeForm(f => ({ ...f, amount: e.target.value }))} disabled={feeForm.tranches.length > 0} className="w-full px-3 py-2.5 border border-[oklch(90%_0.01_175)] rounded-xl text-sm outline-none focus:ring-2 focus:ring-[oklch(72%_0.15_65_/_0.3)] disabled:opacity-60" />
              </div>
              <div>
                <label className="text-xs font-medium mb-1 block" style={{ color: TEXT_MUTED_LUXE }}>Tranches (facultatives ou non)</label>
                {feeForm.tranches.length === 0 ? (
                  <p className="text-[12px] mb-2" style={{ color: TEXT_MUTED_LUXE }}>Montant unique, ou découpez en tranches ci-dessous.</p>
                ) : (
                  <div className="space-y-2 mb-2">
                    {feeForm.tranches.map((t, i) => (
                      <div key={i} className="flex items-center gap-2">
                        <input value={t.name} onChange={e => setFeeForm(f => ({ ...f, tranches: f.tranches.map((x, k) => k === i ? { ...x, name: e.target.value } : x) }))} placeholder={`Tranche ${i + 1}`} className="flex-1 min-w-0 px-2.5 py-2 border border-[oklch(90%_0.01_175)] rounded-xl text-sm outline-none focus:ring-2 focus:ring-[oklch(72%_0.15_65_/_0.3)]" />
                        <input type="number" value={t.amount} onChange={e => setFeeForm(f => ({ ...f, tranches: f.tranches.map((x, k) => k === i ? { ...x, amount: e.target.value } : x) }))} placeholder="Montant" className="w-24 px-2.5 py-2 border border-[oklch(90%_0.01_175)] rounded-xl text-sm outline-none focus:ring-2 focus:ring-[oklch(72%_0.15_65_/_0.3)]" />
                        <label className="flex items-center gap-1 text-[11px] shrink-0" style={{ color: TEXT_MUTED_LUXE }} title="Tranche facultative : affichée au paiement mais non exigée">
                          <input type="checkbox" checked={t.isOptional} onChange={e => setFeeForm(f => ({ ...f, tranches: f.tranches.map((x, k) => k === i ? { ...x, isOptional: e.target.checked } : x) }))} className="w-3.5 h-3.5 accent-[oklch(72%_0.15_65)]" />
                          Facult.
                        </label>
                        <button type="button" onClick={() => setFeeForm(f => ({ ...f, tranches: f.tranches.filter((_, k) => k !== i) }))} aria-label="Retirer la tranche" className="w-8 h-8 rounded-lg grid place-items-center border border-[oklch(90%_0.01_175)] hover:bg-[oklch(97%_0.005_175)] transition shrink-0" style={{ color: DANGER }}>
                          <X size={13} />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
                <button type="button" onClick={() => setFeeForm(f => ({ ...f, tranches: [...f.tranches, { name: '', amount: '', isOptional: false }] }))} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border border-[oklch(90%_0.01_175)] hover:bg-[oklch(97%_0.005_175)] transition" style={{ color: ACCENT }}>
                  <Plus size={13} /> Ajouter une tranche
                </button>
              </div>
              <div>
                <label className="text-xs font-medium mb-1 block" style={{ color: TEXT_MUTED_LUXE }}>Devise</label>
                <AppSelect value={feeForm.currency} onChange={(val) => setFeeForm(f => ({ ...f, currency: val }))} options={[{ value: 'CDF', label: 'CDF (Franc congolais)' }, { value: 'USD', label: 'USD (Dollar américain)' }, { value: 'FCFA', label: 'FCFA (Franc CFA)' }]} />
              </div>
              <div>
                <label className="text-xs font-medium mb-1 block" style={{ color: TEXT_MUTED_LUXE }}>Frais</label>
                <AppSelect value={feeForm.trimester} onChange={(val) => setFeeForm(f => ({ ...f, trimester: val }))} options={[{ value: 'T1', label: 'T1 - Trimestre 1' }, { value: 'T2', label: 'T2 - Trimestre 2' }, { value: 'T3', label: 'T3 - Trimestre 3' }]} />
              </div>
              <div>
                <label className="text-xs font-medium mb-1 block" style={{ color: TEXT_MUTED_LUXE }}>Classe</label>
                <AppSelect value={feeForm.classId} onChange={(val) => setFeeForm(f => ({ ...f, classId: val }))} placeholder="Choisir une classe" options={[{ value: '', label: 'Choisir une classe' }, ...classes.map(c => ({ value: c.id, label: c.name }))]} />
              </div>
            </div>
            <div className="flex gap-3 mt-6">
              <button onClick={() => setShowFeeModal(false)} className="flex-1 py-2.5 rounded-xl text-sm font-medium border border-[oklch(90%_0.01_175)]" style={{ color: TEXT_MUTED_LUXE }}>Annuler</button>
              <button
                onClick={async () => {
                  const tranches = feeForm.tranches
                    .filter(t => t.name.trim() && t.amount !== '')
                    .map(t => ({ name: t.name.trim(), amount: Number(t.amount), isOptional: t.isOptional }))
                  if (!feeForm.name) { toast.error('Nom du frais requis'); return }
                  if (tranches.length === 0 && !feeForm.amount) { toast.error('Montant ou tranches requis'); return }
                  if (tranches.some(t => !Number.isFinite(t.amount) || t.amount < 0)) { toast.error('Montants de tranches invalides'); return }
                  if (!feeForm.classId) { toast.error('Veuillez choisir une classe'); return }
                  const body = { name: feeForm.name, amount: tranches.length > 0 ? tranches.reduce((s, t) => s + t.amount, 0) : Number(feeForm.amount), currency: feeForm.currency, trimester: feeForm.trimester, classId: feeForm.classId, schoolId: getActiveSchoolId(), tranches }
                  let res
                  if (editingFee) {
                    res = await authFetch(`/api/school-fees/${editingFee.id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
                  } else {
                    res = await authFetch('/api/school-fees', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
                  }
                  if (res.ok) {
                    const j = await res.json()
                    if (editingFee) { setFees(prev => prev.map(f => f.id === editingFee.id ? j.data : f)) }
                    else { setFees(prev => [...prev, j.data]) }
                    setShowFeeModal(false)
                    toast.success(editingFee ? 'Frais modifié' : 'Frais ajouté')
                  } else {
                    const err = await res.json().catch(() => ({ error: 'Erreur' }))
                    toast.error(err.error || 'Erreur lors de l\'enregistrement')
                  }
                }}
                className="flex-1 py-2.5 rounded-xl text-sm font-semibold text-white"
                style={{ background: `linear-gradient(135deg, ${ACCENT}, ${GOLD})` }}
              >
                {editingFee ? 'Modifier' : 'Ajouter'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}