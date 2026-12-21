'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode, RefObject } from 'react'
import gsap from 'gsap'
import {
  Search,
  MapPin,
  Star,
  X,
  Play,
  ChevronDown,
  RotateCcw,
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
  const [activeSystemId, setActiveSystemId] = useState<string | null>(null)
  const [platformStats, setPlatformStats] = useState({
    schools: 0,
    students: 0,
    families: 0,
  })
  const [loadError, setLoadError] = useState(false)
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
      try {
        const statsRes = await fetch('/api/public/stats')
        const statsJson = await statsRes.json()
        if (!cancelled && statsJson.data) {
          setPlatformStats({
            schools: statsJson.data.schools ?? 0,
            students: statsJson.data.students ?? 0,
            families: statsJson.data.families ?? 0,
          })
        }
      } catch (e) {
        console.error(e)
      }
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

  /* ── Hero : livre Blender scrubbé + parallaxe pointeur + entrée GSAP ────── */

  const heroRef = useRef<HTMLElement>(null)
  const heroStageRef = useRef<HTMLDivElement>(null)
  const heroParallaxRef = useRef<HTMLDivElement>(null)
  const heroCanvasRef = useRef<HTMLCanvasElement>(null)
  const heroPosterRef = useRef<HTMLImageElement>(null)

  useEffect(() => {
    const hero = heroRef.current
    const stage = heroStageRef.current
    const parallax = heroParallaxRef.current
    const canvas = heroCanvasRef.current
    const poster = heroPosterRef.current
    if (!hero || !stage || !parallax || !canvas) return

    const reduce = prefersReduced()
    let cancelled = false
    let seq: Sequence | null = null
    let meta: SeqMeta | null = null
    let raf = 0
    let queued = false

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
      if (!seq || !meta || reduce) return
      const h = hero!.offsetHeight || window.innerHeight
      const p = clamp01(window.scrollY / (h * 0.85))
      seq.draw(p * (meta.frames - 1))
    }

    function onScroll() {
      if (queued) return
      queued = true
      raf = requestAnimationFrame(drawForScroll)
    }

    let listeners: (() => void) | null = null
    if (!reduce) {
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
        const r = hero!.getBoundingClientRect()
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
      window.addEventListener('scroll', onScroll, { passive: true })
      listeners = () => {
        hero.removeEventListener('pointermove', onMove)
        hero.removeEventListener('pointerleave', onLeave)
        window.removeEventListener('scroll', onScroll)
      }
    }

    ;(async () => {
      const all = await getMeta()
      if (cancelled) return
      meta = all.hero
      seq = createSequence('hero', meta, canvas, () => {
        poster?.classList.add('is-live')
      })
      if (reduce) seq.draw(meta.frames - 1)
      else drawForScroll()
    })()

    return () => {
      cancelled = true
      listeners?.()
      cancelAnimationFrame(raf)
      ctx.revert()
      seq?.destroy()
    }
  }, [])

  /* ── Rendu ──────────────────────────────────────────────────────────────── */

  return (
    <div className="bl-root">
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

          <button type="button" className="bl-nav__cta" onClick={goLogin}>
            Se connecter
          </button>
        </div>
      </header>

      {/* ===== HERO ===== */}
      <section className="bl-hero" ref={heroRef} aria-labelledby="bl-hero-title">
        <div className="bl-hero__glow" aria-hidden="true" />
        <div className="bl-hero__grain" aria-hidden="true" />

        <div className="container-premium bl-hero__grid">
          <div className="bl-hero__copy" data-hero-copy>
            <p className="bl-hero__kicker">
              <span className="bl-hero__kicker-line" aria-hidden="true" />
              Édition 2026 · Gestion scolaire
            </p>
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
              <button
                type="button"
                className="bl-btn bl-btn--gold"
                onClick={goCreate}
              >
                Créer mon école
              </button>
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
                  <AnimatedCounter target={platformStats.schools} />
                </dd>
              </div>
              <div>
                <dt>Familles</dt>
                <dd>
                  <AnimatedCounter target={platformStats.families} />
                </dd>
              </div>
              <div>
                <dt>Élèves</dt>
                <dd>
                  <AnimatedCounter target={platformStats.students} />
                </dd>
              </div>
            </dl>
          </div>

          <div
            className="bl-hero__stage"
            ref={heroStageRef}
            aria-hidden="true"
          >
            <div className="bl-hero__halo" />
            <div className="bl-hero__parallax" ref={heroParallaxRef}>
              <img
                ref={heroPosterRef}
                className="bl-hero__poster"
                src="/book/hero-poster.webp"
                alt=""
                draggable={false}
              />
              <canvas ref={heroCanvasRef} className="bl-hero__canvas" />
            </div>
            <p className="bl-hero__caption">Le registre Kelasi 360</p>
          </div>
        </div>
      </section>

      {/* ===== LE LIVRE ===== */}
      <BookStage
        onCreate={goCreate}
        onLogin={goLogin}
        onPricing={goPricing}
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
            {EDUCATIONAL_SYSTEMS_LIST.map((sys) => {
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
          </div>

          {activeSystemId && (
            <div id="bl-sys-panel" className="bl-sys__panel">
              <SystemParcoursExplorer systemId={activeSystemId} />
            </div>
          )}
        </div>
      </section>

      {footer}

      {filmOpen && <FilmModal onClose={closeFilm} triggerRef={filmBtnRef} />}
    </div>
  )
}
