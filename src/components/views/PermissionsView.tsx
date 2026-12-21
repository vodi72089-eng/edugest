'use client'

import { useState, useEffect, useCallback } from 'react'
import { useEduGestStore, authFetch, getActiveSchoolId } from '@/lib/store'
import { TEXT_MUTED_LUXE, GOLD } from '@/lib/constants'
import { ShieldCheck, Loader2, Search, RotateCcw, UserRound } from 'lucide-react'
import { toast } from 'sonner'

// Gestion des permissions par compte : l'admin d'école peut accorder ou
// retirer une permission à un professeur précis, en plus de son rôle.
// Rien n'est coché « en dur » : la liste vient du rôle + des overrides serveur.

interface StaffUser { id: string; name: string; role: string; phone: string | null; email: string | null }
interface Override { id: string; permission: string; granted: boolean }

// Permissions proposées pour un professeur (celles qu'un cours peut donner).
const TEACHER_PERMISSIONS: { key: string; label: string }[] = [
  { key: 'students:read', label: 'Voir les élèves' },
  { key: 'students:create', label: 'Créer un élève' },
  { key: 'students:update', label: 'Modifier un élève' },
  { key: 'grades:read', label: 'Voir les notes' },
  { key: 'grades:create', label: 'Saisir des notes' },
  { key: 'grades:update', label: 'Modifier des notes' },
  { key: 'classes:read', label: 'Voir les classes' },
  { key: 'subjects:read', label: 'Voir les cours' },
  { key: 'homework:read', label: 'Voir les devoirs' },
  { key: 'homework:create', label: 'Donner des devoirs' },
  { key: 'discipline:read', label: 'Voir la discipline' },
  { key: 'discipline:create', label: 'Demander des points de conduite' },
  { key: 'communications:read', label: 'Voir les communications' },
  { key: 'attendance:read', label: 'Voir les présences' },
  { key: 'attendance:create', label: 'Prendre les présences' },
]

