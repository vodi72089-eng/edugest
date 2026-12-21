'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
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
  words: HTMLElement[]
  start: number
  end: number
  last: number
}

export default function BookStage({
  onCreate,
  onLogin,
  onPricing,
}: {
  onCreate: () => void
  onLogin: () => void
  onPricing: () => void
}) {
  const sectionRef = useRef<HTMLElement>(null)
  const stageElRef = useRef<HTMLDivElement>(null)
  const bookRef = useRef<HTMLDivElement>(null)
  const innerRef = useRef<HTMLDivElement>(null)
  const openerRef = useRef<HTMLDivElement>(null)
  const openCanvasRef = useRef<HTMLCanvasElement>(null)
  const barRef = useRef<HTMLSpanElement>(null)

  const [flat, setFlat] = useState(false)
  const [spread, setSpread] = useState(0)

  // Repli mobile / mouvement réduit (écouté en direct si la fenêtre change).
  useEffect(() => {
    const mq = window.matchMedia(FLAT_QUERY)
    const sync = () => setFlat(mq.matches)
    sync()
    mq.addEventListener('change', sync)
    return () => mq.removeEventListener('change', sync)
  }, [])

  const goToSpread = useCallback((j: number) => {
    const section = sectionRef.current
    if (!section) return
    const top = section.getBoundingClientRect().top + window.scrollY
    const dist = Math.max(1, section.offsetHeight - window.innerHeight)
    const target = top + ((1 + j) / U_MAX) * dist
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    window.scrollTo({ top: target, behavior: reduce ? 'auto' : 'smooth' })
  }, [])

  useEffect(() => {
    if (flat) return
    const section = sectionRef.current
    const stage = stageElRef.current
    const book = bookRef.current
    const inner = innerRef.current
    const opener = openerRef.current
    const bar = barRef.current
    if (!section || !stage || !book || !inner || !opener || !bar) return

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
        words: Array.from(el.querySelectorAll<HTMLElement>('.bw')),
        start: w.start,
        end: w.end,
        last: -1,
      })
    }

    let seq: Sequence | null = null
    let openMeta: SeqMeta = { frames: 44, width: 1000, height: 727 }
    let cancelled = false
    let lastU = 0
    let lastLabel = -1
    let lastProgress = -1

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
      opener.style.transform = `scale(${(1 + 0.05 * openT).toFixed(4)})`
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

      /* ── Les mots s'écrivent ── */
      for (const tr of tracks) {
        const n = tr.words.length
        const t = clamp01((s - tr.start) / (tr.end - tr.start))
        const eased = 1 - Math.pow(1 - t, 1.4)
        const count = Math.round(eased * n)
        if (count !== tr.last) {
          for (let i = 0; i < n; i++) {
            tr.words[i].classList.toggle('is-on', i < count)
          }
          tr.last = count
        }
      }

      /* ── Libellé du chapitre courant + barre de progression ── */
      const label = Math.min(4, Math.max(0, Math.floor(s + 0.45)))
      if (label !== lastLabel) {
        lastLabel = label
        setSpread(label)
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
      st.kill()
      seq?.destroy()
      stage.removeAttribute('data-anim')
      // Réinitialise les styles en ligne : si l'on repasse en mode empilé
      // (redimensionnement sous 900px), le CSS reprend la main intégralement.
      opener.style.opacity = ''
      opener.style.transform = ''
      opener.style.visibility = ''
      opener.classList.remove('is-live')
      book.style.opacity = ''
      book.style.transform = ''
      book.style.pointerEvents = ''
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
                  className={`bl-stage__dot${j === spread ? ' is-active' : ''}`}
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
          </header>
        )}

        <div className="bl-stage__viewport">
          <div className="bl-opener" ref={openerRef} aria-hidden="true">
            <img
              className="bl-opener__poster"
              src="/book/open-poster.webp"
              alt=""
              draggable={false}
            />
            <canvas ref={openCanvasRef} className="bl-opener__canvas" />
          </div>

          <div className="bl-book" ref={bookRef}>
            <div className="bl-book__cover" aria-hidden="true" />
            <div
              className="bl-book__stack bl-book__stack--l"
              aria-hidden="true"
            />
            <div
              className="bl-book__stack bl-book__stack--r"
              aria-hidden="true"
            />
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

              <div
                className="bl-book__shade bl-book__shade--l"
                aria-hidden="true"
              />
              <div
                className="bl-book__shade bl-book__shade--r"
                aria-hidden="true"
              />
              <div className="bl-book__gutter" aria-hidden="true" />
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
