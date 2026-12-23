'use client'

import { useId, type ElementType, type ReactNode } from 'react'
import { AnimatedIcon } from '@/components/animated/animated-icon'
import type { AnimatedIconName } from '@/lib/animated-icons'

/* ──────────────────────────────────────────────────────────────────────────
 * Pages du livre Kelasi 360 — contenu et mise en page « papier ».
 * Chaque mot est un <span class="bw"> révélé au fil du défilement
 * (voir BookLanding.tsx → applyProgress). Les éléments de mobilier
 * (titre courant, folio) restent toujours visibles.
 * ────────────────────────────────────────────────────────────────────────── */

export type WordPart = { text: string; em?: boolean }

/** Texte « écrit » : chaque mot est enveloppé dans un span révélable. */
export function WT({
  text,
  parts,
  as: Tag = 'p',
  className = '',
}: {
  text?: string
  parts?: WordPart[]
  as?: ElementType
  className?: string
}) {
  const groups = parts ?? [{ text: text ?? '' }]
  return (
    <Tag className={className}>
      {groups.map((g, gi) =>
        g.text
          .split(/\s+/)
          .filter(Boolean)
          .map((w, wi) => (
            <span key={`${gi}-${wi}`} className={`bw${g.em ? ' bw--em' : ''}`}>
              {w}{' '}
            </span>
          )),
      )}
    </Tag>
  )
}

/* ── Éléments visuels de bibliothèque ───────────────────────────────────── */

/** Tampon circulaire « Ex Libris » posé en filigrane sur chaque page. */
function ExLibrisStamp() {
  const id = useId().replace(/:/g, '')
  return (
    <svg className="bl-pg-stamp" viewBox="0 0 120 120" aria-hidden="true">
      <defs>
        <path id={`${id}-ring`} d="M60 60m-41 0a41 41 0 1 1 82 0a41 41 0 1 1-82 0" />
      </defs>
      <g fill="none" stroke="currentColor">
        <circle cx="60" cy="60" r="56" strokeWidth="1.5" />
        <circle cx="60" cy="60" r="53" strokeWidth="0.7" />
        <circle cx="60" cy="60" r="33" strokeWidth="1" />
      </g>
      <text
        fill="currentColor"
        fontSize="8.6"
        fontFamily="var(--font-jetbrains), monospace"
        letterSpacing="1.5"
        fontWeight="600"
      >
        <textPath href={`#${id}-ring`} startOffset="0%">
          EX LIBRIS · KELASI 360 ·
        </textPath>
      </text>
      <g
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M60 50c-6-4-14-5-20-3v27c6-2 14-1 20 3 6-4 14-5 20-3V47c-6-2-14-1-20 3Z" />
        <path d="M60 50v27" />
        <path
          d="M45 54c5-1 9 0 12 2M45 60c5-1 9 0 12 2M45 66c5-1 9 0 12 2M63 56c3-2 7-3 12-2M63 62c3-2 7-3 12-2M63 68c3-2 7-3 12-2"
          strokeWidth="0.9"
          opacity="0.8"
        />
      </g>
      <g fill="currentColor">
        <circle cx="60" cy="14.5" r="1.5" />
        <circle cx="60" cy="105.5" r="1.5" />
        <circle cx="14.5" cy="60" r="1.5" />
        <circle cx="105.5" cy="60" r="1.5" />
      </g>
    </svg>
  )
}

const SHELF_BOOKS: Array<[number, number, number, number]> = [
  // [x, largeur, haut, couleur]
  [2, 8, 6, 1],
  [11, 6, 10, 2],
  [18, 9, 3, 3],
  [28, 7, 8, 4],
  [36, 8, 5, 5],
  [45, 6, 11, 6],
  [52, 9, 4, 7],
  [62, 7, 9, 8],
  [70, 8, 6, 1],
  [79, 6, 10, 4],
  [86, 9, 2, 5],
  [96, 7, 7, 2],
  [104, 8, 5, 3],
  [113, 6, 10, 6],
  [120, 9, 4, 4],
  [130, 7, 8, 8],
  [138, 8, 6, 1],
  [147, 6, 9, 3],
  [154, 5, 7, 2],
]

