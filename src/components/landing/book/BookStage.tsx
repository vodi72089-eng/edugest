'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { BookOpen } from 'lucide-react'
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
import {
  createSequence,
  loadSeqMeta,
  type SeqMeta,
  type SeqName,
  type Sequence,
} from './sequence'

/* ──────────────────────────────────────────────────────────────────────────
 * La scène du livre : section haute (~800vh) avec scène collante 100vh.
 *
 *  u ∈ [0 ; 1]        ouverture : séquence Blender « open » sur canvas,
 *                     puis fondu enchaîné vers le livre HTML ouvert.
 *  u ∈ [1 ; 1+4.55]   s = u - 1 : 5 doubles pages. Le feuillet k bascule
 *                     pendant s ∈ [k-0.45 ; k] ; les mots s'écrivent
 *                     pendant les tenues (voir TRACKS ci-dessous).
 *
 *  Repli (≤ 900px ou prefers-reduced-motion) : pas d'épinglage, pas de
 *  bascule 3D — les pages sont empilées et lisibles (CSS .--flat).
 * ────────────────────────────────────────────────────────────────────────── */

const S_MAX = 4.55
const U_MAX = 1 + S_MAX
/** Les frames Blender d'ouverture sont scrubbées jusqu'à ce u, puis fondu. */
const OPEN_SPAN = 0.92
const FADE_START = 0.68
const FADE_END = 1

const FLAT_QUERY = '(max-width: 900px), (prefers-reduced-motion: reduce)'

let metaPromise: Promise<Record<SeqName, SeqMeta>> | null = null
const getMeta = () => (metaPromise ??= loadSeqMeta())

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v)
const smoothstep = (a: number, b: number, x: number) => {
  const t = clamp01((x - a) / (b - a))
  return t * t * (3 - 2 * t)
}
const easeInOutCubic = (t: number) =>
  t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2

/** Feuillets : recto = page impaire (droite), verso = page paire (gauche). */
const LEAF_PAGES: Array<{ front: ReactNode; back: ReactNode }> = [
  { front: <PageCh1 />, back: <PageCh1b /> },
  { front: <PageCh2 />, back: <PageCh2b /> },
  { front: <PageCh3 />, back: <PageCh3b /> },
  { front: <PageCh4 />, back: <PageCh4b /> },
]

/**
 * Fenêtres d'écriture des mots, en unités s.
 *  - page de droite du double j (2j+1) : [j-0.25 ; j+0.25]
 *    (la page 1 commence à s'écrire pendant le fondu d'ouverture ;
 *     les pages 3/5/7 se dévoilent dès que le feuillet précédent se lève)
 *  - page de gauche du double j (2j)   : [j ; j+0.55]
 */
type PageWindow = { page: number; start: number; end: number }
const PAGE_WINDOWS: PageWindow[] = []
for (let j = 0; j <= 4; j++) {
  PAGE_WINDOWS.push({ page: 2 * j, start: j, end: j + 0.55 })
  PAGE_WINDOWS.push({ page: 2 * j + 1, start: j - 0.25, end: j + 0.25 })
}

type PageTrack = {
  page: number
  words: HTMLElement[]
  start: number
  end: number
  last: number
}

