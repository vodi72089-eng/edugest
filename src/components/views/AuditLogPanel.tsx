'use client'

import { useCallback, useEffect, useState } from 'react'
import { authFetch, getActiveSchoolId, useEduGestStore } from '@/lib/store'
import { GOLD, TEXT_PRIMARY, TEXT_MUTED_LUXE, IVORY, BORDER } from '@/lib/constants'
import { Download, RefreshCw, Search } from 'lucide-react'
import { toast } from 'sonner'

// Journal d'audit de l'école (API /api/audit, permission audit:read).
// Lecture seule : qui a fait quoi, quand, dans l'école active.

interface AuditEntry {
  id: string
  userId: string
  userName: string
  userRole: string
  action: string
  entityType: string
  entityId: string | null
  details: string | null
  schoolId: string | null
  createdAt: string
}

const LIMIT = 50

export default function AuditLogPanel() {
  const { userData } = useEduGestStore()
  const schoolId = getActiveSchoolId() || userData?.schoolId || ''
  const [entries, setEntries] = useState<AuditEntry[]>([])
  const [total, setTotal] = useState(0)
  const [offset, setOffset] = useState(0)
  const [action, setAction] = useState('')
  const [actionFilter, setActionFilter] = useState('')
  const [loading, setLoading] = useState(true)

  const fetchPage = useCallback(async () => {
    const params = new URLSearchParams({ limit: String(LIMIT), offset: String(offset) })
    if (schoolId) params.set('schoolId', schoolId)
    if (actionFilter.trim()) params.set('action', actionFilter.trim().toUpperCase())
    const res = await authFetch(`/api/audit?${params.toString()}`)
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    return res.json()
  }, [offset, actionFilter, schoolId])

  // Chargement dans l'effet SANS setState synchrone (rendus en cascade évités) :
  // l'état n'est mis à jour qu'une fois la réponse arrivée.
  useEffect(() => {
    let cancelled = false
    fetchPage()
      .then((json) => {
        if (cancelled) return
        setEntries(json.data || [])
        setTotal(json.total || 0)
      })
      .catch(() => {
        if (cancelled) return
        toast.error('Impossible de charger le journal d’audit')
        setEntries([])
      })
      .finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [fetchPage])

  const reload = async () => {
    setLoading(true)
    try {
      const json = await fetchPage()
      setEntries(json.data || [])
      setTotal(json.total || 0)
    } catch {
      toast.error('Impossible de charger le journal d’audit')
      setEntries([])
    } finally {
      setLoading(false)
    }
  }

  const exportCsv = () => {
    // Navigation même-origine : le cookie httpOnly accompagne la requête.
    const params = new URLSearchParams({ format: 'csv' })
    if (schoolId) params.set('schoolId', schoolId)
    if (actionFilter.trim()) params.set('action', actionFilter.trim().toUpperCase())
    window.open(`/api/audit?${params.toString()}`, '_blank')
  }

  return (
    <div className="bg-white border border-[oklch(90%_0.01_175)] rounded-2xl overflow-hidden shadow-sm">
      <div className="flex flex-wrap items-center gap-3 px-5 py-4 border-b border-[oklch(90%_0.01_175)]" style={{ background: IVORY }}>
        <div>
          <h3 className="text-sm font-bold" style={{ color: TEXT_PRIMARY }}>Journal d’audit</h3>
          <p className="text-[12px]" style={{ color: TEXT_MUTED_LUXE }}>
            {total} entrée{total > 1 ? 's' : ''} — actions du personnel sur cette école
          </p>
        </div>
        <div className="flex items-center gap-2 ml-auto">
          <form
            onSubmit={(e) => { e.preventDefault(); setOffset(0); setActionFilter(action) }}
            className="flex items-center gap-2"
          >
            <div className="relative">
              <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2" style={{ color: TEXT_MUTED_LUXE }} />
              <input
                value={action}
                onChange={(e) => setAction(e.target.value)}
                placeholder="Filtrer par action (ex: AUTH_LOGIN)"
                aria-label="Filtrer par action"
                className="pl-8 pr-3 py-1.5 border border-[oklch(90%_0.01_175)] rounded-lg text-[12px] outline-none focus:ring-2 focus:ring-[oklch(72%_0.15_65_/_0.3)]"
                style={{ width: 220 }}
              />
            </div>
          </form>
          <button
            type="button"
            onClick={reload}
            aria-label="Rafraîchir"
            className="w-8 h-8 grid place-items-center rounded-lg border border-[oklch(90%_0.01_175)] transition hover:bg-[oklch(97%_0.005_175)]"
          >
            <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
          </button>
          <button
            type="button"
            onClick={exportCsv}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[12px] font-semibold border transition hover:bg-[oklch(97%_0.005_175)]"
            style={{ borderColor: BORDER, color: TEXT_PRIMARY }}
          >
            <Download size={13} /> Export CSV
          </button>
        </div>
      </div>

      {loading ? (
        <div className="py-10 text-center text-[13px]" style={{ color: TEXT_MUTED_LUXE }}>Chargement…</div>
      ) : entries.length === 0 ? (
        <div className="py-10 text-center text-[13px]" style={{ color: TEXT_MUTED_LUXE }}>Aucune entrée pour ce filtre.</div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr style={{ background: IVORY }}>
                <th className="text-left text-[11px] font-semibold uppercase tracking-wider px-4 py-2.5" style={{ color: GOLD }}>Date</th>
                <th className="text-left text-[11px] font-semibold uppercase tracking-wider px-4 py-2.5" style={{ color: GOLD }}>Utilisateur</th>
                <th className="text-left text-[11px] font-semibold uppercase tracking-wider px-4 py-2.5" style={{ color: GOLD }}>Action</th>
                <th className="text-left text-[11px] font-semibold uppercase tracking-wider px-4 py-2.5" style={{ color: GOLD }}>Détails</th>
              </tr>
            </thead>
            <tbody>
              {entries.map((e) => (
                <tr key={e.id} className="border-b border-[oklch(90%_0.01_175)] last:border-0 hover:bg-[oklch(97%_0.005_175)] transition">
                  <td className="px-4 py-2.5 text-[12px] whitespace-nowrap" style={{ color: TEXT_MUTED_LUXE }}>
                    {new Date(e.createdAt).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })}
                  </td>
                  <td className="px-4 py-2.5 text-[12px]" style={{ color: TEXT_PRIMARY }}>
                    {e.userName || '—'}
                    <div className="text-[11px]" style={{ color: TEXT_MUTED_LUXE }}>{e.userRole}</div>
                  </td>
                  <td className="px-4 py-2.5 text-[12px] font-mono" style={{ color: TEXT_PRIMARY }}>{e.action}</td>
                  <td className="px-4 py-2.5 text-[12px]" style={{ color: TEXT_MUTED_LUXE }}>{e.details || `${e.entityType}${e.entityId ? ` · ${e.entityId}` : ''}`}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="flex items-center justify-between px-5 py-3 border-t border-[oklch(90%_0.01_175)]">
        <span className="text-[12px]" style={{ color: TEXT_MUTED_LUXE }}>
          {total === 0 ? '0' : `${offset + 1}–${Math.min(offset + LIMIT, total)}`} sur {total}
        </span>
        <div className="flex gap-2">
          <button
            type="button"
            disabled={offset === 0}
            onClick={() => setOffset(Math.max(offset - LIMIT, 0))}
            className="px-3 py-1.5 rounded-lg text-[12px] font-semibold border disabled:opacity-40"
            style={{ borderColor: BORDER, color: TEXT_PRIMARY }}
          >
            Précédent
          </button>
          <button
            type="button"
            disabled={offset + LIMIT >= total}
            onClick={() => setOffset(offset + LIMIT)}
            className="px-3 py-1.5 rounded-lg text-[12px] font-semibold border disabled:opacity-40"
            style={{ borderColor: BORDER, color: TEXT_PRIMARY }}
          >
            Suivant
          </button>
        </div>
      </div>
    </div>
  )
}