/** Petite rangée de livres colorés posée sur une étagère (pied de page). */
function ShelfStrip() {
  return (
    <svg className="bl-pg-shelf" viewBox="0 0 161 28" aria-hidden="true">
      {SHELF_BOOKS.map(([x, w, top, c], i) => (
        <rect
          key={i}
          x={x}
          y={top}
          width={w}
          height={25 - top}
          rx="1"
          className={`bl-shelf-b${c}`}
        />
      ))}
      {SHELF_BOOKS.map(([x, w, top], i) => (
        <rect
          key={`band-${i}`}
          x={x + 0.9}
          y={top + 3}
          width={Math.max(1, w - 1.8)}
          height="0.9"
          className="bl-shelf-band"
        />
      ))}
      <rect x="0" y="25" width="161" height="1.6" rx="0.8" className="bl-shelf-plank" />
    </svg>
  )
}

/** Médaillon de l'icône animée de la bibliothèque (une par page). */
function PageMedallion({ name }: { name: AnimatedIconName }) {
  return (
    <span className="bl-medallion" aria-hidden="true">
      <AnimatedIcon name={name} size={72} alt="" className="bl-medallion__icon" />
    </span>
  )
}

/* ── Mobilier de page ───────────────────────────────────────────────────── */

export type PageSide = 'left' | 'right'

export function Page({
  side,
  running,
  folio,
  icon,
  tab,
  children,
  className = '',
}: {
  side: PageSide
  running: string
  folio: string
  /** Icône animée de la bibliothèque affichée dans le médaillon de la page. */
  icon?: AnimatedIconName
  /** Onglet de chapitre sur la tranche du livre (ex. « I », « II »). */
  tab?: string
  children: ReactNode
  className?: string
}) {
  return (
    <div className={`bl-page bl-page--${side} ${className}`}>
      <div className="bl-pg-stamp-wrap">
        <ExLibrisStamp />
      </div>
      {tab && (
        <span className="bl-pg-tab" aria-hidden="true">
          {tab}
        </span>
      )}
      {icon && <PageMedallion name={icon} />}
      <div className="bl-page__run">
        <span>{running}</span>
      </div>
      <div className="bl-page__body">{children}</div>
      <div className="bl-page__foot">
        <span className="bl-page__brand">
          <img src="/edugest-logo-mark.png" alt="" aria-hidden="true" />
          Kelasi 360
        </span>
        <ShelfStrip />
        <span className="bl-page__folio">{folio}</span>
      </div>
      <div className="bl-page__gutter" aria-hidden="true" />
    </div>
  )
}

/* ── Briques de contenu ─────────────────────────────────────────────────── */

type Row = { n: string; title: string; desc: string }

function Rows({ items }: { items: Row[] }) {
  return (
    <ol className="bl-rows">
      {items.map((r) => (
        <li key={r.n} className="bl-row">
          <span className="bl-row__n" aria-hidden="true">
            {r.n}
          </span>
          <div className="bl-row__main">
            <WT as="h4" className="bl-row__t" text={r.title} />
            <WT as="p" className="bl-row__d" text={r.desc} />
          </div>
        </li>
      ))}
    </ol>
  )
}

function ChapterOpener({
  eyebrow,
  title,
  titleEm,
  lead,
  rows,
}: {
  eyebrow: string
  title: string
  titleEm?: string
  lead: string
  rows: Row[]
}) {
  return (
    <>
      <p className="bl-eyebrow">{eyebrow}</p>
      <WT
        as="h2"
        className="bl-title"
        parts={titleEm ? [{ text: title }, { text: titleEm, em: true }] : [{ text: title }]}
      />
      <WT as="p" className="bl-lead" text={lead} />
      <div className="bl-rule" aria-hidden="true" />
      <Rows items={rows} />
    </>
  )
}

/* ── P0 · Sommaire (page de gauche, sous tous les feuillets) ────────────── */

const TOC = [
  { n: 'I', label: 'Élèves & classes', page: '1' },
  { n: 'II', label: 'Paiements', page: '3' },
  { n: 'III', label: 'WhatsApp', page: '5' },
  { n: 'IV', label: 'Pilotage & sécurité', page: '7' },
  { n: '—', label: 'Épilogue', page: '9' },
]

export function PageSommaire() {
  return (
    <Page side="left" running="Édition 2026" folio="i" icon="bibliotheque" tab="S">
      <p className="bl-eyebrow">Kelasi 360</p>
      <WT as="h2" className="bl-title" text="Sommaire" />
      <WT
        as="p"
        className="bl-lead"
        text="Kelasi 360 tient les registres d'une école comme un livre de comptes : chaque page a sa place, chaque écriture est datée, rien ne se perd."
      />
      <ul className="bl-toc" aria-label="Sommaire du livre">
        {TOC.map((t) => (
          <li key={t.label} className="bl-toc__item">
            <span className="bl-toc__n">{t.n}</span>
            <span className="bl-toc__label">{t.label}</span>
            <span className="bl-toc__dots" aria-hidden="true" />
            <span className="bl-toc__page">{t.page}</span>
          </li>
        ))}
      </ul>
      <WT
        as="p"
        className="bl-note"
        text="Écoles maternelles, primaires et secondaires d'Afrique francophone."
      />
    </Page>
  )
}

