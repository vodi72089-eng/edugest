'use client'

import { useEffect, useState } from 'react'
import { Cookie, X } from 'lucide-react'

/* Petit bandeau de consentement aux cookies : compact, une seule fois,
   choix mémorisé localement. Aucun script tiers n'est chargé avant le choix. */

const KEY = 'kelasi.cookieConsent'
const COOKIE = 'kelasi_consent'
/* Version du consentement : si la politique change, on redemande. */
const VERSION = 1
type Choice = 'accepted' | 'refused'

const isChoice = (v: unknown): v is Choice => v === 'accepted' || v === 'refused'

/** Double stockage : localStorage + cookie first-party. Le cookie survit à un
 *  nettoyage du stockage local (et inversement), donc le choix n'est pas
 *  redemandé à chaque redémarrage. */
function readConsent(): Choice | null {
  try {
    const raw = localStorage.getItem(KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as { v?: number; choice?: unknown }
      if (parsed?.v === VERSION && isChoice(parsed.choice)) return parsed.choice
    }
  } catch {
    /* stockage indisponible */
  }
  try {
    const match = document.cookie.match(new RegExp(`(?:^|; )${COOKIE}=([^;]*)`))
    if (!match) return null
    const raw = decodeURIComponent(match[1])
    const prefix = `v${VERSION}.`
    if (!raw.startsWith(prefix)) return null
    const value = raw.slice(prefix.length)
    return isChoice(value) ? value : null
  } catch {
    return null
  }
}
const INK = 'oklch(20% 0.024 200)'
const MUTED = 'oklch(45% 0.02 220)'
const LINE = 'oklch(90% 0.01 175)'

export default function CookieConsent() {
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    if (readConsent()) return
    // Seuil de Doherty : le bandeau arrive vite, sans bloquer la page.
    const timer = window.setTimeout(() => setVisible(true), 700)
    return () => window.clearTimeout(timer)
  }, [])

  const decide = (choice: Choice) => {
    try {
      localStorage.setItem(KEY, JSON.stringify({ v: VERSION, choice, at: Date.now() }))
    } catch {
      /* stockage indisponible */
    }
    try {
      const secure = window.location.protocol === 'https:' ? '; Secure' : ''
      document.cookie = `${COOKIE}=v${VERSION}.${choice}; Max-Age=31536000; Path=/; SameSite=Lax${secure}`
    } catch {
      /* cookies bloqués : le localStorage suffit */
    }
    setVisible(false)
  }

  if (!visible) return null

  return (
    <div
      role="dialog"
      aria-label="Consentement aux cookies"
      className="fixed inset-x-3 bottom-3 z-[80] mx-auto max-w-md rounded-2xl border p-4 sm:inset-x-auto sm:left-6 sm:bottom-6 sm:w-[400px]"
      style={{
        background: '#fff',
        borderColor: LINE,
        boxShadow: '0 18px 40px -20px oklch(20% 0.03 200 / 0.45)',
      }}
    >
      <div className="flex items-start gap-3">
        <span
          className="grid h-9 w-9 shrink-0 place-items-center rounded-xl"
          style={{ background: 'oklch(95% 0.05 65)', color: 'oklch(58% 0.13 62)' }}
        >
          <Cookie size={17} aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[13px] font-semibold" style={{ color: INK }}>
            Un cookie, jamais indigeste
          </p>
          <p className="mt-0.5 text-[12px] leading-relaxed" style={{ color: MUTED }}>
            Nous gardons seulement votre session et votre préférence
            d&apos;affichage. Rien n&apos;est revendu à personne.
          </p>
        </div>
        <button
          type="button"
          onClick={() => decide('refused')}
          aria-label="Fermer le bandeau"
          className="grid h-8 w-8 shrink-0 place-items-center rounded-lg transition hover:bg-black/5"
          style={{ color: MUTED }}
        >
          <X size={15} aria-hidden="true" />
        </button>
      </div>
      <div className="mt-3 flex gap-2">
        <button
          type="button"
          onClick={() => decide('refused')}
          className="min-h-10 flex-1 rounded-xl border px-3 py-2 text-[12.5px] font-semibold transition hover:bg-black/[0.03]"
          style={{ borderColor: LINE, color: INK }}
        >
          Refuser
        </button>
        <button
          type="button"
          onClick={() => decide('accepted')}
          className="min-h-10 flex-1 rounded-xl px-3 py-2 text-[12.5px] font-bold transition hover:brightness-105"
          style={{ background: 'oklch(72% 0.15 65)', color: '#0a0f0d' }}
        >
          Tout accepter
        </button>
      </div>
    </div>
  )
}