export default function BookStage({
  onCreate,
  onLogin,
  onPricing,
  onOpen,
}: {
  onCreate: () => void
  onLogin: () => void
  onPricing: () => void
  /** Ouvre le livre en mode lecture (même lecteur que le héros). */
  onOpen?: () => void
}) {
  const sectionRef = useRef<HTMLElement>(null)
  const stageElRef = useRef<HTMLDivElement>(null)
  const bookRef = useRef<HTMLDivElement>(null)
  const diveRef = useRef<HTMLDivElement>(null)
  const penRef = useRef<HTMLDivElement>(null)
  const innerRef = useRef<HTMLDivElement>(null)
  const openerRef = useRef<HTMLDivElement>(null)
  const openCanvasRef = useRef<HTMLCanvasElement>(null)
  const barRef = useRef<HTMLSpanElement>(null)

  const [flat, setFlat] = useState(false)
  const [spread, setSpread] = useState(0)
  /** Double page courante (lue par les effets sans attendre un rendu). */
  const spreadRef = useRef(0)
  /** Fenêtre pendant laquelle un défilement est piloté par la narration :
   *  on n'émet pas de changement manuel pour ne pas renvoyer la voix en
   *  arrière pendant le trajet vers le chapitre lu. */
  const narrDriveRef = useRef(0)

  // Repli mobile / mouvement réduit (écouté en direct si la fenêtre change).
  useEffect(() => {
    const mq = window.matchMedia(FLAT_QUERY)
    const sync = () => setFlat(mq.matches)
    sync()
    mq.addEventListener('change', sync)
    return () => mq.removeEventListener('change', sync)
  }, [])

  /**
   * Seuil de Doherty : le retour visuel doit arriver sous ~400 ms. Le
   * défilement « smooth » natif dure souvent plus d'une seconde sur une
   * longue distance ; on mène donc le défilement nous-mêmes, en 380 ms,
   * pour que le clic sur un chapitre donne une réponse quasi immédiate.
   */
  const scrollTweenRef = useRef<number | null>(null)
  const goToSpread = useCallback((j: number) => {
    const section = sectionRef.current
    if (!section) return
    const top = section.getBoundingClientRect().top + window.scrollY
    const dist = Math.max(1, section.offsetHeight - window.innerHeight)
    const target = top + ((1 + j) / U_MAX) * dist
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (scrollTweenRef.current !== null) {
      cancelAnimationFrame(scrollTweenRef.current)
      scrollTweenRef.current = null
    }
    // `instant` : le CSS global `html { scroll-behavior: smooth }` ne doit pas
    // transformer chaque pas de notre tween en son propre défilement lissé.
    const instant = 'instant' as ScrollBehavior
    if (reduce) {
      window.scrollTo({ top: target, behavior: instant })
      return
    }
    const from = window.scrollY
    const delta = target - from
    const start = performance.now()
    const DURATION = 380
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / DURATION)
      const eased = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2
      window.scrollTo({ top: from + delta * eased, behavior: instant })
      if (t < 1) {
        scrollTweenRef.current = requestAnimationFrame(step)
      } else {
        scrollTweenRef.current = null
      }
    }
    scrollTweenRef.current = requestAnimationFrame(step)
  }, [])

  // La lecture vocale fait défiler la scène jusqu'à la double page lue.
  useEffect(() => {
    const onNarrate = (e: Event) => {
      if (flat) return
      const spread = (e as CustomEvent<{ spread?: number }>).detail?.spread
      if (typeof spread !== 'number') return
      // Déjà sur la double page lue : rien à défiler (évite un saut inutile
      // quand la voix s'aligne sur la page où se trouve le lecteur).
      if (spread === spreadRef.current) return
      narrDriveRef.current = performance.now() + 900
      goToSpread(spread)
    }
    window.addEventListener('kelasi:narrate-spread', onNarrate)
    return () =>
      window.removeEventListener('kelasi:narrate-spread', onNarrate)
  }, [flat, goToSpread])

  // En mode empilé (mobile / mouvement réduit), la lecture guidée fait
  // défiler jusqu'à la double page lue pour que le livre suive la voix.
  useEffect(() => {
    if (!flat) return
    let raf = 0
    const onNarrate = (e: Event) => {
      const spread = (e as CustomEvent<{ spread?: number }>).detail?.spread
      if (typeof spread !== 'number') return
      if (spread === spreadRef.current) return
      narrDriveRef.current = performance.now() + 1100
      const section = sectionRef.current
      const page = section?.querySelector<HTMLElement>(
        `[data-page="${2 * spread + 1}"]`,
      )
      if (!section || !page) return
      const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
      const instant = 'instant' as ScrollBehavior
      const top = page.getBoundingClientRect().top + window.scrollY - 84
      if (raf) {
        cancelAnimationFrame(raf)
        raf = 0
      }
      if (reduce) {
        window.scrollTo({ top, behavior: instant })
        return
      }
      const from = window.scrollY
      const delta = top - from
      const start = performance.now()
      const DURATION = 420
      const step = (now: number) => {
        const t = Math.min(1, (now - start) / DURATION)
        const eased = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2
        window.scrollTo({ top: from + delta * eased, behavior: instant })
        if (t < 1) {
          raf = requestAnimationFrame(step)
        } else {
          raf = 0
        }
      }
      raf = requestAnimationFrame(step)
    }
    window.addEventListener('kelasi:narrate-spread', onNarrate)
    return () => {
      if (raf) cancelAnimationFrame(raf)
      window.removeEventListener('kelasi:narrate-spread', onNarrate)
    }
  }, [flat])

  // Mode empilé (mobile / mouvement réduit) : le défilement manuel d'une page
  // à l'autre signale la double page courante pour que la voix suive aussi.
  useEffect(() => {
    if (!flat) return
    const section = sectionRef.current
    if (!section) return
    let raf = 0
    const sync = () => {
      raf = 0
      const pages = section.querySelectorAll<HTMLElement>('[data-page]')
      if (!pages.length) return
      const mid = window.innerHeight / 2
      let bestPage = 0
      let bestDist = Number.POSITIVE_INFINITY
      pages.forEach((el) => {
        const r = el.getBoundingClientRect()
        if (r.height <= 0) return
        const dist =
          r.top <= mid && r.bottom >= mid
            ? 0
            : Math.min(Math.abs(r.top - mid), Math.abs(r.bottom - mid))
        if (dist < bestDist) {
          bestDist = dist
          bestPage = Number(el.dataset.page) || 0
        }
      })
      const next = Math.max(0, Math.min(4, Math.floor(bestPage / 2)))
      if (next === spreadRef.current) return
      spreadRef.current = next
      setSpread(next)
      if (performance.now() > narrDriveRef.current) {
        window.dispatchEvent(
          new CustomEvent('kelasi:spread-change', { detail: { spread: next } }),
        )
      }
    }
    const onScroll = () => {
      if (raf) return
      raf = requestAnimationFrame(sync)
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    sync()
    return () => {
      window.removeEventListener('scroll', onScroll)
      if (raf) cancelAnimationFrame(raf)
    }
  }, [flat])

  useEffect(() => {
    if (flat) return
    const section = sectionRef.current
    const stage = stageElRef.current
    const book = bookRef.current
    const dive = diveRef.current
    const pen = penRef.current
    const inner = innerRef.current
    const opener = openerRef.current
    const bar = barRef.current
    if (!section || !stage || !book || !dive || !pen || !inner || !opener || !bar) return

    gsap.registerPlugin(ScrollTrigger)

    stage.setAttribute('data-anim', 'on')

    const leafEls = Array.from(
      inner.querySelectorAll<HTMLElement>('[data-leaf]'),
    ).sort(
      (a, b) => Number(a.dataset.leaf) - Number(b.dataset.leaf),
    )

    /* Index des pages : page k → { conteneur, mots révélables, fenêtre }. */
    const pageEls = new Map<number, HTMLElement>()
    inner.querySelectorAll<HTMLElement>('[data-page]').forEach((el) => {
      pageEls.set(Number(el.dataset.page), el)
    })
    const tracks: PageTrack[] = []
    for (const w of PAGE_WINDOWS) {
      const el = pageEls.get(w.page)
      if (!el) continue
      tracks.push({
        page: w.page,
        words: Array.from(el.querySelectorAll<HTMLElement>('.bw')),
        start: w.start,
        end: w.end,
        last: -1,
      })
    }

    /* ── Narration : le stylo écrit au rythme de la voix ──
     * Pendant la lecture vocale, la page de droite du double lu (2j+1) est
     * réécrite mot à mot au fil des phrases prononcées ; la page de gauche
     * reste affichée en entier. La position du stylo est interpolée entre
     * les événements de la narration (kelasi:narrate-*). */
    const narr: {
      active: boolean
      spread: number
      pages: Set<number>
      words: HTMLElement[]
      pos: number
      last: number
      tween: gsap.core.Tween | null
    } = {
      active: false,
      spread: -1,
      pages: new Set<number>(),
      words: [],
      pos: 0,
      last: -1,
      tween: null,
    }

    /* Côté déjà franchi (t ≥ 0,5) de chaque feuillet : sert à déclencher le
     * son de tourne-page une seule fois par bascule, dans un sens ou l'autre. */
    const leafTurned = leafEls.map(() => false)

    let seq: Sequence | null = null
    let openMeta: SeqMeta = { frames: 44, width: 1000, height: 727 }
    let cancelled = false
    let lastU = 0
    let lastLabel = -1
    let lastProgress = -1

    /* ── Caméra : la plongée zoome le livre au-delà de l'écran ; on décale
     * alors doucement le livre (pan) pour que la plume reste toujours dans
     * le champ pendant qu'elle écrit, puis on recentre au repos. ── */
    const viewportEl = stage.querySelector<HTMLElement>('.bl-stage__viewport')
    // Doit refléter `perspective: 2600px` de `.bl-book` dans globals.css.
    const PERSPECTIVE = 2600
    const pan = { x: 0, y: 0 }
    let lastPanX = Number.NaN
    let lastPanY = Number.NaN
    let diveZ = 0
    let diveZoom = 1
    let diveRotX = 0
    /* Plafond de plongée : quelle que soit la taille de l'écran, le livre
     * agrandi reste entièrement dans le viewport (sous le bandeau de scène
     * et au-dessus du pied), pour qu'aucun mot écrit ne soit coupé. On borne
     * l'échelle effective (scale × projection perspective) à la place
     * disponible réelle. */
    const DIVE_INSET_X = 12
    const DIVE_INSET_Y = 8
    const diveFit = () => {
      const proj = PERSPECTIVE / (PERSPECTIVE - diveZ)
      let z = diveZoom
      if (viewportEl) {
        const vp = viewportEl.getBoundingClientRect()
        const w = inner.offsetWidth
        const h = inner.offsetHeight
        if (w > 0 && h > 0) {
          const availW = Math.max(1, vp.width - DIVE_INSET_X * 2)
          const availH = Math.max(1, vp.height - DIVE_INSET_Y * 2)
          const maxZ = Math.min(availW / w, availH / h) / proj
          if (z > maxZ) z = maxZ
        }
      }
      return { zoom: z, proj, eff: z * proj }
    }
    const applyDive = () => {
      const { zoom: z } = diveFit()
      dive.style.transform = `translate3d(${pan.x.toFixed(1)}px, ${pan.y.toFixed(1)}px, ${diveZ.toFixed(1)}px) scale(${z.toFixed(4)}) rotateX(${diveRotX.toFixed(3)}deg)`
    }
    const panXTo = gsap.quickTo(pan, 'x', {
      duration: 0.5,
      ease: 'power3.out',
      onUpdate: applyDive,
    })
    const panYTo = gsap.quickTo(pan, 'y', {
      duration: 0.5,
      ease: 'power3.out',
      onUpdate: applyDive,
    })
    const moveCamera = (targetX: number, targetY: number) => {
      if (!Number.isNaN(lastPanX) && Math.abs(targetX - lastPanX) < 0.5) {
        targetX = lastPanX
      }
      if (!Number.isNaN(lastPanY) && Math.abs(targetY - lastPanY) < 0.5) {
        targetY = lastPanY
      }
      if (targetX !== lastPanX) {
        lastPanX = targetX
        panXTo(targetX)
      }
      if (targetY !== lastPanY) {
        lastPanY = targetY
        panYTo(targetY)
      }
    }

    /* Place la pointe du stylo sur un mot (fraction 0→1 du mot) et ajuste
     * la caméra pour que la plume reste dans le champ. `phase` anime
     * l'ondulation et l'inclinaison de la plume. */
    const placePen = (penTarget: HTMLElement, penFrac: number, phase: number) => {
      const pageEl = penTarget.closest<HTMLElement>('[data-page]')
      const innerRect = inner.getBoundingClientRect()
      const targetRect = penTarget.getBoundingClientRect()
      const scaleX = (innerRect.width / inner.offsetWidth) || 1
      const scaleY = (innerRect.height / inner.offsetHeight) || 1
      const localX = (targetRect.left - innerRect.left) / scaleX
      const localY = (targetRect.top - innerRect.top) / scaleY
      const localW = targetRect.width / scaleX
      const localH = targetRect.height / scaleY
      // Balayage de la plume sur le mot : de son début (4 %) à sa fin (96 %).
      const tipX = localX + localW * (0.04 + 0.92 * penFrac)
      const tipY = localY + localH * 0.82
      const sway = Math.sin(phase * 28) * 1.6
      const tilt = -18 + Math.sin(phase * 22) * 3
      const P_tipX = 8.4375
      const P_tipY = 45.5625
      pen.style.transform =
        `translate3d(${tipX.toFixed(2)}px, ${tipY.toFixed(2)}px, 70px) ` +
        `translateY(${sway.toFixed(2)}px) rotate(${tilt.toFixed(1)}deg) ` +
        `translate(${(-P_tipX).toFixed(4)}px, ${(-P_tipY).toFixed(4)}px)`
      pen.classList.add('is-writing')
      if (pageEl) pen.dataset.page = pageEl.dataset.page ?? ''

      /* Caméra : la plongée agrandit le livre dans la limite du viewport.
       * Si la pointe — ou le corps du stylo, qui s'étend vers le haut-droit
       * — sortait de la zone visible, on décale le livre pour la ramener
       * dans le champ. Le décalage est plafonné pour que le livre reste
       * toujours entièrement à l'écran : aucun mot écrit n'est coupé.
       * Le décalage est lissé par GSAP et ramené à zéro au repos. */
      if (viewportEl) {
        const vpRect = viewportEl.getBoundingClientRect()
        const { proj, eff } = diveFit()
        const baseX =
          vpRect.left +
          vpRect.width / 2 +
          (tipX - inner.offsetWidth / 2) * eff
        const baseY =
          vpRect.top +
          vpRect.height / 2 +
          (tipY - inner.offsetHeight / 2) * eff
        const pad = 14
        // Encombrement réel de l'encre du stylo autour de sa pointe (le
        // corps monte vers le haut-droit ; rien ne dépasse à gauche).
        const inkRight = 28 * eff
        const inkUp = 49 * eff
        const inkDown = 12 * eff
        const minX = vpRect.left + pad + 2
        const maxX = vpRect.right - pad - inkRight
        const minY = vpRect.top + pad + inkUp
        const maxY = vpRect.bottom - pad - inkDown
        let dx = 0
        if (baseX > maxX) dx = maxX - baseX
        else if (baseX < minX) dx = minX - baseX
        let dy = 0
        if (baseY > maxY) dy = maxY - baseY
        else if (baseY < minY) dy = minY - baseY
        // Un décalage de `pan` produit un décalage écran de `pan * proj`.
        // On borne ce décalage pour que le livre reste dans la zone sûre.
        const maxPanX =
          Math.max(0, (vpRect.width - DIVE_INSET_X * 2 - inner.offsetWidth * eff) / 2) / proj
        const maxPanY =
          Math.max(0, (vpRect.height - DIVE_INSET_Y * 2 - inner.offsetHeight * eff) / 2) / proj
        moveCamera(
          Math.max(-maxPanX, Math.min(maxPanX, dx / proj)),
          Math.max(-maxPanY, Math.min(maxPanY, dy / proj)),
        )
      }
    }

    const drawNarration = () => {
      if (!narr.active) return
      const words = narr.words
      if (!words.length) {
        pen.classList.remove('is-writing')
        moveCamera(0, 0)
        return
      }
      const n = words.length
      const pos = Math.max(0, Math.min(n, narr.pos))
      // Le mot courant s'allume dès que la plume commence à l'écrire.
      const count = Math.min(n, Math.ceil(pos))
      if (count !== narr.last) {
        for (let i = 0; i < n; i++) {
          words[i].classList.toggle('is-on', i < count)
        }
        narr.last = count
      }
      const idx = Math.max(0, Math.min(n - 1, Math.floor(pos)))
      const frac = Math.min(1, Math.max(0, pos - idx))
      // Phase lente (~0,6 Hz) : la plume ondule doucement au fil de la voix.
      const phase = (performance.now() / 1000) * 0.14 + pos * 0.35
      placePen(words[idx], frac, phase)
    }

    const onNarrateStart = (e: Event) => {
      const spread = (e as CustomEvent<{ spread?: number }>).detail?.spread
      if (typeof spread !== 'number') return
      narr.tween?.kill()
      narr.tween = null
      narr.active = true
      narr.spread = spread
      narr.pages = new Set([2 * spread, 2 * spread + 1])
      const left = pageEls.get(2 * spread)
      const right = pageEls.get(2 * spread + 1)
      narr.words = right
        ? Array.from(right.querySelectorAll<HTMLElement>('.bw'))
        : []
      narr.pos = 0
      narr.last = -1
      // Page de gauche : déjà écrite (continuité du chapitre) ; page lue :
      // réécrite mot à mot au rythme de la voix.
      if (left) {
        left
          .querySelectorAll<HTMLElement>('.bw')
          .forEach((w) => w.classList.add('is-on'))
      }
      narr.words.forEach((w) => w.classList.remove('is-on'))
      drawNarration()
    }

    const onNarrateChunk = (e: Event) => {
      const d = (
        e as CustomEvent<{
          spread?: number
          ratioEnd?: number
          durationMs?: number
        }>
      ).detail
      if (!narr.active || !d || d.spread !== narr.spread) return
      const n = narr.words.length
      if (!n) return
      const ratioEnd = typeof d.ratioEnd === 'number' ? d.ratioEnd : 1
      const duration = Math.max(0.16, (d.durationMs ?? 1800) / 1000)
      const target = Math.max(0, Math.min(n, ratioEnd * n))
      narr.tween?.kill()
      // Interpolation continue : la plume avance à la vitesse de la phrase.
      narr.tween = gsap.to(narr, {
        pos: target,
        duration,
        ease: 'none',
        onUpdate: drawNarration,
        overwrite: false,
      })
    }

    const onNarrateEnd = () => {
      if (!narr.active) return
      narr.active = false
      narr.spread = -1
      narr.pages = new Set<number>()
      narr.words = []
      narr.tween?.kill()
      narr.tween = null
      pen.classList.remove('is-writing')
      moveCamera(0, 0)
      // Les mots restent tels que la lecture les a écrits ; le défilement
      // reprend la main au prochain mouvement.
      for (const tr of tracks) tr.last = -1
    }

    window.addEventListener('kelasi:narrate-start', onNarrateStart)
    window.addEventListener('kelasi:narrate-chunk', onNarrateChunk)
    window.addEventListener('kelasi:narrate-end', onNarrateEnd)

    const applyU = (u: number) => {
      lastU = u

      /* ── Ouverture : frames Blender puis fondu vers le livre HTML ── */
      const openT = clamp01(u / OPEN_SPAN)
      if (seq) seq.draw(openT * (openMeta.frames - 1))
      const fade = smoothstep(FADE_START, FADE_END, u)
      // Fondu enchaîné strict : la somme des deux opacités reste à 1, sans
      // creux sombre entre la séquence Blender et le livre HTML.
      opener.style.opacity = String(1 - fade)
      opener.style.visibility = fade >= 1 ? 'hidden' : 'visible'
      opener.style.transform = `scale(${(1 + 0.08 * openT).toFixed(4)}) translateZ(0)`
      book.style.opacity = String(fade)
      book.style.pointerEvents = fade > 0.5 ? 'auto' : 'none'
      book.style.transform =
        fade < 1
          ? `translate3d(0, ${((1 - fade) * 16).toFixed(2)}px, 0) scale(${(0.972 + 0.028 * fade).toFixed(4)})`
          : ''

      /* ── Le livre : s = u - 1 ── */
      const s = Math.min(S_MAX, Math.max(0, u - 1))

      let shadeL = 0
      let shadeR = 0
      for (let i = 0; i < leafEls.length; i++) {
        const leaf = leafEls[i]
        const k = i + 1
        const t = clamp01((s - (k - 0.45)) / 0.45)
        const turned = t >= 0.5
        if (turned !== leafTurned[i]) {
          leafTurned[i] = turned
          // Le feuillet passe la verticale : bruit de page feutré (muet
          // pendant la narration pour ne pas couvrir la voix).
          if (fade >= 1 && !narr.active) playPageTurn(0.82)
        }
        const angle = -180 * easeInOutCubic(t)
        leaf.style.transform = `rotateY(${angle.toFixed(2)}deg)`
        const z = t <= 0 ? 20 - k : t >= 1 ? k : 30
        const zs = String(z)
        if (leaf.style.zIndex !== zs) leaf.style.zIndex = zs
        shadeR += 0.55 * Math.sin(Math.PI * t)
        shadeL += 0.38 * Math.sin(Math.PI * t)
      }
      inner.style.setProperty('--shade-l', Math.min(1, shadeL).toFixed(3))
      inner.style.setProperty('--shade-r', Math.min(1, shadeR).toFixed(3))

      /* ── Plongée réelle dans le livre ouvert ──
       * Au fil du scroll, la « caméra » avance dans les pages : le livre
       * grandit en profondeur (translateZ + scale lissés), comme si l'on
       * entrait physiquement entre les pages. Flaque au repos, immersion
       * pendant l'écriture, léger recul sur les bascules. */
      const sp = clamp01(s / S_MAX)
      const diveAmt = smoothstep(0.02, 0.32, sp) * (1 - 0.18 * smoothstep(0.86, 1, sp))
      const turning = Math.max(...leafEls.map((_, i) => {
        const tt = clamp01((s - (i + 1 - 0.45)) / 0.45)
        return tt > 0 && tt < 1 ? Math.sin(Math.PI * tt) : 0
      }), 0)
      const zoom = 1 + 0.34 * diveAmt - 0.06 * turning
      const pushZ = 260 * diveAmt - 40 * turning
      diveZoom = zoom
      diveZ = pushZ
      diveRotX = -2.4 * diveAmt + 1.2 * turning
      applyDive()
      book.style.filter = diveAmt > 0.02 ? `brightness(${(1 + 0.03 * diveAmt).toFixed(3)})` : ''

      /* ── Les mots s'écrivent ── */
      let penTarget: HTMLElement | null = null
      let penFrac = 0
      let penActive = false
      for (const tr of tracks) {
        // Pendant la narration, les pages du double lu sont pilotées par la
        // voix, pas par le défilement.
        if (narr.active && narr.pages.has(tr.page)) continue
        const n = tr.words.length
        const t = clamp01((s - tr.start) / (tr.end - tr.start))
        const eased = 1 - Math.pow(1 - t, 1.4)
        const raw = eased * n
        // ceil : le mot courant s'allume dès que la plume commence à l'écrire
        // (et non à mi-mot), pour que le stylo et le texte apparaissent ensemble.
        const count = Math.ceil(raw)
        if (count !== tr.last) {
          for (let i = 0; i < n; i++) {
            tr.words[i].classList.toggle('is-on', i < count)
          }
          tr.last = count
        }
        if (t > 0.001 && t < 0.999 && n > 0) {
          const idx = Math.min(n - 1, Math.max(0, Math.floor(raw)))
          penTarget = tr.words[idx]
          penFrac = Math.min(1, Math.max(0, raw - idx))
          penActive = true
        }
      }

      /* ── Le stylo suit le mot en cours d'écriture, comme une plume ──
       * (en narration, c'est drawNarration qui tient la plume). */
      if (!narr.active) {
        if (penActive && penTarget) {
          placePen(penTarget, penFrac, u)
        } else {
          pen.classList.remove('is-writing')
          moveCamera(0, 0)
        }
      }

      /* ── Libellé du chapitre courant + barre de progression ── */
      const label = Math.min(4, Math.max(0, Math.floor(s + 0.45)))
      if (label !== lastLabel) {
        lastLabel = label
        spreadRef.current = label
        setSpread(label)
        // Changement de double page à l'initiative du lecteur (défilement ou
        // pastille) : on le signale pour que la narration s'y raccorde.
        if (performance.now() > narrDriveRef.current) {
          window.dispatchEvent(
            new CustomEvent('kelasi:spread-change', {
              detail: { spread: label },
            }),
          )
        }
      }
      const progress = clamp01(u / U_MAX)
      if (Math.abs(progress - lastProgress) > 0.0005) {
        lastProgress = progress
        bar.style.transform = `scaleX(${progress.toFixed(4)})`
      }
    }

    const applyProgress = (p: number) => applyU(clamp01(p) * U_MAX)

    const st = ScrollTrigger.create({
      trigger: section,
      start: 'top top',
      end: 'bottom bottom',
      invalidateOnRefresh: true,
      onUpdate: (self) => applyProgress(self.progress),
      onRefresh: (self) => applyProgress(self.progress),
    })
    applyProgress(st.progress)

    async function boot() {
      const meta = await getMeta()
      if (cancelled) return
      const canvas = openCanvasRef.current
      if (!canvas) return
      openMeta = meta.open
      seq = createSequence('open', meta.open, canvas, () => {
        opener?.classList.add('is-live')
      })
      applyU(lastU)
    }
    boot()

    return () => {
      cancelled = true
      if (scrollTweenRef.current !== null) {
        cancelAnimationFrame(scrollTweenRef.current)
        scrollTweenRef.current = null
      }
      window.removeEventListener('kelasi:narrate-start', onNarrateStart)
      window.removeEventListener('kelasi:narrate-chunk', onNarrateChunk)
      window.removeEventListener('kelasi:narrate-end', onNarrateEnd)
      narr.tween?.kill()
      narr.tween = null
      narr.active = false
      narr.pages = new Set<number>()
      narr.words = []
      st.kill()
      seq?.destroy()
      gsap.killTweensOf(pan)
      pan.x = 0
      pan.y = 0
      stage.removeAttribute('data-anim')
      // Réinitialise les styles en ligne : si l'on repasse en mode empilé
      // (redimensionnement sous 900px), le CSS reprend la main intégralement.
      opener.style.opacity = ''
      opener.style.transform = ''
      opener.style.visibility = ''
      opener.classList.remove('is-live')
      book.style.opacity = ''
      book.style.transform = ''
      book.style.filter = ''
      book.style.pointerEvents = ''
      dive.style.transform = ''
      pen.classList.remove('is-writing')
      pen.style.transform = ''
      inner.style.removeProperty('--shade-l')
      inner.style.removeProperty('--shade-r')
      leafEls.forEach((leaf) => {
        leaf.style.transform = ''
        leaf.style.zIndex = ''
      })
    }
  }, [flat])

  return (
    <section
      id="livre"
      ref={sectionRef}
      className={`bl-stage-wrap${flat ? ' bl-stage-wrap--flat' : ''}`}
      aria-label="Le registre Kelasi 360 — le livre, page après page"
    >
      <div className="bl-stage" ref={stageElRef}>
        <div className="bl-stage__bg" aria-hidden="true" />

        {!flat ? (
          <header className="bl-stage__head">
            <div className="bl-stage__headline" key={spread}>
              <span className="bl-stage__kicker">
                {SPREAD_LABELS[spread].kicker}
              </span>
              <span className="bl-stage__title font-playfair">
                {SPREAD_LABELS[spread].title}
              </span>
            </div>
            <nav className="bl-stage__rail" aria-label="Chapitres du livre">
              {SPREAD_LABELS.map((sp, j) => (
                <button
                  key={sp.kicker}
                  type="button"
                  className={`bl-stage__dot${j === spread ? ' is-active' : ''}${j < spread ? ' is-done' : ''}`}
                  onClick={() => goToSpread(j)}
                  aria-label={`Aller à : ${sp.kicker} — ${sp.title}`}
                  aria-current={j === spread ? 'step' : undefined}
                >
                  <span>{String(j + 1).padStart(2, '0')}</span>
                </button>
              ))}
            </nav>
          </header>
        ) : (
          <header className="bl-stage__head bl-stage__head--flat">
            <div className="bl-stage__headline">
              <span className="bl-stage__kicker">Le registre</span>
              <span className="bl-stage__title font-playfair">
                Feuilletez chaque page
              </span>
            </div>
            {onOpen && (
              <button
                type="button"
                className="bl-btn bl-btn--ink bl-btn--sm"
                onClick={onOpen}
              >
                <BookOpen size={15} aria-hidden="true" className="bl-btn__icon" />
                Ouvrir le livre
              </button>
            )}
          </header>
        )}

        <div className="bl-stage__viewport">
          <div className="bl-opener" ref={openerRef} aria-hidden="true">
            <img
              className="bl-opener__poster"
              src="/book/open-poster-1024.webp"
              alt=""
              draggable={false}
            />
            <canvas ref={openCanvasRef} className="bl-opener__canvas" />
          </div>

          <div className="bl-book" ref={bookRef}>
            <div className="bl-book__cover" aria-hidden="true" />
            <div className="bl-book__cover-logo" aria-hidden="true">
              <img src="/edugest-logo-mark.png" alt="" />
              <span>
                Kelasi <em>360</em>
              </span>
            </div>
            <div className="bl-book__dive" ref={diveRef}>
            <div
              className="bl-book__stack bl-book__stack--l"
              aria-hidden="true"
            />
            <div
              className="bl-book__stack bl-book__stack--r"
              aria-hidden="true"
            />
            <div className="bl-book__inner" ref={innerRef}>
              {/* Page de garde vide : le livre commence au chapitre I. */}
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

              <div
                className="bl-book__shade bl-book__shade--l"
                aria-hidden="true"
              />
              <div
                className="bl-book__shade bl-book__shade--r"
                aria-hidden="true"
              />
              <div className="bl-book__gutter" aria-hidden="true" />
              <div className="bl-pen" ref={penRef} aria-hidden="true">
                <svg viewBox="0 0 64 64" fill="none" aria-hidden="true">
                  <path
                    d="M46 6 L56 16 L22 50 L10 54 L14 42 Z"
                    fill="#1f3a5f"
                    stroke="#0f1f33"
                    strokeWidth="1.6"
                    strokeLinejoin="round"
                  />
                  <path d="M46 6 L56 16 L50 22 L40 12 Z" fill="#f2c14e" />
                  <path d="M10 54 L22 50 L18 44 L14 40" fill="none" stroke="#c9a24a" strokeWidth="1.4" />
                  <path d="M46 6 L38 14 L50 22" fill="none" stroke="#0f1f33" strokeWidth="1.2" />
                </svg>
              </div>
            </div>
            </div>
          </div>
        </div>

        {!flat && (
          <>
            <div className="bl-stage__foot">
              <span className="bl-stage__hint">
                Faites défiler pour tourner les pages
              </span>
              <span className="bl-stage__count">
                {String(spread + 1).padStart(2, '0')} / 05
              </span>
            </div>
            <div className="bl-stage__bar" aria-hidden="true">
              <span ref={barRef} />
            </div>
          </>
        )}
      </div>
    </section>
  )
}