/* ── P1 · Chapitre I recto ──────────────────────────────────────────────── */

export function PageCh1() {
  return (
    <Page side="right" running="Chapitre I" folio="1" icon="eleves" tab="I">
      <ChapterOpener
        eyebrow="Chapitre I"
        title="Les élèves,"
        titleEm="d'abord."
        lead="Un dossier par élève, une classe par niveau, un bulletin par trimestre. La direction saisit une fois, tout le reste suit."
        rows={[
          {
            n: '01',
            title: 'Dossiers complets',
            desc: 'Identité, tuteur, classe, scolarité : la fiche de l’élève tient sur une page.',
          },
          {
            n: '02',
            title: 'Import CSV',
            desc: 'Reprenez la liste de l’école depuis un tableur, sans tout ressaisir.',
          },
          {
            n: '03',
            title: 'Notes et bulletins verrouillés',
            desc: 'Les notes sont calculées, puis verrouillées : un bulletin ne change plus après impression.',
          },
          {
            n: '04',
            title: 'Classes et emplois du temps',
            desc: 'Maternelle, primaire, secondaire : chaque système garde ses niveaux et ses options.',
          },
        ]}
      />
    </Page>
  )
}

/* ── P2 · Chapitre I verso ──────────────────────────────────────────────── */

const LEDGER_CH1 = [
  { l: 'Dossier élève', r: 'créé, photo, tuteur' },
  { l: 'Inscription', r: 'classe, frais, échéance' },
  { l: 'Évaluation', r: 'notes, coefficients, appréciation' },
  { l: 'Bulletin', r: 'généré, verrouillé, archivé' },
  { l: 'Vie scolaire', r: 'discipline, devoirs, convocations' },
]

export function PageCh1b() {
  return (
    <Page side="left" running="Chapitre I · suite" folio="2" icon="documents" tab="I">
      <p className="bl-eyebrow">Chapitre I · suite</p>
      <WT as="h3" className="bl-subtitle" text="Ce que contient une page d'école" />
      <ul className="bl-ledger" aria-label="Écritures tenues par le registre">
        {LEDGER_CH1.map((row) => (
          <li key={row.l} className="bl-ledger__row">
            <span className="bl-ledger__l">{row.l}</span>
            <span className="bl-ledger__dots" aria-hidden="true" />
            <span className="bl-ledger__r">{row.r}</span>
          </li>
        ))}
      </ul>
      <WT
        as="p"
        className="bl-body"
        text="Chaque écriture est horodatée et rattachée à la personne qui l'a saisie. Le secrétariat avance, la direction garde la vue d'ensemble."
      />
      <WT
        as="blockquote"
        className="bl-quote"
        text="« Une seule saisie suffit : le bulletin, le relevé et la fiche parent se remplissent ensemble. »"
      />
    </Page>
  )
}

/* ── P3 · Chapitre II recto ─────────────────────────────────────────────── */

export function PageCh2() {
  return (
    <Page side="right" running="Chapitre II" folio="3" icon="paiements" tab="II">
      <ChapterOpener
        eyebrow="Chapitre II"
        title="L'argent arrive"
        titleEm="chez vous."
        lead="Kelasi 360 n'encaisse rien pour son compte. Chaque paiement va directement sur le compte de l'école."
        rows={[
          {
            n: '01',
            title: 'Mobile Money avec Moneroo',
            desc: 'Le parent paie depuis son téléphone ; le paiement est confirmé par webhook puis inscrit au grand livre.',
          },
          {
            n: '02',
            title: 'Paiement manuel',
            desc: 'Espèces, virement ou dépôt : la caisse déclare l’encaissement, la direction le rapproche.',
          },
          {
            n: '03',
            title: 'Grand livre sans détention de fonds',
            desc: 'Les fonds ne transitent jamais par Kelasi 360. Nous tenons les écritures, pas l’argent.',
          },
          {
            n: '04',
            title: 'Rapprochement',
            desc: 'Chaque transaction Mobile Money se rapproche d’un reçu en un clic.',
          },
        ]}
      />
    </Page>
  )
}

/* ── P4 · Chapitre II verso ─────────────────────────────────────────────── */

