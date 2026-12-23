import Link from 'next/link'
import { ArrowLeft, Mail, ShieldCheck } from 'lucide-react'
import BrandLogo from '@/components/BrandLogo'
import { ScrollReveal } from '@/components/animated'

export interface LegalSection {
  id: string
  title: string
  /** Contenu JSX de la section (paragraphes, listes…) */
  body: React.ReactNode
}

interface LegalShellProps {
  /** Titre affiché en haut de page */
  title: string
  /** Chapô introductif */
  intro: string
  /** Date de dernière mise à jour (texte affiché) */
  updatedAt: string
  sections: LegalSection[]
  /** Lien vers l'autre document légal */
  otherDoc: { href: string; label: string }
}

/**
 * Gabarit des pages légales publiques (Confidentialité, Conditions).
 * Page Next autonome, dans la continuité de /bibliotheque : mêmes tokens de
 * thème (bg-background / text-foreground / border), sommaire ancré sur
 * desktop et replié en haut de page sur mobile.
 */
export default function LegalShell({
  title,
  intro,
  updatedAt,
  sections,
  otherDoc,
}: LegalShellProps) {
  return (
    <main className="relative min-h-screen bg-background text-foreground">
      {/* halo décoratif */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-80 bg-gradient-to-b from-primary/10 via-primary/5 to-transparent"
      />

      <header className="sticky top-0 z-20 border-b bg-background/85 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-6">
          <Link href="/" className="flex items-center gap-2" aria-label="Retour à l'accueil Kelasi 360">
            <BrandLogo height={32} variant="full" />
          </Link>
          <Link
            href="/"
            className="inline-flex items-center gap-2 text-sm text-muted-foreground transition-colors hover:text-foreground"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden />
            Retour à l&apos;accueil
          </Link>
        </div>
      </header>

      <div className="mx-auto max-w-6xl px-6 pb-20 pt-10 sm:pt-14">
        <ScrollReveal>
          <div className="flex flex-wrap items-center gap-4">
            <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/10">
              <ShieldCheck className="h-7 w-7 text-primary" aria-hidden />
            </span>
            <div>
              <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">{title}</h1>
              <p className="mt-1 text-sm text-muted-foreground">Dernière mise à jour : {updatedAt}</p>
            </div>
          </div>
          <p className="mt-5 max-w-3xl text-pretty leading-relaxed text-muted-foreground">{intro}</p>
        </ScrollReveal>

        <div className="mt-10 grid gap-10 lg:grid-cols-[240px_1fr]">
          {/* Sommaire */}
          <nav aria-label="Sommaire" className="lg:sticky lg:top-24 lg:self-start">
            <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Sommaire
            </p>
            <ol className="space-y-1.5 border-l pl-4 text-sm">
              {sections.map((section, index) => (
                <li key={section.id}>
                  <a
                    href={`#${section.id}`}
                    className="text-muted-foreground transition-colors hover:text-foreground"
                  >
                    <span className="mr-1.5 tabular-nums text-muted-foreground/60">{index + 1}.</span>
                    {section.title}
                  </a>
                </li>
              ))}
            </ol>
          </nav>

          {/* Contenu */}
          <div className="min-w-0 space-y-10">
            {sections.map((section, index) => (
              <ScrollReveal key={section.id} delay={Math.min(index * 40, 160)}>
                <section id={section.id} className="scroll-mt-24">
                  <h2 className="text-xl font-semibold tracking-tight">
                    <span className="mr-2 text-primary/70">{index + 1}.</span>
                    {section.title}
                  </h2>
                  <div className="mt-3 space-y-3 text-[15px] leading-relaxed text-muted-foreground [&_a]:font-medium [&_a]:text-foreground [&_a]:underline [&_a]:underline-offset-4 [&_li]:pl-1 [&_strong]:font-semibold [&_strong]:text-foreground [&_ul]:list-disc [&_ul]:space-y-1.5 [&_ul]:pl-5">
                    {section.body}
                  </div>
                </section>
              </ScrollReveal>
            ))}

            <div className="rounded-2xl border bg-card p-6">
              <h2 className="text-lg font-semibold">Une question sur ce document ?</h2>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                Écrivez-nous à{' '}
                <a
                  href="mailto:support@edugest.app"
                  className="inline-flex items-center gap-1.5 font-medium text-foreground underline underline-offset-4"
                >
                  <Mail className="h-3.5 w-3.5" aria-hidden />
                  support@edugest.app
                </a>{' '}
                — nous répondons sous 48 heures ouvrées.
              </p>
              <p className="mt-3 text-sm text-muted-foreground">
                Voir aussi :{' '}
                <Link
                  href={otherDoc.href}
                  className="font-medium text-foreground underline underline-offset-4"
                >
                  {otherDoc.label}
                </Link>
              </p>
            </div>
          </div>
        </div>
      </div>
    </main>
  )
}
