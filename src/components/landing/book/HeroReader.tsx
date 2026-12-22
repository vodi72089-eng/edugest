'use client'

import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import gsap from 'gsap'
import { X } from 'lucide-react'
import {
  PageSommaire,
  PageCh1,
  PageCh1b,
  PageCh2,
  PageCh2b,
  PageCh3,
  PageCh3b,
  PageCh4,
  PageCh4b,
  PageEpilogue,
  SPREAD_LABELS,
} from './book-pages'

/* ──────────────────────────────────────────────────────────────────────────
 * Le livre ouvert du hero : une fois la couverture ouverte (séquence
 * Blender « open »), ce lecteur prend le relais. Le livre HTML est lisible
 * d'emblée (tous les mots visibles) et se feuillete :
 *   - glisser la page droite vers la gauche → page suivante ;
 *   - glisser la page gauche vers la droite → page précédente ;
 *   - clic simple sur un côté, molette, flèches ← → ou pastilles 01–05.
 * Repli (≤ 900px ou mouvement réduit) : pages empilées, défilement vertical.
 * ────────────────────────────────────────────────────────────────────────── */

const LEAF_PAGES: Array<{ front: ReactNode; back: ReactNode }> = [
  { front: <PageCh1 />, back: <PageCh1b /> },
  { front: <PageCh2 />, back: <PageCh2b /> },
  { front: <PageCh3 />, back: <PageCh3b /> },
  { front: <PageCh4 />, back: <PageCh4b /> },
]

const LAST = LEAF_PAGES.length
const FLAT_QUERY = '(max-width: 900px), (prefers-reduced-motion: reduce)'
const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v)

type DragState = {
  id: number
  k: number
  dir: 1 | -1
  startX: number
  lastX: number
  lastT: number
  span: number
  moved: boolean
  t: number
}