const CIRCUIT = [
  { n: '1', title: 'La dépense est choisie', desc: 'Minerval, inscription, transport, uniforme.' },
  { n: '2', title: 'Le parent paie par Mobile Money', desc: 'Moneroo achemine le montant sur le compte de l’école.' },
  { n: '3', title: 'Le webhook confirme', desc: 'Transaction vérifiée, idempotente, inscrite au grand livre.' },
  { n: '4', title: 'Le reçu part sur WhatsApp', desc: 'Le parent reçoit son reçu, la caisse voit l’entrée.' },
]

export function PageCh2b() {
  return (
    <Page side="left" running="Chapitre II · suite" folio="4" icon="caisse" tab="II">
      <p className="bl-eyebrow">Chapitre II · suite</p>
      <WT as="h3" className="bl-subtitle" text="Le circuit d'un paiement" />
      <ol className="bl-steps">
        {CIRCUIT.map((s) => (
          <li key={s.n} className="bl-step">
            <span className="bl-step__n" aria-hidden="true">
              {s.n}
            </span>
            <div>
              <WT as="h4" className="bl-row__t" text={s.title} />
              <WT as="p" className="bl-row__d" text={s.desc} />
            </div>
          </li>
        ))}
      </ol>
      <WT
        as="p"
        className="bl-body"
        text="Le paiement est libellé dans la devise de l'école. Le catalogue public ne propose que deux voies : Moneroo et le paiement manuel."
      />
      <WT as="blockquote" className="bl-quote" text="« Aucun fonds ne transite par Kelasi 360. »" />
    </Page>
  )
}

/* ── P5 · Chapitre III recto ────────────────────────────────────────────── */

export function PageCh3() {
  return (
    <Page side="right" running="Chapitre III" folio="5" icon="messagerie" tab="III">
      <ChapterOpener
        eyebrow="Chapitre III"
        title="Un numéro"
        titleEm="par école."
        lead="Chaque école connecte son propre numéro WhatsApp. Le numéro de l'école A n'apparaît jamais chez l'école B."
        rows={[
          {
            n: '01',
            title: 'Connexion par code',
            desc: 'Un code à usage unique est envoyé par le numéro de la plateforme, jamais par celui d’une autre école.',
          },
          {
            n: '02',
            title: 'Notifications depuis l’école',
            desc: 'Bulletins, absences, rappels : les parents reçoivent les messages du numéro de leur école.',
          },
          {
            n: '03',
            title: 'Sessions multiples',
            desc: 'Une session par école, isolée sur le serveur. Se connecter ne déconnecte aucune autre école.',
          },
          {
            n: '04',
            title: 'Pas d’auto-déconnexion',
            desc: 'Le serveur surveille la session, la relance et alerte avant toute coupure.',
          },
        ]}
      />
    </Page>
  )
}

/* ── P6 · Chapitre III verso ────────────────────────────────────────────── */

export function PageCh3b() {
  return (
    <Page side="left" running="Chapitre III · suite" folio="6" icon="notifications" tab="III">
      <p className="bl-eyebrow">Chapitre III · suite</p>
      <WT as="h3" className="bl-subtitle" text="Qui envoie quoi" />
      <div className="bl-cards">
        <div className="bl-card">
          <span className="bl-card__tag">Numéro de la plateforme</span>
          <WT as="h4" className="bl-row__t" text="Connexion et service" />
          <WT
            as="p"
            className="bl-row__d"
            text="Code de connexion à usage unique, messages de service Kelasi 360."
          />
        </div>
        <div className="bl-card bl-card--gold">
          <span className="bl-card__tag">Numéro de l’école</span>
          <WT as="h4" className="bl-row__t" text="Notifications aux familles" />
          <WT
            as="p"
            className="bl-row__d"
            text="Convocations, rappels de paiement, reçus, bulletins."
          />
        </div>
      </div>
      <WT
        as="p"
        className="bl-body"
        text="Un parent qui répond au message de l'école écrit à l'école. Kelasi 360 ne s'interpose pas et ne montre jamais le numéro d'une école à une autre."
      />
      <WT
        as="blockquote"
        className="bl-quote"
        text="« Un numéro par école, une session par école, aucune exception. »"
      />
    </Page>
  )
}

/* ── P7 · Chapitre IV recto ─────────────────────────────────────────────── */

