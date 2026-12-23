'use client'

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react'
import type { CSSProperties, ReactNode, RefObject } from 'react'
import gsap from 'gsap'
import {
  Search,
  MapPin,
  Star,
  X,
  Play,
  ChevronDown,
  RotateCcw,
  Lightbulb,
  LightbulbOff,
  Volume2,
  Square,
} from 'lucide-react'
import { useEduGestStore } from '@/lib/store'
import type { SchoolData } from '@/lib/types'
import {
  GOLD,
  TEXT_PRIMARY,
  TEXT_MUTED_LUXE,
  PROVINCES,
  FILTER_CHIPS,
  COVER_GRADIENTS,
} from '@/lib/constants'
import { formatNumber, getSchoolTypeLabel } from '@/lib/helpers'
import { EDUCATIONAL_SYSTEMS_LIST } from '@/lib/educational-systems'
import AppSelect from '@/components/ui/AppSelect'
import BrandLogo from '@/components/BrandLogo'
import { FlagIcon } from '@/components/FlagIcon'
import SystemParcoursExplorer from '@/components/views/SystemParcoursExplorer'
import { AnimatedCounter } from '@/components/animated'
import BookStage from './BookStage'
import HeroReader from './HeroReader'
import SendButton from './SendButton'
import StarfieldPattern from './StarfieldPattern'
import {
  AmbientScore,
  NARRATION,
  SPEECH_PITCH,
  SPEECH_RATE,
  estimateSpeechMs,
  pickFrenchVoice,
  splitForSpeech,
  waitForFrenchVoice,
} from './narration'
import {
  createSequence,
  loadSeqMeta,
  type SeqMeta,
  type SeqName,
  type Sequence,
} from './sequence'

/* ──────────────────────────────────────────────────────────────────────────
 * Landing « Le registre Kelasi 360 »
 *
 *   1. Hero sombre — titre Playfair, livre 3D Blender scrubbé au scroll,
 *      statistiques réelles de la plateforme, bouton « Voir le film ».
 *   2. #livre — le livre : ouverture Blender puis pages HTML qui se tournent
 *      au défilement (BookStage ; repli empilé sur mobile / mouvement réduit).
 *   3. #ecoles — registre public des écoles (recherche, province, filtres,
 *      carte, cartes écoles).
 *   4. #systemes — systèmes scolaires intégrés + explorateur de parcours.
 *   5. footer (fourni par la page).
 * ────────────────────────────────────────────────────────────────────────── */

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v)

/* ── Thème de la landing : ivoire (défaut) ou ancien thème sombre ──────────
 * Lu directement depuis localStorage via useSyncExternalStore : le serveur
 * rend toujours « ivoire », puis React bascule sur la valeur mémorisée après
 * hydratation — sans setState dans un effet ni flash de rendu en cascade. */

type BookTheme = 'ivoire' | 'ancien'
const THEME_KEY = 'kelasi-book-theme'
const themeListeners = new Set<() => void>()

function subscribeTheme(onChange: () => void) {
  themeListeners.add(onChange)
  const onStorage = (e: StorageEvent) => {
    if (e.key === THEME_KEY) onChange()
  }
  window.addEventListener('storage', onStorage)
  return () => {
    themeListeners.delete(onChange)
    window.removeEventListener('storage', onStorage)
  }
}

function getThemeSnapshot(): BookTheme {
  try {
    return window.localStorage.getItem(THEME_KEY) === 'ancien'
      ? 'ancien'
      : 'ivoire'
  } catch {
    return 'ivoire'
  }
}

const getServerThemeSnapshot = (): BookTheme => 'ivoire'

function setStoredTheme(next: BookTheme) {
  try {
    window.localStorage.setItem(THEME_KEY, next)
  } catch {
    /* stockage indisponible : la bascule reste valable pour la session */
  }
  themeListeners.forEach((notify) => notify())
}

function prefersReduced() {
  return (
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  )
}

function scrollToId(id: string) {
  const el = document.getElementById(id)
  if (!el) return
  el.scrollIntoView({
    behavior: prefersReduced() ? 'auto' : 'smooth',
    block: 'start',
  })
}

/* ── Chargement mémoïsé du manifeste des séquences (hero + open) ─────────── */

let metaPromise: Promise<Record<SeqName, SeqMeta>> | null = null
function getMeta() {
  if (!metaPromise) metaPromise = loadSeqMeta()
  return metaPromise
}

/* ──────────────────────────────────────────────────────────────────────────
 * Film — fenêtre modale
 * ────────────────────────────────────────────────────────────────────────── */

function FilmModal({
  onClose,
  triggerRef,
}: {
  onClose: () => void
  triggerRef: RefObject<HTMLButtonElement | null>
}) {
  const closeRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    closeRef.current?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = prev
      window.removeEventListener('keydown', onKey)
      triggerRef.current?.focus()
    }
  }, [onClose, triggerRef])

  return (
    <div
      className="bl-modal"
      role="dialog"
      aria-modal="true"
      aria-label="Film Kelasi 360"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div className="bl-modal__panel">
        <button
          ref={closeRef}
          type="button"
          className="bl-modal__close"
          onClick={onClose}
          aria-label="Fermer le film"
        >
          <X size={18} aria-hidden="true" />
        </button>
        <video
          className="bl-modal__video"
          controls
          autoPlay
          playsInline
          preload="none"
          poster="/book/film/film-poster.jpg"
        >
          <source src="/book/film/kelasi360-film.mp4" type="video/mp4" />
          Votre navigateur ne prend pas en charge la lecture vidéo.
        </video>
        <p className="bl-modal__cap">
          <span>Le film Kelasi 360</span>
          <span>66 secondes</span>
        </p>
      </div>
    </div>
  )
}

/* ──────────────────────────────────────────────────────────────────────────
 * Carte école (registre public)
 * ────────────────────────────────────────────────────────────────────────── */

