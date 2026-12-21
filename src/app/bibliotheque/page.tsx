import type { Metadata } from 'next'
import Link from 'next/link'
import { AnimatedIcon } from '@/components/animated/animated-icon'
import { ScrollReveal, StaggerContainer, StaggerItem } from '@/components/animated'
import {
  ANIMATED_ICON_CATEGORIES,
  animatedIcons,
  animatedIconsByCategory,
} from '@/lib/animated-icons'
import { ArrowLeft, ExternalLink, Sparkles } from 'lucide-react'

export const metadata: Metadata = {
  title: "Bibliothèque d'éléments animés — Kelasi 360",
  description:
    "Collection d'icônes animées Flaticon (style « Basic Accent Outline ») intégrée à Kelasi 360 : écoles, élèves, enseignants, paiements, présences, statistiques…",
}

// ─────────────────────────────────────────────────────────────────────────────
// /bibliotheque — catalogue vivant de la bibliothèque d'éléments animés.
// Chaque icône est servie localement (public/icons/animated/) et réutilisable
// via <AnimatedIcon name="…" />. Les GIF proviennent de Flaticon (licence
// gratuite avec attribution) : les crédits complets sont affichés en bas de page.
// ─────────────────────────────────────────────────────────────────────────────

const USAGE_SNIPPET = `import { AnimatedIcon } from '@/components/animated'

<AnimatedIcon name="eleves" size={56} />
<AnimatedIcon name="paiements" size={48} className="mx-auto" />
// Version statique (PNG) : <AnimatedIcon name="eleves" animated={false} />`

export default function BibliothequePage() {
  return (
    <main className="relative min-h-screen bg-background text-foreground">
      {/* halo décoratif */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-80 bg-gradient-to-b from-primary/10 via-primary/5 to-transparent"
      />

      <section className="mx-auto max-w-6xl px-6 pt-10 pb-4">
        <Link
          href="/"
          className="inline-flex items-center gap-2 text-sm text-muted-foreground transition-colors hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden />
          Retour à l&apos;accueil
        </Link>

        <ScrollReveal>
          <div className="mt-6 flex flex-wrap items-center gap-4">
            <span className="flex h-16 w-16 items-center justify-center rounded-2xl bg-primary/10">
              <Sparkles className="h-8 w-8 text-primary" aria-hidden />
            </span>
            <div>
              <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">
                Bibliothèque d&apos;éléments animés
              </h1>
              <p className="mt-1 text-muted-foreground">
                {animatedIcons.length} icônes animées · {ANIMATED_ICON_CATEGORIES.length} catégories ·
                style Flaticon « Basic Accent Outline » (auteur&nbsp;: Freepik)
              </p>
            </div>
          </div>
        </ScrollReveal>

        <ScrollReveal delay={120}>
          <p className="mt-6 max-w-3xl text-pretty leading-relaxed text-muted-foreground">
            Réutilisable partout dans l&apos;application via le composant{' '}
            <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-[13px] text-foreground">
              &lt;AnimatedIcon /&gt;
            </code>{' '}
            — animation GIF transparente, repli automatique sur PNG statique pour les
            visiteurs qui demandent la réduction des animations.
          </p>
        </ScrollReveal>

        <ScrollReveal delay={200}>
          <pre className="mt-6 overflow-x-auto rounded-2xl border bg-muted/40 p-4 font-mono text-[13px] leading-relaxed">
            <code>{USAGE_SNIPPET}</code>
          </pre>
        </ScrollReveal>
      </section>

      {ANIMATED_ICON_CATEGORIES.map((category) => {
        const icons = animatedIconsByCategory[category]
        if (!icons.length) return null
        return (
          <section key={category} className="mx-auto max-w-6xl px-6 pt-8">
            <ScrollReveal>
              <h2 className="text-xl font-semibold tracking-tight">{category}</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                {icons.length} élément{icons.length > 1 ? 's' : ''}
              </p>
            </ScrollReveal>

            <StaggerContainer className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
              {icons.map((icon) => (
                <StaggerItem key={icon.name}>
                  <figure className="group flex h-full flex-col items-center gap-3 rounded-2xl border bg-card p-5 text-center shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-md">
                    <span className="flex h-20 w-20 items-center justify-center rounded-full bg-muted/60 transition-colors group-hover:bg-muted">
                      <AnimatedIcon name={icon.name} size={56} />
                    </span>
                    <figcaption className="text-sm font-medium leading-snug">
                      {icon.label}
                    </figcaption>
                    <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-[11px] text-muted-foreground">
                      name=&quot;{icon.name}&quot;
                    </code>
                  </figure>
                </StaggerItem>
              ))}
            </StaggerContainer>
          </section>
        )
      })}

      <section className="mx-auto max-w-6xl px-6 pt-12 pb-16">
        <ScrollReveal>
          <div className="rounded-2xl border bg-card p-6">
            <h2 className="text-lg font-semibold">Licence &amp; crédits</h2>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
              Icônes animées issues de{' '}
              <a
                href="https://www.flaticon.com/animated-icons"
                target="_blank"
                rel="noopener noreferrer"
                className="font-medium text-foreground underline underline-offset-4 hover:text-primary"
              >
                Flaticon — Animated Icons
              </a>
              , créées par l&apos;auteur{' '}
              <a
                href="https://www.flaticon.com/authors/freepik"
                target="_blank"
                rel="noopener noreferrer"
                className="font-medium text-foreground underline underline-offset-4 hover:text-primary"
              >
                Freepik
              </a>{' '}
              (style « Basic Accent Outline »). Licence Flaticon : gratuite pour un
              usage personnel et commercial <strong>avec attribution obligatoire</strong>.
              Les fichiers sont auto-hébergés dans{' '}
              <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-[12px]">
                public/icons/animated/
              </code>
              .
            </p>

            <ul className="mt-4 grid gap-x-6 gap-y-2 sm:grid-cols-2 lg:grid-cols-3">
              {animatedIcons.map((icon) => (
                <li key={icon.name}>
                  <a
                    href={icon.source}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-[13px] text-muted-foreground transition-colors hover:text-foreground"
                  >
                    {icon.label}
                    <ExternalLink className="h-3 w-3 shrink-0" aria-hidden />
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </ScrollReveal>
      </section>
    </main>
  )
}
