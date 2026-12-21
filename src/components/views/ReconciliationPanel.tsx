'use client'

import { useState } from 'react'
import { authFetch } from '@/lib/store'
import { GOLD, TEXT_PRIMARY, TEXT_MUTED_LUXE, DANGER, SUCCESS, BORDER } from '@/lib/constants'
import { X, RefreshCw, AlertTriangle } from 'lucide-react'

// Rapprochement Mobile Money (API /api/payment-transactions/reconcile).
// Colle un relevé opérateur (M-Pesa / Orange Money / Airtel) en CSV : l'app le
// confronte aux transactions enregistrées et signale doublons, écarts de
// montant, conflits de statut et lignes sans correspondance. Lecture seule.

interface ReconcileLine {
  line: number
  reference: string
  amount: number | null
  currency: string | null
  phone: string
  classification: string
  message: string | null
  transaction?: { id: string; reference: string; gatewayType: string; amount: number; currency: string; status: string; customerName: string | null; initiatedAt: string }
}

interface ReconcileSummary {
  statementLines: number
  matched: number
  matchedExact: number
  matchedFuzzy: number
  amountMismatch: number
  statusConflict: number
  duplicateStatement: number
  unmatchedStatement: number
  unmatchedTransactions: number
}

const LABELS: Record<string, { label: string; color: string }> = {
  MATCHED: { label: 'Correspond', color: SUCCESS },
  MATCHED_FUZZY: { label: 'Correspond (approx.)', color: 'oklch(55% 0.12 60)' },
  MATCHED_PENDING: { label: 'Correspond · en attente', color: 'oklch(55% 0.12 60)' },
  AMOUNT_MISMATCH: { label: 'Montant différent', color: DANGER },
  STATUS_CONFLICT: { label: 'Conflit de statut', color: DANGER },
  DUPLICATE_STATEMENT: { label: 'Doublon dans le relevé', color: DANGER },
  UNMATCHED_STATEMENT: { label: 'Sans transaction', color: 'oklch(45% 0.02 250)' },
}

