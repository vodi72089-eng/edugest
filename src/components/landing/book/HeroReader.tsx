'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import gsap from 'gsap'
import { ChevronLeft, ChevronRight, X } from 'lucide-react'
import {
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
import { playPageTurn } from './book-sfx'

/* ──────────────────────────────────────────────────────────────────────────
 * Le livre ouvert du hero : une fois la couverture ouverte (séquence
 * Blender « open »), ce lecteur prend le relais. Le livre HTML est lisible
 * d'emblée (tous les mots visibles) et se feuillete :
 *   - glisser la page droite vers la gauche → page suivante ;
 *   - glisser la page gauche vers la droite → page précédente ;
 *   - clic simple sur un côté, molette, flèches ← → ou pastilles 01–05.
 * Mobile (≤ 900px) : le livre devient un volume portrait à page unique
 * (couverture, dos, feuilletage 3D au glissement ou au toucher), pour rester
 * un vrai livre et non une liste de cartes. Mouvement réduit : pages empilées.
 * ────────────────────────────────────────────────────────────────────────── */

const LEAF_PAGES: Array<{ front: ReactNode; back: ReactNode }> = [
  { front: <PageCh1 />, back: <PageCh1b /> },
  { front: <PageCh2 />, back: <PageCh2b /> },
  { front: <PageCh3 />, back: <PageCh3b /> },
  { front: <PageCh4 />, back: <PageCh4b /> },
]

const LAST = LEAF_PAGES.length
/* Le sommaire n'est plus une page : le livre s'ouvre directement sur le
   chapitre I. Pages mobiles = Ch1, Ch1b, Ch2, Ch2b, Ch3, Ch3b, Ch4, Ch4b,
   Épilogue → le dernier index est LAST * 2. */
const LAST_PAGE = LAST * 2
const FLAT_QUERY = '(max-width: 900px), (prefers-reduced-motion: reduce)'
const SINGLE_QUERY = '(max-width: 900px) and (prefers-reduced-motion: no-preference)'
const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v)

type Mode = 'wide' | 'single' | 'flat'