export default function HeroReader({
  open,
  onClose,
  onCreate,
  onLogin,
  onPricing,
}: {
  open: boolean
  onClose: () => void
  onCreate: () => void
  onLogin: () => void
  onPricing: () => void
}) {
  const rootRef = useRef<HTMLDivElement>(null)
  const innerRef = useRef<HTMLDivElement>(null)
  const closeRef = useRef<HTMLButtonElement>(null)
  const [spread, setSpread] = useState(0)

  const openRef = useRef(open)
  const onCloseRef = useRef(onClose)

  const apiRef = useRef<{ go: (next: number, dur?: number) => void; reset: () => void } | null>(
    null,
  )

  useEffect(() => {
    openRef.current = open
  }, [open])

  useEffect(() => {
    onCloseRef.current = onClose
  }, [onClose])

  useEffect(() => {
    const root = rootRef.current
    const inner = innerRef.current
    if (!root || !inner) return
    const book = inner.closest<HTMLElement>('.bl-hero__book') ?? inner

    const leafEls = Array.from(inner.querySelectorAll<HTMLElement>('[data-leaf]')).sort(
      (a, b) => Number(a.dataset.leaf) - Number(b.dataset.leaf),
    )
    if (leafEls.length === 0) return

    const angles = leafEls.map(() => 0)
    const tweens: gsap.core.Tween[] = []
    let current = 0
    let lock = false
    let lockTimer = 0
    let drag: DragState | null = null

    const isFlat = () => window.matchMedia(FLAT_QUERY).matches

    const render = () => {
      let shadeL = 0
      let shadeR = 0
      leafEls.forEach((leaf, i) => {
        const k = i + 1
        const a = angles[i]
        const t = clamp01(-a / 180)
        leaf.style.transform = `rotateY(${a.toFixed(2)}deg)`
        leaf.style.zIndex = String(t <= 0 ? 20 - k : t >= 1 ? k : 30)
        shadeR += 0.55 * Math.sin(Math.PI * t)
        shadeL += 0.38 * Math.sin(Math.PI * t)
      })
      inner.style.setProperty('--shade-l', Math.min(1, shadeL).toFixed(3))
      inner.style.setProperty('--shade-r', Math.min(1, shadeR).toFixed(3))
    }

    const killTweens = () => {
      while (tweens.length) tweens.pop()!.kill()
    }

    const setLock = (ms: number) => {
      lock = true
      window.clearTimeout(lockTimer)
      lockTimer = window.setTimeout(() => {
        lock = false
      }, ms)
    }

    const go = (next: number, dur = 0.8) => {
      const target = Math.max(0, Math.min(LAST, next))
      if (target === current) return
      if (isFlat()) {
        current = target
        setSpread(target)
        return
      }
      killTweens()
      const from = current
      current = target
      setSpread(target)
      const forward = target > from
      const moving: number[] = []
      for (let i = 0; i < leafEls.length; i++) {
        const dest = i + 1 <= target ? -180 : 0
        if (Math.abs(angles[i] - dest) > 0.01) moving.push(i)
      }
      moving.sort((a, b) => (forward ? a - b : b - a))
      const step = moving.length > 1 ? 0.14 : 0
      setLock((dur + (Math.max(1, moving.length) - 1) * step) * 1000 + 80)
      moving.forEach((i, idx) => {
        const dest = i + 1 <= target ? -180 : 0
        const tw = gsap.to(angles, {
          [i]: dest,
          duration: dur,
          delay: idx * step,
          ease: 'power2.inOut',
          onUpdate: render,
          onComplete: () => {
            angles[i] = dest
            render()
          },
        })
        tweens.push(tw)
      })
      render()
    }

    const settle = (k: number, dest: number, dur: number, nextSpread: number | null) => {
      killTweens()
      setLock(dur * 1000 + 80)
      const apply = () => {
        angles[k - 1] = dest
        render()
        if (nextSpread !== null) {
          current = nextSpread
          setSpread(nextSpread)
        }
      }
      if (nextSpread !== null) {
        current = nextSpread
        setSpread(nextSpread)
      }
      tweens.push(
        gsap.to(angles, {
          [k - 1]: dest,
          duration: dur,
          ease: 'power2.out',
          onUpdate: render,
          onComplete: apply,
        }),
      )
    }

    const reset = () => {
      killTweens()
      drag = null
      book.classList.remove('is-grabbing')
      window.clearTimeout(lockTimer)
      lock = false
      current = 0
      setSpread(0)
      angles.fill(0)
      render()
    }
    apiRef.current = { go, reset }

    const onDown = (e: PointerEvent) => {
      if (!openRef.current || isFlat()) return
      if (e.pointerType === 'mouse' && e.button !== 0) return
      const target = e.target as HTMLElement | null
      if (target?.closest('button, a, input, select, textarea, label')) return
      const rect = book.getBoundingClientRect()
      if (rect.width <= 0) return
      const rel = (e.clientX - rect.left) / rect.width
      let dir: 1 | -1
      if (rel >= 0.5) {
        if (current >= LAST) return
        dir = 1
      } else {
        if (current <= 0) return
        dir = -1
      }
      killTweens()
      lock = false
      drag = {
        id: e.pointerId,
        k: dir === 1 ? current + 1 : current,
        dir,
        startX: e.clientX,
        lastX: e.clientX,
        lastT: performance.now(),
        span: Math.max(110, rect.width * 0.4),
        moved: false,
        t: 0,
      }
      try {
        book.setPointerCapture(e.pointerId)
      } catch {
        /* capture pointeur optionnelle */
      }
      book.classList.add('is-grabbing')
    }

    const onMove = (e: PointerEvent) => {
      if (!drag || e.pointerId !== drag.id) return
      const dx = e.clientX - drag.startX
      if (!drag.moved && Math.abs(dx) < 5) return
      drag.moved = true
      drag.lastX = e.clientX
      drag.lastT = performance.now()
      const raw = drag.dir === 1 ? -dx / drag.span : dx / drag.span
      drag.t = clamp01(raw)
      angles[drag.k - 1] = drag.dir === 1 ? -180 * drag.t : -180 + 180 * drag.t
      render()
    }

    const endDrag = (e: PointerEvent, cancel = false) => {
      if (!drag || e.pointerId !== drag.id) return
      const d = drag
      drag = null
      book.classList.remove('is-grabbing')
      try {
        book.releasePointerCapture(e.pointerId)
      } catch {
        /* capture pointeur optionnelle */
      }
      if (!d.moved) {
        // Clic simple : tourner la page du côté touché.
        go(d.dir === 1 ? current + 1 : current - 1, 0.62)
        return
      }
      if (cancel) {
        settle(d.k, d.dir === 1 ? 0 : -180, 0.38, null)
        return
      }
      if (d.t >= 0.3) {
        const next = d.dir === 1 ? current + 1 : current - 1
        const remaining = d.dir === 1 ? 1 - d.t : d.t
        settle(d.k, d.dir === 1 ? -180 : 0, 0.26 + 0.34 * remaining, next)
      } else {
        settle(d.k, d.dir === 1 ? 0 : -180, 0.38, null)
      }
    }

    const onUp = (e: PointerEvent) => endDrag(e)
    const onCancel = (e: PointerEvent) => endDrag(e, true)

    const onWheel = (e: WheelEvent) => {
      if (!openRef.current || isFlat() || lock) return
      if (Math.abs(e.deltaY) < 12) return
      e.preventDefault()
      go(current + (e.deltaY > 0 ? 1 : -1), 0.72)
    }

    const onKey = (e: KeyboardEvent) => {
      if (!openRef.current) return
      if (e.key === 'Escape') {
        e.preventDefault()
        onCloseRef.current()
      } else if (e.key === 'ArrowRight' || e.key === 'PageDown') {
        e.preventDefault()
        go(current + 1)
      } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
        e.preventDefault()
        go(current - 1)
      }
    }

    book.addEventListener('pointerdown', onDown)
    book.addEventListener('pointermove', onMove)
    book.addEventListener('pointerup', onUp)
    book.addEventListener('pointercancel', onCancel)
    root.addEventListener('wheel', onWheel, { passive: false })
    window.addEventListener('keydown', onKey)

    return () => {
      killTweens()
      window.clearTimeout(lockTimer)
      book.removeEventListener('pointerdown', onDown)
      book.removeEventListener('pointermove', onMove)
      book.removeEventListener('pointerup', onUp)
      book.removeEventListener('pointercancel', onCancel)
      root.removeEventListener('wheel', onWheel)
      window.removeEventListener('keydown', onKey)
      apiRef.current = null
      leafEls.forEach((leaf) => {
        leaf.style.transform = ''
        leaf.style.zIndex = ''
      })
      inner.style.removeProperty('--shade-l')
      inner.style.removeProperty('--shade-r')
    }
  }, [])

  /* Ouverture / fermeture : inertie de la page d'arrière-plan et focus. */
  useEffect(() => {
    const root = rootRef.current
    if (!root) return
    root.toggleAttribute('inert', !open)
    if (open) {
      apiRef.current?.reset()
      const t = window.setTimeout(() => closeRef.current?.focus({ preventScroll: true }), 60)
      return () => window.clearTimeout(t)
    }
  }, [open])

  return (
    <div
      ref={rootRef}
      className={`bl-hero__reader${open ? ' is-open' : ''}`}
      role="dialog"
      aria-modal="true"
      aria-hidden={!open}
      aria-label="Le registre Kelasi 360 — feuilletez le livre"
    >
      <header className="bl-hero__reader-head">
        <div className="bl-hero__reader-title">
          <span className="bl-hero__reader-kicker">
            {SPREAD_LABELS[spread].kicker}
          </span>
          <span className="bl-hero__reader-name font-playfair">
            {SPREAD_LABELS[spread].title}
          </span>
        </div>
        <button
          ref={closeRef}
          type="button"
          className="bl-hero__reader-close"
          onClick={() => onCloseRef.current()}
          aria-label="Fermer le livre"
          title="Fermer le livre (Échap)"
        >
          <X size={17} aria-hidden="true" />
          <span>Fermer</span>
        </button>
      </header>

      <div className="bl-hero__reader-stage">
        <div className="bl-book bl-hero__book">
          <div className="bl-book__cover" aria-hidden="true" />
          <div className="bl-book__stack bl-book__stack--l" aria-hidden="true" />
          <div className="bl-book__stack bl-book__stack--r" aria-hidden="true" />
          <div className="bl-book__inner" ref={innerRef}>
            <div className="bl-sheet bl-sheet--left" data-page="0">
              <PageSommaire />
            </div>

            {LEAF_PAGES.map((lp, i) => (
              <div className="bl-leaf" data-leaf={i + 1} key={i}>
                <div
                  className="bl-leaf__face bl-leaf__face--front"
                  data-page={2 * (i + 1) - 1}
                >
                  {lp.front}
                </div>
                <div
                  className="bl-leaf__face bl-leaf__face--back"
                  data-page={2 * (i + 1)}
                >
                  {lp.back}
                </div>
              </div>
            ))}

            <div className="bl-sheet bl-sheet--right" data-page="9">
              <PageEpilogue
                onCreate={onCreate}
                onLogin={onLogin}
                onPricing={onPricing}
              />
            </div>

            <div className="bl-book__shade bl-book__shade--l" aria-hidden="true" />
            <div className="bl-book__shade bl-book__shade--r" aria-hidden="true" />
            <div className="bl-book__gutter" aria-hidden="true" />
          </div>
        </div>
      </div>

      <footer className="bl-hero__reader-foot">
        <nav className="bl-hero__reader-rail" aria-label="Chapitres du livre">
          {SPREAD_LABELS.map((sp, j) => (
            <button
              key={sp.kicker}
              type="button"
              className={`bl-hero__reader-dot${j === spread ? ' is-active' : ''}`}
              onClick={() => apiRef.current?.go(j)}
              aria-label={`Aller à : ${sp.kicker} — ${sp.title}`}
              aria-current={j === spread ? 'step' : undefined}
            >
              <span>{String(j + 1).padStart(2, '0')}</span>
            </button>
          ))}
        </nav>
        <span className="bl-hero__reader-count">
          {String(spread + 1).padStart(2, '0')} / 05
        </span>
        <span className="bl-hero__reader-hint bl-hero__reader-hint--desk">
          Glissez la page pour tourner · molette ou flèches · Échap pour fermer
        </span>
        <span className="bl-hero__reader-hint bl-hero__reader-hint--flat">
          Faites défiler pour lire chaque page
        </span>
      </footer>
    </div>
  )
}