export function PageCh4() {
  return (
    <Page side="right" running="Chapitre IV" folio="7" icon="securite" tab="IV">
      <ChapterOpener
        eyebrow="Chapitre IV"
        title="Tout tient dans"
        titleEm="le même registre."
        lead="Des rôles précis, un journal d'audit lisible, des indicateurs à jour : la direction voit l'école telle qu'elle est."
        rows={[
          {
            n: '01',
            title: 'Rôles et permissions',
            desc: 'Direction, secrétariat, caisse, discipline, enseignants, parents : chacun voit ce qui le concerne.',
          },
          {
            n: '02',
            title: 'Journal d’audit',
            desc: 'Qui a modifié quoi, quand. Les actions sensibles laissent une trace consultable.',
          },
          {
            n: '03',
            title: 'Multi-écoles',
            desc: 'Plusieurs établissements réunis dans un espace réseau, avec leurs propres registres.',
          },
          {
            n: '04',
            title: 'Contrôles côté serveur',
            desc: 'Chaque requête est vérifiée par le serveur, jamais uniquement dans le navigateur.',
          },
        ]}
      />
    </Page>
  )
}

/* ── P8 · Chapitre IV verso ─────────────────────────────────────────────── */

const DASH = [
  { l: 'Effectifs', r: 'par classe, niveau, statut' },
  { l: 'Recouvrement', r: 'encaissé, attendu, en retard' },
  { l: 'Vie scolaire', r: 'absences, discipline, devoirs' },
  { l: 'Communication', r: 'envoyés, reçus, échecs' },
]

export function PageCh4b() {
  return (
    <Page side="left" running="Chapitre IV · suite" folio="8" icon="tableau-de-bord" tab="IV">
      <p className="bl-eyebrow">Chapitre IV · suite</p>
      <WT as="h3" className="bl-subtitle" text="Ce que la direction regarde en premier" />
      <ul className="bl-ledger" aria-label="Indicateurs du tableau de bord">
        {DASH.map((row) => (
          <li key={row.l} className="bl-ledger__row">
            <span className="bl-ledger__l">{row.l}</span>
            <span className="bl-ledger__dots" aria-hidden="true" />
            <span className="bl-ledger__r">{row.r}</span>
          </li>
        ))}
      </ul>
      <WT
        as="p"
        className="bl-body"
        text="Les chiffres affichés sur cette page viennent de la plateforme en direct : établissements, familles et élèves inscrits."
      />
      <WT
        as="blockquote"
        className="bl-quote"
        text="« Le registre public se consulte plus bas, comme une page de l'école. »"
      />
    </Page>
  )
}

/* ── P9 · Épilogue (page de droite, sous tous les feuillets) ────────────── */

export function PageEpilogue({
  onCreate,
  onLogin,
  onPricing,
}: {
  onCreate: () => void
  onLogin: () => void
  onPricing: () => void
}) {
  return (
    <Page side="right" running="Épilogue" folio="9" icon="ecoles" tab="✦" className="bl-page--epilogue">
      <p className="bl-eyebrow">Épilogue</p>
      <WT
        as="h2"
        className="bl-title"
        parts={[{ text: 'Ouvrez votre ' }, { text: 'registre.', em: true }]}
      />
      <WT
        as="p"
        className="bl-lead"
        text="Créez l'espace de votre école, importez vos élèves, invitez les parents. Le reste se remplit au fil de l'année."
      />
      <div className="bl-rule" aria-hidden="true" />
      <div className="bl-cta">
        <button type="button" onClick={onCreate} className="bl-btn bl-btn--gold">
          Créer mon école
        </button>
        <button type="button" onClick={onLogin} className="bl-btn bl-btn--ink">
          Se connecter
        </button>
      </div>
      <button type="button" onClick={onPricing} className="bl-link">
        Voir les tarifs <span aria-hidden="true">→</span>
      </button>
      <WT
        as="p"
        className="bl-note bl-note--epilogue"
        text="Édition 2026 · Gestion scolaire · Écoles, élèves, paiements."
      />
    </Page>
  )
}

/* ── Registre des pages ─────────────────────────────────────────────────── */

export const PAGE_RUNNING = [
  'Édition 2026',
  'Chapitre I',
  'Chapitre I · suite',
  'Chapitre II',
  'Chapitre II · suite',
  'Chapitre III',
  'Chapitre III · suite',
  'Chapitre IV',
  'Chapitre IV · suite',
  'Épilogue',
] as const

/** Libellé du haut de scène pour chaque double page (0 → 4). */
export const SPREAD_LABELS = [
  { kicker: 'Chapitre I', title: 'Élèves & classes' },
  { kicker: 'Chapitre II', title: 'Paiements' },
  { kicker: 'Chapitre III', title: 'WhatsApp' },
  { kicker: 'Chapitre IV', title: 'Pilotage & sécurité' },
  { kicker: 'Épilogue', title: 'Ouvrez votre registre' },
] as const

export const LEAVES = 4
export const FLIP_START = 0.55
export const FLIP_END = 0.98