export default function PermissionsView() {
  const { userRole } = useEduGestStore()
  const activeSchoolId = useEduGestStore((s) => s.activeSchoolId)
  const schoolId = userRole === 'SUPER_ADMIN_GLOBAL' ? (activeSchoolId || '') : getActiveSchoolId()

  const [staff, setStaff] = useState<StaffUser[]>([])
  const [search, setSearch] = useState('')
  const [selected, setSelected] = useState<StaffUser | null>(null)
  const [overrides, setOverrides] = useState<Override[]>([])
  const [rolePerms, setRolePerms] = useState<string[]>([])
  const [loading, setLoading] = useState(true)
  const [loadingPerms, setLoadingPerms] = useState(false)
  const [saving, setSaving] = useState<string | null>(null)

  const loadStaff = useCallback(async () => {
    if (!schoolId) { setLoading(false); return }
    setLoading(true)
    try {
      const r = await authFetch(`/api/users?schoolId=${encodeURIComponent(schoolId)}`)
      const j = await r.json()
      if (!r.ok) throw new Error(j.error || 'Chargement impossible')
      const list = (j.data?.users || j.users || j.data || []).filter((u: StaffUser) => u.role !== 'PARENT' && u.role !== 'STUDENT')
      setStaff(list)
    } catch (e) {
      toast.error((e as Error).message)
    } finally {
      setLoading(false)
    }
  }, [schoolId])

  useEffect(() => { loadStaff() }, [loadStaff])

  const loadPerms = useCallback(async (u: StaffUser) => {
    setSelected(u); setLoadingPerms(true)
    try {
      const r = await authFetch(`/api/user-permissions?userId=${encodeURIComponent(u.id)}`)
      const j = await r.json()
      if (!r.ok) throw new Error(j.error || 'Chargement impossible')
      setOverrides(j.data.overrides || [])
      setRolePerms(j.data.rolePermissions || [])
    } catch (e) {
      toast.error((e as Error).message)
    } finally {
      setLoadingPerms(false)
    }
  }, [])

  function isAllowed(permission: string): boolean {
    const o = overrides.find(x => x.permission === permission)
    if (o) return o.granted
    return rolePerms.includes(permission)
  }

  async function toggle(permission: string, next: boolean | 'reset') {
    if (!selected) return
    setSaving(permission)
    try {
      const r = next === 'reset'
        ? await authFetch(`/api/user-permissions?userId=${encodeURIComponent(selected.id)}&permission=${encodeURIComponent(permission)}`, { method: 'DELETE' })
        : await authFetch('/api/user-permissions', { method: 'PUT', body: JSON.stringify({ userId: selected.id, permission, granted: next }) })
      const j = await r.json()
      if (!r.ok) throw new Error(j.error || 'Action impossible')
      setOverrides(prev => next === 'reset'
        ? prev.filter(o => o.permission !== permission)
        : [...prev.filter(o => o.permission !== permission), { id: j.data.id, permission, granted: next }])
    } catch (e) {
      toast.error((e as Error).message)
    } finally {
      setSaving(null)
    }
  }

  const filtered = staff.filter(u => (u.name || '').toLowerCase().includes(search.toLowerCase()))

  return (
    <div className="p-4 sm:p-6 max-w-4xl mx-auto space-y-5">
      <div>
        <h1 className="text-xl font-bold flex items-center gap-2" style={{ color: '#1a1a1a' }}><ShieldCheck size={20} /> Permissions des comptes</h1>
        <p className="text-sm mt-1" style={{ color: TEXT_MUTED_LUXE }}>Accordez ou retirez des permissions à un compte précis, en plus de celles de son rôle.</p>
      </div>

      <div className="grid sm:grid-cols-2 gap-5">
        {/* Liste des comptes */}
        <div className="rounded-2xl border overflow-hidden" style={{ borderColor: 'oklch(90% 0.01 175)', background: 'white' }}>
          <div className="p-3 border-b" style={{ borderColor: 'oklch(94% 0.01 175)' }}>
            <div className="relative">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
              <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Rechercher un compte…" className="w-full pl-9 pr-3 py-2 border rounded-xl text-sm outline-none" style={{ borderColor: 'oklch(90% 0.01 175)' }} />
            </div>
          </div>
          <div className="max-h-[420px] overflow-y-auto">
            {loading && <div className="p-4 text-sm flex items-center gap-2" style={{ color: TEXT_MUTED_LUXE }}><Loader2 size={14} className="animate-spin" /> Chargement…</div>}
            {!loading && filtered.length === 0 && <div className="p-4 text-sm" style={{ color: TEXT_MUTED_LUXE }}>Aucun compte.</div>}
            {filtered.map(u => (
              <button key={u.id} onClick={() => loadPerms(u)} className={`w-full text-left px-3 py-2.5 border-b last:border-0 flex items-center gap-2.5 ${selected?.id === u.id ? 'bg-[oklch(97%_0.01_80)]' : 'hover:bg-gray-50'}`} style={{ borderColor: 'oklch(96% 0.01 175)' }}>
                <div className="w-8 h-8 rounded-full bg-gray-100 flex items-center justify-center shrink-0"><UserRound size={14} className="text-gray-400" /></div>
                <div className="min-w-0">
                  <div className="text-sm font-medium truncate">{u.name}</div>
                  <div className="text-[11px] truncate" style={{ color: TEXT_MUTED_LUXE }}>{u.role}{u.phone ? ` · ${u.phone}` : ''}</div>
                </div>
              </button>
            ))}
          </div>
        </div>

        {/* Permissions du compte sélectionné */}
        <div className="rounded-2xl border overflow-hidden" style={{ borderColor: 'oklch(90% 0.01 175)', background: 'white' }}>
          <div className="px-4 py-3 border-b text-sm font-semibold" style={{ borderColor: 'oklch(94% 0.01 175)' }}>
            {selected ? selected.name : 'Choisissez un compte'}
          </div>
          {!selected && <div className="p-4 text-sm" style={{ color: TEXT_MUTED_LUXE }}>Sélectionnez un compte pour voir ses permissions.</div>}
          {selected && loadingPerms && <div className="p-4 text-sm flex items-center gap-2" style={{ color: TEXT_MUTED_LUXE }}><Loader2 size={14} className="animate-spin" /> Chargement…</div>}
          {selected && !loadingPerms && (
            <div className="divide-y" style={{ borderColor: 'oklch(96% 0.01 175)' }}>
              {TEACHER_PERMISSIONS.map(p => {
                const allowed = isAllowed(p.key)
                const overridden = overrides.some(o => o.permission === p.key)
                return (
                  <div key={p.key} className="px-4 py-2.5 flex items-center gap-3">
                    <div className="flex-1 min-w-0">
                      <div className="text-sm">{p.label}</div>
                      <div className="text-[10px] font-mono" style={{ color: TEXT_MUTED_LUXE }}>{p.key}{overridden && <span className="ml-1" style={{ color: GOLD }}>· modifié</span>}</div>
                    </div>
                    {overridden && <button onClick={() => toggle(p.key, 'reset')} disabled={saving === p.key} className="p-1 rounded hover:bg-gray-100" title="Revenir au rôle"><RotateCcw size={12} /></button>}
                    <button
                      onClick={() => toggle(p.key, !allowed)}
                      disabled={saving === p.key}
                      className={`w-10 h-5 rounded-full relative transition ${allowed ? 'bg-emerald-500' : 'bg-gray-300'} disabled:opacity-50`}
                      title={allowed ? 'Retirer' : 'Accorder'}
                    >
                      <span className={`absolute top-0.5 w-4 h-4 bg-white rounded-full transition-all ${allowed ? 'left-5' : 'left-0.5'}`} />
                    </button>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