export default function ReconciliationPanel({ schoolId, onClose }: { schoolId: string; onClose: () => void }) {
  const [csv, setCsv] = useState('')
  const [loading, setLoading] = useState(false)
  const [result, setResult] = useState<{ summary: ReconcileSummary; lines: ReconcileLine[]; unmatchedTransactions: Array<{ id: string; reference: string; amount: number; currency: string; status: string; customerName: string | null }> } | null>(null)
  const [error, setError] = useState('')

  async function analyze() {
    if (!csv.trim()) { setError('Collez d’abord le relevé de l’opérateur (CSV)'); return }
    setLoading(true); setError('')
    try {
      const res = await authFetch('/api/payment-transactions/reconcile', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ schoolId, csv }),
      })
      const j = await res.json()
      if (!res.ok) { setError(j.error || 'Analyse refusée'); return }
      setResult(j.data)
    } catch {
      setError('Erreur réseau pendant l’analyse')
    } finally { setLoading(false) }
  }

  const inputCls = 'w-full mt-1 px-3 py-2 border border-[oklch(90%_0.01_175)] rounded-xl text-sm outline-none focus:ring-2 focus:ring-[oklch(72%_0.15_65_/_0.3)] focus:border-[oklch(72%_0.15_65_/_0.5)]'

  return (
    <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="reconcile-title"
        className="bg-white rounded-2xl p-6 w-full max-w-3xl max-h-[90vh] overflow-y-auto shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-2">
          <h2 id="reconcile-title" className="text-lg font-bold" style={{ color: TEXT_PRIMARY }}>Rapprochement Mobile Money</h2>
          <button onClick={onClose} aria-label="Fermer"><X size={18} /></button>
        </div>
        <p className="text-[13px] mb-4 leading-relaxed" style={{ color: TEXT_MUTED_LUXE }}>
          Collez le relevé de l’opérateur (M-Pesa, Orange Money, Airtel) au format CSV. Colonnes reconnues : référence, montant, devise, téléphone, date.
          Aucune écriture n’est faite : l’analyse sert à repérer ce qui cloche.
        </p>

        <label htmlFor="reconcile-csv" className="text-sm font-medium" style={{ color: TEXT_PRIMARY }}>Relevé opérateur</label>
        <textarea
          id="reconcile-csv"
          value={csv}
          onChange={(e) => { setCsv(e.target.value); setResult(null) }}
          rows={6}
          spellCheck={false}
          placeholder={'date,reference,montant,devise,telephone\n2026-12-19,MPESA12345,50000,CDF,+243810000000'}
          className={`${inputCls} font-mono text-xs mb-3`}
        />

        <div className="flex items-center gap-3 mb-4">
          <button
            type="button"
            onClick={analyze}
            disabled={loading}
            className="edu-gold-cta inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold disabled:opacity-50"
          >
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} /> Analyser le relevé
          </button>
          {error && <span className="text-[13px] flex items-center gap-1.5" style={{ color: DANGER }}><AlertTriangle size={14} /> {error}</span>}
        </div>

        {result && (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-2 text-[12.5px]">
              {[
                ['Lignes', result.summary.statementLines, TEXT_PRIMARY],
                ['Correspondances', result.summary.matched, SUCCESS],
                ['Montants différents', result.summary.amountMismatch, DANGER],
                ['Conflits de statut', result.summary.statusConflict, DANGER],
                ['Doublons relevé', result.summary.duplicateStatement, DANGER],
                ['Sans transaction', result.summary.unmatchedStatement, 'oklch(45% 0.02 250)'],
                ['Transactions sans relevé', result.summary.unmatchedTransactions, 'oklch(45% 0.02 250)'],
              ].map(([label, val, color]) => (
                <span key={String(label)} className="px-2.5 py-1 rounded-lg border" style={{ borderColor: BORDER, color: color as string }}>
                  <b>{String(val)}</b> {label}
                </span>
              ))}
            </div>

            <div className="border border-[oklch(90%_0.01_175)] rounded-xl overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-[12.5px]">
                  <thead>
                    <tr style={{ background: '#faf8f4' }}>
                      <th className="text-left px-3 py-2 font-semibold" style={{ color: GOLD }}>Ligne</th>
                      <th className="text-left px-3 py-2 font-semibold" style={{ color: GOLD }}>Référence / montant</th>
                      <th className="text-left px-3 py-2 font-semibold" style={{ color: GOLD }}>Classement</th>
                      <th className="text-left px-3 py-2 font-semibold" style={{ color: GOLD }}>Détail</th>
                    </tr>
                  </thead>
                  <tbody>
                    {result.lines.map((l, i) => {
                      const info = LABELS[l.classification] || { label: l.classification, color: TEXT_MUTED_LUXE }
                      return (
                        <tr key={i} className="border-t border-[oklch(90%_0.01_175)]">
                          <td className="px-3 py-2" style={{ color: TEXT_MUTED_LUXE }}>{l.line}</td>
                          <td className="px-3 py-2" style={{ color: TEXT_PRIMARY }}>
                            <span className="font-mono">{l.reference || '—'}</span>
                            {l.amount !== null && <span className="ml-2">{l.amount} {l.currency || ''}</span>}
                          </td>
                          <td className="px-3 py-2 font-semibold" style={{ color: info.color }}>{info.label}</td>
                          <td className="px-3 py-2" style={{ color: TEXT_MUTED_LUXE }}>
                            {l.message || (l.transaction ? `${l.transaction.gatewayType} · ${l.transaction.status} · ${l.transaction.customerName || ''}` : '')}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {result.unmatchedTransactions.length > 0 && (
              <div>
                <h3 className="text-sm font-semibold mb-2" style={{ color: TEXT_PRIMARY }}>Transactions de l’app absentes du relevé</h3>
                <ul className="text-[12.5px] space-y-1 max-h-40 overflow-y-auto" style={{ color: TEXT_MUTED_LUXE }}>
                  {result.unmatchedTransactions.map((t) => (
                    <li key={t.id}>
                      <span className="font-mono">{t.reference}</span> · {t.amount} {t.currency} · {t.status} · {t.customerName || 'client inconnu'}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