function SchoolCard({
  school,
  index,
  onOpen,
}: {
  school: SchoolData
  index: number
  onOpen: (id: string) => void
}) {
  const gradient = COVER_GRADIENTS[index % COVER_GRADIENTS.length]
  const initials = (school.shortName || school.name || '?')
    .slice(0, 2)
    .toUpperCase()
  const students = school._count?.students ?? school.studentCount ?? 0
  const classes = school._count?.classes ?? school.classCount ?? 0
  const rating =
    typeof school.averageRating === 'number'
      ? school.averageRating.toFixed(1)
      : '—'

  return (
    <button
      type="button"
      className="bl-eccard"
      onClick={() => onOpen(school.id)}
    >
      <span className={`bl-eccard__cover bg-gradient-to-br ${gradient}`}>
        <span className="bl-eccard__type">
          {getSchoolTypeLabel(
            school.schoolType,
            school.schoolCategory,
            school.schoolLevel,
          )}
        </span>
        {school.logo ? (
          <img
            src={school.logo}
            alt=""
            className="bl-eccard__logo"
            loading="lazy"
          />
        ) : (
          <span
            className={`bl-eccard__logo bl-eccard__logo--initials bg-gradient-to-br ${gradient}`}
            aria-hidden="true"
          >
            {initials}
          </span>
        )}
      </span>
      <span className="bl-eccard__body">
        <span className="bl-eccard__name font-playfair">{school.name}</span>
        <span className="bl-eccard__loc">
          <MapPin size={12} aria-hidden="true" /> {school.city} ·{' '}
          {school.province}
        </span>
        <span className="bl-eccard__stats">
          <span>
            <strong>{formatNumber(students)}</strong>élèves
          </span>
          <span>
            <strong>{classes}</strong>classes
          </span>
          <span>
            <strong>{school.establishmentYear || '—'}</strong>fondée
          </span>
        </span>
        <span className="bl-eccard__foot">
          <span className="bl-eccard__rating">
            <Star
              size={14}
              aria-hidden="true"
              className="fill-current"
              style={{ color: GOLD }}
            />{' '}
            <strong>{rating}</strong>{' '}
            <em>· {school.totalReviews ?? 0} avis</em>
          </span>
          <span className="bl-eccard__cta">
            Voir l&apos;école <span aria-hidden="true">→</span>
          </span>
        </span>
      </span>
    </button>
  )
}

/* ──────────────────────────────────────────────────────────────────────────
 * BookLanding
 * ────────────────────────────────────────────────────────────────────────── */