type MbDrag = {
  id: number
  startX: number
  startY: number
  dir: 0 | 1 | -1
  t: number
  moved: boolean
}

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
  const mBookRef = useRef<HTMLDivElement>(null)
  const mStackRef = useRef<HTMLDivElement>(null)
  const [spread, setSpread] = useState(0)
  const [page, setPage] = useState(0)
  const [mode, setMode] = useState<Mode>('wide')

  const openRef = useRef(open)
  const onCloseRef = useRef(onClose)
  const modeRef = useRef<Mode>('wide')

  const apiRef = useRef<{ go: (next: number, dur?: number) => void; reset: () => void } | null>(
    null,
  )
  const mbApiRef = useRef<{
    turn: (dir: 1 | -1, dur?: number) => void
    goPage: (n: number) => void
    reset: () => void
  } | null>(null)

  useEffect(() => {
    openRef.current = open
  }, [open])

  useEffect(() => {
    onCloseRef.current = onClose
  }, [onClose])

  /* Mode d'affichage : livre large (desktop), livre portrait à page unique
     (mobile), ou pages empilées (mouvement réduit / repli). */
  useEffect(() => {
    const single = window.matchMedia(SINGLE_QUERY)
    const narrow = window.matchMedia('(max-width: 900px)')
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)')
    const sync = () => {
      const m: Mode = single.matches ? 'single' : narrow.matches || reduce.matches ? 'flat' : 'wide'
      modeRef.current = m
      setMode(m)
    }
    sync()
    single.addEventListener('change', sync)
    narrow.addEventListener('change', sync)
    reduce.addEventListener('change', sync)
    return () => {
      single.removeEventListener('change', sync)
      narrow.removeEventListener('change', sync)
      reduce.removeEventListener('change', sync)
    }
  }, [])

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
      // Un feuillet (ou plusieurs) se tourne : léger frouch de papier.
      playPageTurn(Math.abs(target - current) > 1 ? 1.1 : 0.95)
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
      // Glissement relâché au-delà du seuil : la page se tourne pour de bon.
      if (nextSpread !== null) playPageTurn(0.9)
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
        if (modeRef.current === 'single') mbApiRef.current?.turn(1)
        else go(current + 1)
      } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
        e.preventDefault()
        if (modeRef.current === 'single') mbApiRef.current?.turn(-1)
        else go(current - 1)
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

  /* Moteur du livre mobile : une feuille = une page portrait ; la page
     courante se rabat à gauche en 3D (rotateY jusqu'à -108°) et révèle la
     suivante. Glissement, toucher gauche/droite, boutons ou rail. */
  useEffect(() => {
    const book = mBookRef.current
    const stack = mStackRef.current
    if (!book || !stack) return
    const sheets = Array.from(stack.querySelectorAll<HTMLElement>('[data-mpage]')).sort(
      (a, b) => Number(a.dataset.mpage) - Number(b.dataset.mpage),
    )
    const shade = stack.querySelector<HTMLElement>('.bl-mbook__shade')
    if (sheets.length === 0) return

    const total = sheets.length
    const TURN = -108
    const angles = sheets.map(() => 0)
    const tweens: gsap.core.Tween[] = []
    let current = 0
    let floor = 0
    let live = -1
    let lock = false
    let lockTimer = 0
    let drag: MbDrag | null = null

    const active = () => openRef.current && modeRef.current === 'single'

    const render = () => {
      sheets.forEach((s, i) => {
        s.style.transform = `rotateY(${angles[i].toFixed(2)}deg)`
        s.style.zIndex = String(30 - i)
        s.style.visibility = i >= floor || i === live ? 'visible' : 'hidden'
      })
      if (shade) {
        const a = live >= 0 ? angles[live] : 0
        const t = Math.min(1, Math.abs(a) / Math.abs(TURN))
        shade.style.opacity = (live >= 0 ? Math.sin(Math.PI * t) * 0.5 : 0).toFixed(3)
      }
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

    const settle = (k: number, dest: number, dur: number, commit: number | null) => {
      killTweens()
      live = k
      if (commit !== null) playPageTurn(0.88)
      setLock(dur * 1000 + 60)
      tweens.push(
        gsap.to(angles, {
          [k]: dest,
          duration: dur,
          ease: 'power2.out',
          onUpdate: render,
          onComplete: () => {
            angles[k] = dest
            live = -1
            if (commit !== null) {
              current = commit
              floor = commit
              setPage(commit)
            }
            render()
          },
        }),
      )
    }

    const goPage = (target: number, dur = 0.6) => {
      const next = Math.max(0, Math.min(total - 1, target))
      if (next === current || lock) return
      killTweens()
      window.clearTimeout(lockTimer)
      const from = current
      playPageTurn(next > from ? 1 : 0.9)
      current = next
      setPage(next)
      if (next > from) {
        const list: number[] = []
        for (let k = from; k < next; k++) list.push(k)
        const step = list.length > 1 ? 0.16 : 0
        setLock((dur + (list.length - 1) * step) * 1000 + 70)
        list.forEach((k, idx) => {
          tweens.push(
            gsap.to(angles, {
              [k]: TURN,
              duration: dur,
              delay: idx * step,
              ease: 'power2.inOut',
              onStart: () => {
                if (idx > 0 || live < 0) live = k
              },
              onUpdate: render,
              onComplete: () => {
                angles[k] = TURN
                if (idx === list.length - 1) {
                  floor = next
                  live = -1
                }
                render()
              },
            }),
          )
        })
        render()
      } else {
        floor = next
        const list: number[] = []
        for (let k = from - 1; k >= next; k--) list.push(k)
        const step = list.length > 1 ? 0.16 : 0
        setLock((dur + (list.length - 1) * step) * 1000 + 70)
        list.forEach((k, idx) => {
          tweens.push(
            gsap.to(angles, {
              [k]: 0,
              duration: dur,
              delay: idx * step,
              ease: 'power2.inOut',
              onStart: () => {
                live = k
              },
              onUpdate: render,
              onComplete: () => {
                angles[k] = 0
                if (idx === list.length - 1) live = -1
                render()
              },
            }),
          )
        })
        render()
      }
    }

    const turn = (dir: 1 | -1, dur?: number) => {
      if (lock) return
      goPage(current + dir, dur ?? 0.58)
    }

    const reset = () => {
      killTweens()
      drag = null
      book.classList.remove('is-dragging')
      window.clearTimeout(lockTimer)
      lock = false
      current = 0
      floor = 0
      live = -1
      setPage(0)
      angles.fill(0)
      render()
    }
    mbApiRef.current = { turn, goPage, reset }

    const onDown = (e: PointerEvent) => {
      if (!active() || lock) return
      if (e.pointerType === 'mouse' && e.button !== 0) return
      const target = e.target as HTMLElement | null
      if (target?.closest('button, a, input, select, textarea, label')) return
      const rect = book.getBoundingClientRect()
      if (rect.width <= 0) return
      drag = {
        id: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        dir: 0,
        t: 0,
        moved: false,
      }
      try {
        book.setPointerCapture(e.pointerId)
      } catch {
        /* capture pointeur optionnelle */
      }
    }

    const onMove = (e: PointerEvent) => {
      if (!drag || e.pointerId !== drag.id) return
      const dx = e.clientX - drag.startX
      const dy = e.clientY - drag.startY
      if (!drag.moved) {
        if (Math.abs(dx) < 7) return
        if (Math.abs(dy) > Math.abs(dx) * 1.2) return
        const dir: 1 | -1 = dx < 0 ? 1 : -1
        if (dir === 1 && current >= total - 1) return
        if (dir === -1 && current <= 0) return
        drag.dir = dir
        drag.moved = true
        book.classList.add('is-dragging')
      }
      if (drag.dir === 0) return
      const rect = book.getBoundingClientRect()
      const span = Math.max(96, rect.width * 0.55)
      const raw = drag.dir === 1 ? -dx / span : dx / span
      drag.t = clamp01(raw)
      const k = drag.dir === 1 ? current : current - 1
      live = k
      angles[k] = drag.dir === 1 ? TURN * drag.t : TURN * (1 - drag.t)
      render()
    }

    const endDrag = (e: PointerEvent, cancel = false) => {
      if (!drag || e.pointerId !== drag.id) return
      const d = drag
      drag = null
      book.classList.remove('is-dragging')
      try {
        book.releasePointerCapture(e.pointerId)
      } catch {
        /* capture pointeur optionnelle */
      }
      if (!d.moved || d.dir === 0) {
        // Toucher simple : moitié droite → page suivante, gauche → précédente.
        const rect = book.getBoundingClientRect()
        const rel = rect.width > 0 ? (e.clientX - rect.left) / rect.width : 0.5
        turn(rel >= 0.5 ? 1 : -1, 0.55)
        return
      }
      const k = d.dir === 1 ? current : current - 1
      if (!cancel && d.t >= 0.28) {
        const remaining = 1 - d.t
        const dur = 0.18 + 0.32 * remaining
        settle(k, d.dir === 1 ? TURN : 0, dur, d.dir === 1 ? current + 1 : current - 1)
      } else {
        settle(k, d.dir === 1 ? 0 : TURN, 0.3, null)
      }
    }

    const onUp = (e: PointerEvent) => endDrag(e)
    const onCancel = (e: PointerEvent) => endDrag(e, true)

    book.addEventListener('pointerdown', onDown)
    book.addEventListener('pointermove', onMove)
    book.addEventListener('pointerup', onUp)
    book.addEventListener('pointercancel', onCancel)

    return () => {
      killTweens()
      window.clearTimeout(lockTimer)
      book.removeEventListener('pointerdown', onDown)
      book.removeEventListener('pointermove', onMove)
      book.removeEventListener('pointerup', onUp)
      book.removeEventListener('pointercancel', onCancel)
      mbApiRef.current = null
      sheets.forEach((s) => {
        s.style.transform = ''
        s.style.zIndex = ''
        s.style.visibility = ''
      })
      if (shade) shade.style.opacity = ''
    }
  }, [])

  /* Ouverture / fermeture : inertie de la page d'arrière-plan et focus. */
  useEffect(() => {
    const root = rootRef.current
    if (!root) return
    root.toggleAttribute('inert', !open)
    if (open) {
      apiRef.current?.reset()
      mbApiRef.current?.reset()
      const t = window.setTimeout(() => closeRef.current?.focus({ preventScroll: true }), 60)
      return () => window.clearTimeout(t)
    }
  }, [open])

  const mobilePages = useMemo<ReactNode[]>(
    () => [
      <PageCh1 key="m1" />,
      <PageCh1b key="m2" />,
      <PageCh2 key="m3" />,
      <PageCh2b key="m4" />,
      <PageCh3 key="m5" />,
      <PageCh3b key="m6" />,
      <PageCh4 key="m7" />,
      <PageCh4b key="m8" />,
      <PageEpilogue key="m9" onCreate={onCreate} onLogin={onLogin} onPricing={onPricing} />,
    ],
    [onCreate, onLogin, onPricing],
  )

  const isSingle = mode === 'single'
  const shownSpread = isSingle ? Math.min(LAST, Math.floor(page / 2)) : spread
  const atStart = isSingle ? page <= 0 : spread <= 0
  const atEnd = isSingle ? page >= LAST_PAGE : spread >= LAST

  const stepPage = (dir: 1 | -1) => {
    if (modeRef.current === 'single') {
      mbApiRef.current?.turn(dir)
    } else {
      apiRef.current?.go(spread + dir)
    }
  }
  const goSpread = (j: number) => {
    if (modeRef.current === 'single') mbApiRef.current?.goPage(j * 2)
    else apiRef.current?.go(j)
  }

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
            {SPREAD_LABELS[shownSpread].kicker}
          </span>
          <span className="bl-hero__reader-name font-playfair">
            {SPREAD_LABELS[shownSpread].title}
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
            {/* Page de garde vide : le contenu commence à droite, chapitre I. */}
            <div className="bl-sheet bl-sheet--left" data-page="0" aria-hidden="true" />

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

        {/* Livre mobile : page unique en portrait, feuilletage 3D. */}
        <div className="bl-mbook" ref={mBookRef}>
          <div className="bl-mbook__stack" ref={mStackRef}>
            {mobilePages.map((p, i) => (
              <div className="bl-mbook__sheet" data-mpage={i} key={i}>
                {p}
              </div>
            ))}
            <div className="bl-mbook__shade" aria-hidden="true" />
          </div>
          <div className="bl-mbook__spine" aria-hidden="true" />
        </div>
      </div>

      <footer className="bl-hero__reader-foot">
        <button
          type="button"
          className="bl-hero__reader-nav"
          onClick={() => stepPage(-1)}
          disabled={atStart}
          aria-label="Page précédente"
        >
          <ChevronLeft size={17} aria-hidden="true" />
        </button>
        <nav className="bl-hero__reader-rail" aria-label="Chapitres du livre">
          {SPREAD_LABELS.map((sp, j) => (
            <button
              key={sp.kicker}
              type="button"
              className={`bl-hero__reader-dot${j === shownSpread ? ' is-active' : ''}`}
              onClick={() => goSpread(j)}
              aria-label={`Aller à : ${sp.kicker} — ${sp.title}`}
              aria-current={j === shownSpread ? 'step' : undefined}
            >
              <span>{String(j + 1).padStart(2, '0')}</span>
            </button>
          ))}
        </nav>
        <button
          type="button"
          className="bl-hero__reader-nav"
          onClick={() => stepPage(1)}
          disabled={atEnd}
          aria-label="Page suivante"
        >
          <ChevronRight size={17} aria-hidden="true" />
        </button>
        <span className="bl-hero__reader-count">
          {isSingle
            ? `${String(page + 1).padStart(2, '0')} / ${String(LAST_PAGE + 1).padStart(2, '0')}`
            : `${String(spread + 1).padStart(2, '0')} / 05`}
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
