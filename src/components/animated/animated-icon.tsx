'use client'

import React, { useState, useSyncExternalStore } from 'react'
import { animatedIconByName, type AnimatedIconName } from '@/lib/animated-icons'
import { cn } from '@/lib/utils'

// ─────────────────────────────────────────────────────────────────────────────
// AnimatedIcon — icône animée Flaticon de la bibliothèque Kelasi 360.
//
// Rend le GIF animé servi depuis public/icons/animated/, avec repli automatique
// sur le PNG statique quand l'utilisateur demande « réduire les animations »
// (prefers-reduced-motion) ou via la prop `animated={false}`.
//
// Usage : <AnimatedIcon name="eleves" size={56} className="mx-auto" />
// Catalogue complet : page /bibliotheque
// ─────────────────────────────────────────────────────────────────────────────

const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)'

function subscribeReducedMotion(callback: () => void) {
  const mediaQuery = window.matchMedia(REDUCED_MOTION_QUERY)
  mediaQuery.addEventListener('change', callback)
  return () => mediaQuery.removeEventListener('change', callback)
}

export interface AnimatedIconProps {
  /** Icône de la bibliothèque (voir src/lib/animated-icons.ts) */
  name: AnimatedIconName
  /** Taille d'affichage en pixels (rendu net jusqu'à ~96px) */
  size?: number
  /** Texte alternatif ; par défaut le libellé de l'icône */
  alt?: string
  /** false pour forcer la version statique (PNG) */
  animated?: boolean
  /** PNG statique au repos, animation au survol (menus, listes denses) */
  animateOnHover?: boolean
  className?: string
}

export function AnimatedIcon({
  name,
  size = 64,
  alt,
  animated = true,
  animateOnHover = false,
  className,
}: AnimatedIconProps) {
  const def = animatedIconByName[name]
  const [hovered, setHovered] = useState(false)
  const prefersReducedMotion = useSyncExternalStore(
    subscribeReducedMotion,
    () => window.matchMedia(REDUCED_MOTION_QUERY).matches,
    // Côté serveur : on ne connaît pas la préférence, on affiche l'animation.
    () => false
  )

  // La préférence « réduire les animations » prime toujours sur le survol.
  const showAnimation = animated && !prefersReducedMotion && (!animateOnHover || hovered)

  return (
    <img
      src={showAnimation ? def.gif : def.png}
      alt={alt ?? def.label}
      width={size}
      height={size}
      loading="lazy"
      decoding="async"
      draggable={false}
      onMouseEnter={animateOnHover ? () => setHovered(true) : undefined}
      onMouseLeave={animateOnHover ? () => setHovered(false) : undefined}
      className={cn('inline-block select-none', className)}
    />
  )
}
