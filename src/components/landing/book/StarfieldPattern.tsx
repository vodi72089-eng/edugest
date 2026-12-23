// From Uiverse.io by SelfMadeSystem - https://uiverse.io/SelfMadeSystem/sweet-dolphin-36
// MIT License, Copyright (c) SelfMadeSystem (SelfMadeSystem)
//
// Motif animé (pluie d'étoiles) affiché en fond du héros quand le thème sombre
// est actif. Classes préfixées `k-starfield` : aucun conflit avec le reste de
// la feuille. Une lueur suit le pointeur pour que le motif réagisse au curseur.
'use client'

import { useEffect, useRef } from 'react'

export default function StarfieldPattern({ className = '' }: { className?: string }) {
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    if (!window.matchMedia('(pointer: fine)').matches) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    let raf = 0
    let x = 0
    let y = 0
    const onMove = (e: PointerEvent) => {
      const r = el.getBoundingClientRect()
      x = e.clientX - r.left
      y = e.clientY - r.top
      if (raf) return
      raf = requestAnimationFrame(() => {
        raf = 0
        el.style.setProperty('--mx', `${x.toFixed(0)}px`)
        el.style.setProperty('--my', `${y.toFixed(0)}px`)
      })
    }
    window.addEventListener('pointermove', onMove, { passive: true })
    return () => {
      window.removeEventListener('pointermove', onMove)
      if (raf) cancelAnimationFrame(raf)
    }
  }, [])

  return <div ref={ref} className={`k-starfield ${className}`.trim()} aria-hidden="true" />
}