export default function BookLanding({
  renderMap,
  footer,
}: {
  renderMap: (schools: SchoolData[]) => ReactNode
  footer: ReactNode
}) {
  const setCurrentView = useEduGestStore((s) => s.setCurrentView)
  const setSelectedSchoolId = useEduGestStore((s) => s.setSelectedSchoolId)

  const goCreate = useCallback(() => {
    setCurrentView('create-school')
  }, [setCurrentView])
  const goLogin = useCallback(() => {
    setCurrentView('login')
  }, [setCurrentView])
  const goPricing = useCallback(() => {
    setCurrentView('pricing')
  }, [setCurrentView])
  const goDocs = useCallback(() => {
    setCurrentView('docs')
  }, [setCurrentView])
  const openSchool = useCallback(
    (id: string) => {
      setSelectedSchoolId(id)
      setCurrentView('school-detail')
    },
    [setCurrentView, setSelectedSchoolId],
  )

  /* ── Données du registre public ─────────────────────────────────────────── */

  const [schools, setSchools] = useState<SchoolData[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [province, setProvince] = useState('Toutes provinces')
  const [activeFilter, setActiveFilter] = useState('all')
  const [showMap, setShowMap] = useState(false)
  // Loi de Hick : un choix de moins au départ. Le premier système est déjà
  // ouvert, le visiteur n'a pas à deviner qu'il faut cliquer une carte.
  const [activeSystemId, setActiveSystemId] = useState<string | null>(
    EDUCATIONAL_SYSTEMS_LIST[0]?.id ?? null,
  )
  const sysPanelRef = useRef<HTMLDivElement>(null)
  // Mobile : le panneau s'ouvre juste sous la carte touchée (comme une
  // dropdown) → on l'amène à l'écran dès qu'il apparaît.
  useEffect(() => {
    if (!activeSystemId || typeof window === 'undefined') return
    if (!window.matchMedia('(max-width: 900px)').matches) return
    const timer = window.setTimeout(() => {
      sysPanelRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
    }, 80)
    return () => window.clearTimeout(timer)
  }, [activeSystemId])
  const [platformStats, setPlatformStats] = useState({
    schools: 0,
    students: 0,
    families: 0,
  })
  const [loadError, setLoadError] = useState(false)
  // Tant que les vrais chiffres ne sont pas arrivés, on n'affiche pas « 0 »
  // (faux et inquiétant) mais une attente discrète.
  const [statsReady, setStatsReady] = useState(false)
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    let cancelled = false
    async function loadData() {
      // Le seed ne concerne que les visiteurs anonymes (base vide) et ne doit
      // jamais bloquer la liste : fire-and-forget (en prod il répond 403).
      if (
        typeof window !== 'undefined' &&
        !useEduGestStore.getState().userData
      ) {
        fetch('/api/seed').catch(() => {})
      }
      // Les chiffres du registre partent EN PARALLÈLE de la liste : ils ne
      // doivent pas attendre ses trois essais (seuil de Doherty).
      ;(async () => {
        try {
          const statsRes = await fetch('/api/public/stats')
          const statsJson = await statsRes.json()
          if (!cancelled && statsJson.data) {
            setPlatformStats({
              schools: statsJson.data.schools ?? 0,
              students: statsJson.data.students ?? 0,
              families: statsJson.data.families ?? 0,
            })
            setStatsReady(true)
          }
        } catch (e) {
          console.error(e)
        }
      })()
      // Résistance aux 500 intermittents du Worker : 3 essais, et une panne
      // n'efface jamais la liste déjà affichée.
      let loaded = false
      for (let attempt = 0; attempt < 3 && !loaded; attempt++) {
        if (attempt > 0) {
          await new Promise((r) => setTimeout(r, 600 * attempt))
        }
        try {
          const res = await fetch('/api/schools?limit=20')
          if (!res.ok) continue
          const json = await res.json()
          if (cancelled) return
          if (Array.isArray(json.data)) {
            setSchools(json.data)
            setLoadError(false)
            loaded = true
          }
        } catch {
          /* réseau : on retente */
        }
      }
      if (cancelled) return
      setLoading(false)
      if (!loaded) setLoadError(true)
    }
    loadData()
    return () => {
      cancelled = true
    }
  }, [reloadKey])

  const filteredSchools = useMemo(
    () =>
      schools.filter((s) => {
        const q = search.trim().toLowerCase()
        if (
          q &&
          !s.name.toLowerCase().includes(q) &&
          !s.city.toLowerCase().includes(q)
        ) {
          return false
        }
        if (province !== 'Toutes provinces' && s.province !== province) {
          return false
        }
        if (activeFilter !== 'all') {
          if (
            ['MATERNELLE', 'PRIMAIRE', 'SECONDAIRE'].includes(activeFilter) &&
            s.schoolType !== activeFilter &&
            s.schoolType !== 'MIXTE'
          ) {
            return false
          }
          if (activeFilter === 'MIXTE' && s.schoolType !== 'MIXTE') {
            return false
          }
          if (activeFilter === 'PRIVEE' && s.schoolCategory !== 'PRIVEE') {
            return false
          }
          if (activeFilter === 'PUBLIQUE' && s.schoolCategory !== 'PUBLIQUE') {
            return false
          }
        }
        return true
      }),
    [schools, search, province, activeFilter],
  )

  const chipCounts = useMemo<Record<string, number>>(
    () => ({
      all: schools.length,
      MATERNELLE: schools.filter(
        (s) => s.schoolType === 'MATERNELLE' || s.schoolType === 'MIXTE',
      ).length,
      PRIMAIRE: schools.filter(
        (s) => s.schoolType === 'PRIMAIRE' || s.schoolType === 'MIXTE',
      ).length,
      SECONDAIRE: schools.filter(
        (s) => s.schoolType === 'SECONDAIRE' || s.schoolType === 'MIXTE',
      ).length,
      MIXTE: schools.filter((s) => s.schoolType === 'MIXTE').length,
      PRIVEE: schools.filter((s) => s.schoolCategory === 'PRIVEE').length,
      PUBLIQUE: schools.filter((s) => s.schoolCategory === 'PUBLIQUE').length,
    }),
    [schools],
  )

  const filtersActive =
    search.trim() !== '' ||
    province !== 'Toutes provinces' ||
    activeFilter !== 'all'
  const resetFilters = useCallback(() => {
    setSearch('')
    setProvince('Toutes provinces')
    setActiveFilter('all')
  }, [])

  /* ── Film ───────────────────────────────────────────────────────────────── */

  const [filmOpen, setFilmOpen] = useState(false)
  const filmBtnRef = useRef<HTMLButtonElement>(null)
  const closeFilm = useCallback(() => setFilmOpen(false), [])

  /* ── Thème de la landing : ivoire (défaut) ou ancien thème sombre ───────── */

  const theme = useSyncExternalStore(
    subscribeTheme,
    getThemeSnapshot,
    getServerThemeSnapshot,
  )
  const toggleTheme = useCallback(() => {
    setStoredTheme(getThemeSnapshot() === 'ivoire' ? 'ancien' : 'ivoire')
  }, [])

  /* ── Lecture vocale du livre + musique douce (bouton « Lire le livre ») ──── */

  const [reading, setReading] = useState(false)
  const [readLabel, setReadLabel] = useState('')
  const narrRef = useRef<{
    score: AmbientScore
    timer: number
    watch: number
    raf: number
    audio: HTMLAudioElement | null
    abort: AbortController
    utter: SpeechSynthesisUtterance | null
    /** Bascule la voix vers la double page indiquée (lecture en cours). */
    playSpread: (spread: number) => void
  } | null>(null)
  /** Double page visible dans la scène du livre (#livre), tenue à jour par
   *  BookStage via `kelasi:spread-change`. */
  const spreadRef = useRef(0)
  const spreadTimerRef = useRef(0)

  /* ── Hero : ouverture du livre puis lecteur feuilletable ────────────────── */

  const [heroOpen, setHeroOpen] = useState(false)
  const heroRef = useRef<HTMLElement>(null)
  const heroStageRef = useRef<HTMLDivElement>(null)
  const heroParallaxRef = useRef<HTMLDivElement>(null)
  const heroCanvasRef = useRef<HTMLCanvasElement>(null)
  const heroPosterRef = useRef<HTMLImageElement>(null)
  const heroOpenerRef = useRef<HTMLDivElement>(null)
  const heroOpenerCanvasRef = useRef<HTMLCanvasElement>(null)
  const heroHitRef = useRef<HTMLButtonElement>(null)
  const heroApiRef = useRef<{ open: () => void; reset: () => void } | null>(
    null,
  )
  const closeHeroReader = useCallback(() => {
    heroApiRef.current?.reset()
    setHeroOpen(false)
    heroHitRef.current?.focus({ preventScroll: true })
  }, [])

  /** Libère l'audio et les minuteurs d'une session de narration. */
  const releaseNarration = useCallback(
    (session: NonNullable<typeof narrRef.current>) => {
      window.clearTimeout(session.timer)
      window.clearTimeout(session.watch)
      cancelAnimationFrame(session.raf)
      session.raf = 0
      try {
        session.abort.abort()
      } catch {
        /* contrôleur déjà annulé */
      }
      const audio = session.audio
      session.audio = null
      if (audio) {
        audio.onended = null
        audio.onplaying = null
        audio.onerror = null
        audio.pause()
        audio.removeAttribute('src')
        try {
          audio.load()
        } catch {
          /* élément déjà démonté */
        }
      }
      session.utter = null
      session.score.stop()
    },
    [],
  )

  const stopNarration = useCallback(() => {
    const session = narrRef.current
    narrRef.current = null
    window.clearTimeout(spreadTimerRef.current)
    spreadTimerRef.current = 0
    if (session) releaseNarration(session)
    try {
      window.speechSynthesis?.cancel()
    } catch {
      /* synthèse vocale indisponible */
    }
    window.dispatchEvent(
      new CustomEvent('kelasi:narrate-end', { detail: {} }),
    )
    setReading(false)
    setReadLabel('')
  }, [releaseNarration])

  const startNarration = useCallback(() => {
    if (typeof window === 'undefined') return
    // La lecture guidée a lieu sur la scène du livre (#livre) : si le lecteur
    // du hero est ouvert, on le referme et on amène l'auditeur au livre.
    if (heroOpen) {
      closeHeroReader()
      window.setTimeout(() => scrollToId('livre'), 60)
    }
    const synth = window.speechSynthesis ?? null
    try {
      synth?.cancel()
    } catch {
      /* synthèse vocale indisponible */
    }
    const score = new AmbientScore()
    score.start()
    const abort = new AbortController()
    // Un seul élément audio pour toute la lecture : il est créé et débloqué
    // pendant le clic « Lire le livre », puis réutilisé chapitre après
    // chapitre. Safari/iOS refuse en effet de démarrer un nouvel Audio()
    // hors geste utilisateur, ce qui coupait la voix après la 1re page.
    let audioEl: HTMLAudioElement | null = null
    if (typeof Audio !== 'undefined') {
      audioEl = new Audio()
      audioEl.preload = 'auto'
      audioEl.setAttribute('playsinline', '')
    }
    const session: NonNullable<typeof narrRef.current> = {
      score,
      timer: 0,
      watch: 0,
      raf: 0,
      audio: audioEl,
      abort,
      utter: null,
      playSpread: () => {},
    }
    narrRef.current = session
    window.clearTimeout(spreadTimerRef.current)
    spreadTimerRef.current = 0
    setReading(true)
    let voice: SpeechSynthesisVoice | null = null
    const emit = (name: string, detail: Record<string, unknown>) => {
      window.dispatchEvent(new CustomEvent(name, { detail }))
    }

    const alive = () => narrRef.current === session

    const finish = () => {
      if (!alive()) return
      session.timer = window.setTimeout(() => {
        if (!alive()) return
        narrRef.current = null
        releaseNarration(session)
        emit('kelasi:narrate-end', {})
        setReading(false)
        setReadLabel('')
      }, 900)
    }

    let playToken = 0
    let activeChapter = -1

    /* Repli : voix du navigateur, si l'audio Gemini est indisponible. */
    const speakChunks = (
      chapterIndex: number,
      chapterSpread: number,
      chunks: string[],
      ratios: Array<{ start: number; end: number }>,
      chunkIndex: number,
    ) => {
      if (!alive() || !synth || activeChapter !== chapterIndex) return
      if (chunkIndex >= chunks.length) {
        session.timer = window.setTimeout(() => {
          if (alive() && activeChapter === chapterIndex) {
            playChapter(chapterIndex + 1)
          }
        }, 420)
        return
      }
      const text = chunks[chunkIndex]
      const ratio = ratios[chunkIndex] ?? { start: 0, end: 1 }
      const durationMs = estimateSpeechMs(text)
      // Le stylo et l'écriture des mots suivent la phrase prononcée.
      emit('kelasi:narrate-chunk', {
        spread: chapterSpread,
        ratioStart: ratio.start,
        ratioEnd: ratio.end,
        durationMs,
        text,
      })
      if (!voice) voice = pickFrenchVoice(synth)
      const utterance = new SpeechSynthesisUtterance(text)
      utterance.lang = 'fr-FR'
      if (voice) utterance.voice = voice
      utterance.rate = SPEECH_RATE
      utterance.pitch = SPEECH_PITCH
      utterance.volume = 1
      session.utter = utterance

      let done = false
      const next = () => {
        if (done) return
        done = true
        window.clearTimeout(session.watch)
        if (!alive() || activeChapter !== chapterIndex) return
        speakChunks(chapterIndex, chapterSpread, chunks, ratios, chunkIndex + 1)
      }
      utterance.onend = next
      utterance.onerror = (ev) => {
        if (ev.error === 'interrupted' || ev.error === 'canceled') return
        // Voix indisponible : on garde le rythme de lecture pour la musique.
        window.clearTimeout(session.watch)
        session.watch = window.setTimeout(next, durationMs + 250)
      }
      // Garde-fou : certains navigateurs n'émettent jamais « end ».
      window.clearTimeout(session.watch)
      session.watch = window.setTimeout(
        next,
        Math.min(30000, 3500 + text.length * 110),
      )
      try {
        synth.speak(utterance)
      } catch {
        next()
      }
    }

    const playChapter = (chapterIndex: number) => {
      if (!alive()) return
      if (chapterIndex >= NARRATION.length) {
        finish()
        return
      }
      // Coupe proprement le chapitre en cours (changement de double page
      // pendant la lecture) avant de démarrer le nouveau.
      activeChapter = chapterIndex
      window.clearTimeout(session.timer)
      window.clearTimeout(session.watch)
      cancelAnimationFrame(session.raf)
      session.raf = 0
      if (session.utter && synth) {
        try {
          synth.cancel()
        } catch {
          /* synthèse vocale indisponible */
        }
        session.utter = null
      }
      if (audioEl) {
        audioEl.onended = null
        audioEl.onplaying = null
        audioEl.onerror = null
        audioEl.onstalled = null
        audioEl.pause()
      }
      const chapter = NARRATION[chapterIndex]
      spreadRef.current = chapter.spread
      const chunks = chapter.paragraphs.flatMap(splitForSpeech)
      const total = chunks.reduce((sum, c) => sum + c.length, 0) || 1
      let cursor = 0
      const ratios = chunks.map((c) => {
        const start = cursor / total
        cursor += c.length
        return { start, end: cursor / total }
      })
      setReadLabel(chapter.label)
      emit('kelasi:narrate-spread', { spread: chapter.spread })
      emit('kelasi:narrate-start', { spread: chapter.spread })

      const speakFallback = () => {
        if (!alive()) return
        if (!synth) {
          // Ni audio ni synthèse : on laisse la musique et on passe au suivant.
          session.timer = window.setTimeout(() => {
            if (alive()) playChapter(chapterIndex + 1)
          }, 400)
          return
        }
        if (!voice) voice = pickFrenchVoice(synth)
        void waitForFrenchVoice(synth, 600).then((v) => {
          if (!alive()) return
          if (v) voice = v
          speakChunks(chapterIndex, chapter.spread, chunks, ratios, 0)
        })
      }

      // Voix Gemini pré-générée (public/book/audio/ch-N.mp3) servie par
      // /api/book/narration ; à défaut, la route synthétise le chapitre.
      const audio = audioEl
      if (!audio) {
        speakFallback()
        return
      }
      const token = ++playToken
      session.audio = audio

      let started = false
      let fellBack = false
      let lastChunk = -1

      const isCurrent = () =>
        alive() && !fellBack && playToken === token && session.audio === audio

      const detach = () => {
        cancelAnimationFrame(session.raf)
        session.raf = 0
        audio.onended = null
        audio.onplaying = null
        audio.onerror = null
        audio.onstalled = null
      }

      const fallback = () => {
        if (fellBack || !alive() || playToken !== token) return
        fellBack = true
        window.clearTimeout(session.watch)
        detach()
        audio.pause()
        audio.removeAttribute('src')
        try {
          audio.load()
        } catch {
          /* élément déjà démonté */
        }
        speakFallback()
      }

      // La plume suit la position réelle de la voix dans le chapitre : on
      // répartit les phrases sur la durée de l'audio au prorata de leur texte.
      const frame = () => {
        if (!isCurrent()) return
        const dur = audio.duration
        if (Number.isFinite(dur) && dur > 0) {
          const p = Math.min(1, Math.max(0, audio.currentTime / dur))
          let idx = ratios.findIndex((r) => p >= r.start && p < r.end)
          if (idx < 0) idx = p >= 1 ? chunks.length - 1 : 0
          if (idx !== lastChunk) {
            lastChunk = idx
            const r = ratios[idx] ?? { start: 0, end: 1 }
            emit('kelasi:narrate-chunk', {
              spread: chapter.spread,
              ratioStart: r.start,
              ratioEnd: r.end,
              durationMs: Math.max(400, (r.end - r.start) * dur * 1000),
              text: chunks[idx],
            })
          }
        }
        session.raf = requestAnimationFrame(frame)
      }

      audio.onplaying = () => {
        if (!isCurrent() || started) return
        started = true
        window.clearTimeout(session.watch)
        cancelAnimationFrame(session.raf)
        session.raf = requestAnimationFrame(frame)
      }
      audio.onended = () => {
        if (!isCurrent()) return
        window.clearTimeout(session.watch)
        cancelAnimationFrame(session.raf)
        session.raf = 0
        detach()
        // Même élément audio, enchaînement immédiat depuis l'événement
        // « ended » : la lecture du chapitre suivant reste autorisée.
        playChapter(chapterIndex + 1)
      }
      audio.onerror = () => fallback()
      // Garde-fou : si aucun son ne démarre (réseau, format), on bascule.
      window.clearTimeout(session.watch)
      session.watch = window.setTimeout(() => {
        if (!started && isCurrent()) fallback()
      }, 8000)
      try {
        audio.src = `/api/book/narration?chapter=${chapterIndex}`
        const startedPromise = audio.play()
        if (startedPromise && typeof startedPromise.catch === 'function') {
          startedPromise.catch(() => {
            if (playToken === token) fallback()
          })
        }
      } catch {
        fallback()
      }
    }

    // Le lecteur peut avoir tourné les pages avant d'activer la voix : on
    // démarre sur le chapitre de la double page affichée (la plus proche à
    // défaut), pas systématiquement sur l'ouverture.
    session.playSpread = (spread: number) => {
      if (!alive()) return
      let idx = NARRATION.findIndex((c) => c.spread === spread)
      if (idx < 0) {
        idx = NARRATION.reduce(
          (best, c, i) =>
            Math.abs(c.spread - spread) <
            Math.abs(NARRATION[best].spread - spread)
              ? i
              : best,
          0,
        )
      }
      if (idx === activeChapter) return
      playChapter(idx)
    }

    const startSpread = Math.max(0, Math.min(4, spreadRef.current))
    let startIndex = NARRATION.findIndex((c) => c.spread === startSpread)
    if (startIndex < 0) startIndex = 0
    // Démarre immédiatement : play() reste dans le geste de l'utilisateur
    // (politique d'autoplay des navigateurs).
    playChapter(startIndex)
  }, [closeHeroReader, heroOpen, releaseNarration])

  const toggleReading = useCallback(() => {
    if (narrRef.current) stopNarration()
    else startNarration()
  }, [startNarration, stopNarration])

  // La double page change (défilement, pastille, feuilletage mobile) : la
  // voix en cours s'y raccorde au lieu de s'arrêter ou de rester en arrière.
  useEffect(() => {
    const onSpread = (e: Event) => {
      const spread = (e as CustomEvent<{ spread?: number }>).detail?.spread
      if (typeof spread !== 'number') return
      spreadRef.current = spread
      window.clearTimeout(spreadTimerRef.current)
      spreadTimerRef.current = 0
      if (!narrRef.current) return
      // Petit délai : un défilement rapide traverse plusieurs doubles pages,
      // on ne bascule la voix que sur celle où le lecteur s'arrête.
      spreadTimerRef.current = window.setTimeout(() => {
        spreadTimerRef.current = 0
        if (narrRef.current && spreadRef.current === spread) {
          narrRef.current.playSpread(spread)
        }
      }, 240)
    }
    window.addEventListener('kelasi:spread-change', onSpread)
    return () => {
      window.clearTimeout(spreadTimerRef.current)
      spreadTimerRef.current = 0
      window.removeEventListener('kelasi:spread-change', onSpread)
    }
  }, [])

  useEffect(
    () => () => {
      window.clearTimeout(spreadTimerRef.current)
      spreadTimerRef.current = 0
      const session = narrRef.current
      narrRef.current = null
      if (session) releaseNarration(session)
      try {
        window.speechSynthesis?.cancel()
      } catch {
        /* synthèse vocale indisponible */
      }
    },
    [releaseNarration],
  )

  /* ── Hero : livre fermé, clic → séquence d'ouverture → lecteur ─────────── */

  useEffect(() => {
    const hero = heroRef.current
    const stage = heroStageRef.current
    const parallax = heroParallaxRef.current
    const canvas = heroCanvasRef.current
    const poster = heroPosterRef.current
    const opener = heroOpenerRef.current
    const openerCanvas = heroOpenerCanvasRef.current
    if (!hero || !stage || !parallax || !canvas || !opener || !openerCanvas)
      return

    const reduce = prefersReduced()
    let cancelled = false
    let seq: Sequence | null = null
    let openSeq: Sequence | null = null
    let meta: SeqMeta | null = null
    let openMeta: SeqMeta | null = null
    let raf = 0
    let queued = false
    let opening = false
    let bootOpen: number | null = null
    const openState = { p: 0 }
    let openTween: gsap.core.Tween | null = null

    const ctx = gsap.context(() => {
      if (reduce) return
      gsap.from('[data-hero-copy] > *', {
        y: 28,
        opacity: 0,
        duration: 0.9,
        stagger: 0.075,
        ease: 'power3.out',
      })
      gsap.from(stage, {
        y: 36,
        opacity: 0,
        scale: 0.94,
        duration: 1.15,
        delay: 0.12,
        ease: 'power3.out',
      })
    }, hero)

    function drawForScroll() {
      queued = false
      if (!seq || !meta || reduce || opening) return
      const h = hero!.offsetHeight || window.innerHeight
      const p = clamp01(window.scrollY / (h * 0.85))
      seq.draw(p * (meta.frames - 1))
    }

    function onScroll() {
      if (queued || opening) return
      queued = true
      raf = requestAnimationFrame(drawForScroll)
    }

    /* Clic sur le livre : la couverture s'ouvre (séquence 1024p « open »),
       puis le lecteur HTML prend le relais pour feuilletter les pages. */
    const openBook = () => {
      if (opening) return
      if (reduce || !openSeq || !openMeta) {
        setHeroOpen(true)
        return
      }
      opening = true
      stage.classList.add('is-opening')
      gsap.killTweensOf(opener)
      gsap.set(opener, { opacity: 1 })
      openSeq.draw(0)
      openState.p = 0
      openTween = gsap.to(openState, {
        p: 1,
        duration: 1.08,
        ease: 'power2.inOut',
        onUpdate: () => {
          if (openSeq && openMeta) {
            openSeq.draw(openState.p * (openMeta.frames - 1))
          }
        },
        onComplete: () => {
          opening = false
          stage.classList.remove('is-opening')
          setHeroOpen(true)
        },
      })
    }

    /* Fermeture du lecteur : on revient au livre fermé du hero. */
    const resetBook = () => {
      openTween?.kill()
      openTween = null
      opening = false
      stage.classList.remove('is-opening')
      gsap.killTweensOf(opener)
      gsap.to(opener, {
        opacity: 0,
        duration: reduce ? 0 : 0.32,
        ease: 'power2.out',
      })
      openState.p = 0
      openSeq?.draw(0)
      drawForScroll()
    }

    /* Parallaxe du livre fermé : le volume s'incline et se décale doucement
       sous le pointeur. Réservée aux pointeurs fins (souris) : au toucher le
       livre reste droit, et Safari iOS n'applique pas de 3D à l'élément en
       mix-blend-mode. */
    let stopParallax: (() => void) | null = null
    if (
      !reduce &&
      window.matchMedia('(pointer: fine)').matches &&
      window.matchMedia('(hover: hover)').matches
    ) {
      gsap.set(parallax, {
        transformPerspective: 900,
        transformStyle: 'preserve-3d',
      })
      const rotY = gsap.quickTo(parallax, 'rotationY', {
        duration: 0.8,
        ease: 'power3.out',
      })
      const rotX = gsap.quickTo(parallax, 'rotationX', {
        duration: 0.8,
        ease: 'power3.out',
      })
      const movX = gsap.quickTo(parallax, 'x', {
        duration: 0.9,
        ease: 'power3.out',
      })
      const movY = gsap.quickTo(parallax, 'y', {
        duration: 0.9,
        ease: 'power3.out',
      })
      const onMove = (e: PointerEvent) => {
        if (e.pointerType === 'touch') return
        const r = hero.getBoundingClientRect()
        const nx = (e.clientX - r.left) / r.width - 0.5
        const ny = (e.clientY - r.top) / r.height - 0.5
        rotY(nx * 16)
        rotX(-ny * 10)
        movX(nx * 18)
        movY(ny * 12)
      }
      const onLeave = () => {
        rotY(0)
        rotX(0)
        movX(0)
        movY(0)
      }
      hero.addEventListener('pointermove', onMove)
      hero.addEventListener('pointerleave', onLeave)
      stopParallax = () => {
        hero.removeEventListener('pointermove', onMove)
        hero.removeEventListener('pointerleave', onLeave)
        gsap.killTweensOf(parallax)
        gsap.set(parallax, {
          clearProps: 'transform,transformPerspective,transformStyle',
        })
      }
    }

    heroApiRef.current = { open: openBook, reset: resetBook }
    window.addEventListener('scroll', onScroll, { passive: true })

    ;(async () => {
      const all = await getMeta()
      if (cancelled) return
      meta = all.hero
      seq = createSequence('hero', meta, canvas, () => {
        poster?.classList.add('is-live')
      })
      if (reduce) seq.draw(meta.frames - 1)
      else drawForScroll()
      // La séquence d'ouverture (couverture → double page) est préchargée en
      // arrière-plan pour que le premier clic soit instantané.
      bootOpen = window.setTimeout(() => {
        bootOpen = null
        if (cancelled) return
        openMeta = all.open
        openSeq = createSequence('open', openMeta, openerCanvas)
      }, 650)
    })()

    return () => {
      cancelled = true
      if (bootOpen !== null) window.clearTimeout(bootOpen)
      stopParallax?.()
      window.removeEventListener('scroll', onScroll)
      cancelAnimationFrame(raf)
      openTween?.kill()
      gsap.killTweensOf(opener)
      ctx.revert()
      seq?.destroy()
      openSeq?.destroy()
      heroApiRef.current = null
    }
  }, [])

  /* ── Rendu ──────────────────────────────────────────────────────────────── */

  return (
    <div className="bl-root" data-bl-theme={theme}>
      <div className="bl-topbar">
        <button
          type="button"
          className={`bl-read-toggle${reading ? ' is-reading' : ''}`}
          onClick={toggleReading}
          aria-pressed={reading}
          aria-label={
            reading
              ? 'Arrêter la lecture vocale du livre'
              : 'Lire le livre à voix haute avec une musique douce'
          }
          title={
            reading
              ? 'Arrêter la lecture'
              : 'Écouter le livre : voix et musique douce'
          }
        >
          {reading ? (
            <>
              <span className="bl-read-toggle__bars" aria-hidden="true">
                <i />
                <i />
                <i />
              </span>
              <span className="bl-read-toggle__label" aria-live="polite">
                {readLabel || 'Lecture en cours'}
              </span>
              <Square
                size={11}
                aria-hidden="true"
                className="bl-read-toggle__stop"
              />
            </>
          ) : (
            <>
              <Volume2 size={15} aria-hidden="true" />
              <span>Lire le livre</span>
            </>
          )}
        </button>
        <button
          type="button"
          className={`bl-theme-toggle${theme === 'ivoire' ? ' is-on' : ''}`}
          onClick={toggleTheme}
          aria-pressed={theme === 'ivoire'}
          aria-label={
            theme === 'ivoire'
              ? 'Éteindre la lumière (thème sombre)'
              : 'Allumer la lumière (thème clair)'
          }
          title={
            theme === 'ivoire'
              ? 'Éteindre la lumière'
              : 'Allumer la lumière'
          }
        >
          {theme === 'ivoire' ? (
            <Lightbulb size={17} aria-hidden="true" />
          ) : (
            <LightbulbOff size={17} aria-hidden="true" />
          )}
        </button>
      </div>

      {/* ===== NAVIGATION ===== */}
      <header className="bl-nav">
        <div className="container-premium bl-nav__inner">
          <button
            type="button"
            className="bl-nav__brand"
            onClick={() =>
              window.scrollTo({
                top: 0,
                behavior: prefersReduced() ? 'auto' : 'smooth',
              })
            }
            aria-label="Kelasi 360 — retour en haut de page"
          >
            <span className="bl-nav__mark">
              <BrandLogo variant="mark" height={28} />
            </span>
            <span className="bl-nav__word font-playfair">
              Kelasi <em>360</em>
            </span>
          </button>

          <nav className="bl-nav__links" aria-label="Navigation principale">
            <button type="button" onClick={() => scrollToId('livre')}>
              Le livre
            </button>
            <button type="button" onClick={() => scrollToId('ecoles')}>
              Écoles
            </button>
            <button type="button" onClick={() => scrollToId('systemes')}>
              Systèmes
            </button>
            <button type="button" onClick={goPricing}>
              Tarifs
            </button>
            <button type="button" onClick={goDocs}>
              Documentation
            </button>
          </nav>

          <SendButton
            label="Se connecter"
            sentLabel="Bienvenue"
            compact
            onClick={goLogin}
          />
        </div>
      </header>

      {/* ===== HERO ===== */}
      <section className="bl-hero" ref={heroRef} aria-labelledby="bl-hero-title">
        {theme === 'ancien' && <StarfieldPattern className="bl-hero__stars" />}
        <div className="bl-hero__grain" aria-hidden="true" />

        <div className="container-premium bl-hero__grid">
          <div className="bl-hero__copy" data-hero-copy>
            <h1 id="bl-hero-title" className="bl-hero__title font-playfair">
              Toute votre école tient dans un seul{' '}
              <em>registre.</em>
            </h1>
            <p className="bl-hero__lead">
              Élèves, notes, bulletins, paiements Mobile Money et WhatsApp :
              Kelasi&nbsp;360 réunit la vie de votre établissement dans un
              registre clair, daté et toujours à jour.
            </p>
            <div className="bl-hero__actions">
              <SendButton onClick={goCreate} />
              <button
                type="button"
                className="bl-btn bl-btn--ghost"
                onClick={() => setFilmOpen(true)}
                ref={filmBtnRef}
              >
                <Play size={15} aria-hidden="true" className="bl-btn__icon" />
                Voir le film
                <span className="bl-btn__meta">· 66 s</span>
              </button>
            </div>

            <dl className="bl-hero__ledger" aria-label="La plateforme en chiffres">
              <div>
                <dt>Établissements</dt>
                <dd>
                  {statsReady ? <AnimatedCounter target={platformStats.schools} /> : '…'}
                </dd>
              </div>
              <div>
                <dt>Familles</dt>
                <dd>
                  {statsReady ? <AnimatedCounter target={platformStats.families} /> : '…'}
                </dd>
              </div>
              <div>
                <dt>Élèves</dt>
                <dd>
                  {statsReady ? <AnimatedCounter target={platformStats.students} /> : '…'}
                </dd>
              </div>
            </dl>
          </div>

          <div className="bl-hero__stage" ref={heroStageRef}>
            <div className="bl-hero__parallax" ref={heroParallaxRef}>
              <img
                ref={heroPosterRef}
                className="bl-hero__poster"
                src="/book/hero-poster-1024.webp"
                alt=""
                draggable={false}
              />
              <canvas ref={heroCanvasRef} className="bl-hero__canvas" />
              <div
                className="bl-hero__opener"
                ref={heroOpenerRef}
                aria-hidden="true"
              >
                <canvas
                  ref={heroOpenerCanvasRef}
                  className="bl-hero__opener-canvas"
                />
              </div>
            </div>
            <button
              type="button"
              className="bl-hero__hit"
              ref={heroHitRef}
              onClick={() => heroApiRef.current?.open()}
              aria-label="Ouvrir le livre Kelasi 360 et feuilletez ses pages"
            />
            <p className="bl-hero__caption">
              <img src="/edugest-logo-mark.png" alt="" aria-hidden="true" />
              Le registre Kelasi 360
              <span className="bl-hero__caption-hint">Cliquez pour ouvrir</span>
            </p>
          </div>
        </div>
      </section>

      {/* ===== LE LIVRE ===== */}
      <BookStage
        onCreate={goCreate}
        onLogin={goLogin}
        onPricing={goPricing}
        onOpen={() => setHeroOpen(true)}
      />

      {/* ===== REGISTRE PUBLIC DES ÉCOLES ===== */}
      <section id="ecoles" className="bl-dir" aria-labelledby="bl-dir-title">
        <div className="container-premium">
          <header className="bl-sec-head">
            <p className="bl-sec-head__kicker">Registre public</p>
            <h2 id="bl-dir-title" className="bl-sec-head__title font-playfair">
              Les écoles inscrites au <em>registre</em>
            </h2>
            <p className="bl-sec-head__lead">
              Parcourez les établissements qui utilisent Kelasi&nbsp;360,
              filtrez par province ou par type, et ouvrez leur page publique.
            </p>
          </header>

          <div className="bl-toolbar" role="search">
            <div className="bl-toolbar__search">
              <Search size={17} aria-hidden="true" />
              <input
                type="search"
                placeholder="Rechercher par nom ou par ville…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                aria-label="Rechercher une école par nom ou par ville"
              />
            </div>
            <AppSelect
              value={province}
              onChange={setProvince}
              options={PROVINCES}
              className="bl-toolbar__select"
              triggerClassName="bl-select"
            />
            <button
              type="button"
              className={`bl-mapbtn${showMap ? ' is-on' : ''}`}
              onClick={() => setShowMap((v) => !v)}
              aria-expanded={showMap}
              aria-controls="bl-dir-map"
            >
              <MapPin size={15} aria-hidden="true" />{' '}
              {showMap ? 'Masquer la carte' : 'Voir la carte'}
            </button>
          </div>

          <div
            className="bl-chips"
            role="group"
            aria-label="Filtrer par type d'établissement"
          >
            {FILTER_CHIPS.map((chip) => (
              <button
                key={chip.key}
                type="button"
                onClick={() => setActiveFilter(chip.key)}
                aria-pressed={activeFilter === chip.key}
                className={`bl-chip${
                  activeFilter === chip.key ? ' is-active' : ''
                }`}
              >
                {chip.label}
                <span className="bl-chip__n">{chipCounts[chip.key] ?? 0}</span>
              </button>
            ))}
            <span className="bl-chips__count" aria-live="polite">
              {loading
                ? 'Chargement du registre…'
                : `${filteredSchools.length} école${
                    filteredSchools.length > 1 ? 's' : ''
                  }`}
            </span>
          </div>

          {showMap && (
            <div id="bl-dir-map" className="bl-dir__map">
              {renderMap(filteredSchools)}
            </div>
          )}

          {loading ? (
            <div className="bl-eccards" aria-hidden="true">
              {[1, 2, 3, 4, 5, 6].map((i) => (
                <div key={i} className="bl-eccard bl-eccard--skeleton">
                  <span className="bl-eccard__cover bl-skel" />
                  <span className="bl-eccard__body">
                    <span className="bl-skel bl-skel--line" />
                    <span className="bl-skel bl-skel--line bl-skel--short" />
                    <span className="bl-skel bl-skel--block" />
                  </span>
                </div>
              ))}
            </div>
          ) : loadError && schools.length === 0 ? (
            <div className="bl-empty" role="alert">
              <p className="bl-empty__title">
                Impossible de charger la liste des écoles
              </p>
              <p className="bl-empty__text">
                La plateforme ne répond pas pour le moment (connexion instable
                ?). Vos écoles ne sont pas perdues.
              </p>
              <button
                type="button"
                className="bl-btn bl-btn--gold bl-btn--sm"
                onClick={() => {
                  setLoadError(false)
                  setLoading(true)
                  setReloadKey((k) => k + 1)
                }}
              >
                Réessayer
              </button>
            </div>
          ) : filteredSchools.length === 0 ? (
            <div className="bl-empty">
              <p className="bl-empty__title">
                {schools.length === 0
                  ? 'Le registre public est encore vierge'
                  : 'Aucune école ne correspond à ces critères'}
              </p>
              <p className="bl-empty__text">
                {schools.length === 0
                  ? 'Créez le premier espace de votre école : il apparaîtra ici dès sa publication.'
                  : 'Essayez une autre province, un autre type d’établissement ou une autre recherche.'}
              </p>
              {filtersActive && schools.length > 0 ? (
                <button
                  type="button"
                  className="bl-btn bl-btn--ink bl-btn--sm"
                  onClick={resetFilters}
                >
                  <RotateCcw size={14} aria-hidden="true" /> Réinitialiser les
                  filtres
                </button>
              ) : (
                <button
                  type="button"
                  className="bl-btn bl-btn--gold bl-btn--sm"
                  onClick={goCreate}
                >
                  Créer mon école
                </button>
              )}
            </div>
          ) : (
            <div className="bl-eccards">
              {filteredSchools.map((school, idx) => (
                <SchoolCard
                  key={school.id}
                  school={school}
                  index={idx}
                  onOpen={openSchool}
                />
              ))}
            </div>
          )}
        </div>
      </section>

      {/* ===== SYSTÈMES SCOLAIRES ===== */}
      <section id="systemes" className="bl-sys" aria-labelledby="bl-sys-title">
        <div className="container-premium">
          <header className="bl-sec-head">
            <p className="bl-sec-head__kicker">Systèmes scolaires</p>
            <h2 id="bl-sys-title" className="bl-sec-head__title font-playfair">
              Chaque école garde <em>son système</em>
            </h2>
            <p className="bl-sec-head__lead">
              Maternelle, primaire, secondaire : choisissez un système pour
              découvrir ses parcours officiels, ses classes, ses options et
              ses horaires types.
            </p>
          </header>

          <div
            className="bl-sys__grid"
            role="group"
            aria-label="Systèmes éducatifs intégrés"
          >
            {EDUCATIONAL_SYSTEMS_LIST.map((sys, i) => {
              const isActive = activeSystemId === sys.id
              return (
                <button
                  key={sys.id}
                  type="button"
                  onClick={() =>
                    setActiveSystemId(isActive ? null : sys.id)
                  }
                  aria-expanded={isActive}
                  aria-controls="bl-sys-panel"
                  style={{ order: i * 2 }}
                  className={`bl-syscard${isActive ? ' is-active' : ''}`}
                >
                  <span className="bl-syscard__head">
                    <span className="bl-syscard__flag">
                      <FlagIcon
                        countryCode={sys.countryCode}
                        className="w-full h-full"
                      />
                    </span>
                    <span className="bl-syscard__id">
                      <span className="bl-syscard__name">
                        {sys.shortLabel}
                      </span>
                      <span className="bl-syscard__country">
                        {sys.country}
                      </span>
                    </span>
                  </span>
                  <span className="bl-syscard__sample">
                    {sys.sampleClasses}
                  </span>
                  <span className="bl-syscard__more">
                    {isActive ? 'Masquer les parcours' : 'Voir les parcours'}
                    <ChevronDown
                      size={14}
                      aria-hidden="true"
                      className={isActive ? 'is-open' : undefined}
                    />
                  </span>
                </button>
              )
            })}

            {activeSystemId && (
              <div
                id="bl-sys-panel"
                ref={sysPanelRef}
                className="bl-sys__panel"
                style={{
                  '--sys-order':
                    Math.max(
                      0,
                      EDUCATIONAL_SYSTEMS_LIST.findIndex(
                        (s) => s.id === activeSystemId,
                      ),
                    ) *
                      2 +
                    1,
                } as CSSProperties}
              >
                <SystemParcoursExplorer systemId={activeSystemId} />
              </div>
            )}
          </div>
        </div>
      </section>

      {footer}

      <HeroReader
        open={heroOpen}
        onClose={closeHeroReader}
        onCreate={goCreate}
        onLogin={goLogin}
        onPricing={goPricing}
      />

      {filmOpen && <FilmModal onClose={closeFilm} triggerRef={filmBtnRef} />}
    </div>
  )
}
