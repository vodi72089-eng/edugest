'use client'

/* Curseur personnalisé de la landing : un petit cercle en or qui suit le
   pointeur avec une légère inertie, grossit sur les éléments interactifs et se
   comprime au clic. Le pointeur natif reste visible (on ne le masque jamais).
   Désactivé au toucher et si l'utilisateur préfère réduire les animations. */

import { useEffect } from 'react'
import gsap from 'gsap'

export default function CursorHalo() {
  useEffect(() => {
    if (typeof window === 'undefined') return
    if (!window.matchMedia('(pointer: fine)').matches) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return

    const el = document.createElement('div')
    el.className = 'k-cursor'
    el.setAttribute('aria-hidden', 'true')
    document.body.appendChild(el)

    gsap.set(el, { xPercent: -50, yPercent: -50, opacity: 0 })
    const xTo = gsap.quickTo(el, 'x', { duration: 0.32, ease: 'power3.out' })
    const yTo = gsap.quickTo(el, 'y', { duration: 0.32, ease: 'power3.out' })
    let shown = false

    const onMove = (e: PointerEvent) => {
      if (!shown) {
        shown = true
        gsap.set(el, { x: e.clientX, y: e.clientY, opacity: 1 })
      }
      xTo(e.clientX)
      yTo(e.clientY)
    }
    const isInteractive = (t: EventTarget | null) =>
      t instanceof Element &&
      !!t.closest('a, button, input, select, textarea, label, [role="button"]')
    const onOver = (e: PointerEvent) => {
      el.classList.toggle('is-active', isInteractive(e.target))
    }
    const onDown = () => el.classList.add('is-down')
    const onUp = () => el.classList.remove('is-down')
    const onLeave = () => {
      shown = false
      gsap.to(el, { opacity: 0, duration: 0.2 })
    }

    window.addEventListener('pointermove', onMove, { passive: true })
    window.addEventListener('pointerover', onOver, { passive: true })
    window.addEventListener('pointerdown', onDown, { passive: true })
    window.addEventListener('pointerup', onUp, { passive: true })
    document.documentElement.addEventListener('pointerleave', onLeave)

    return () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerover', onOver)
      window.removeEventListener('pointerdown', onDown)
      window.removeEventListener('pointerup', onUp)
      document.documentElement.removeEventListener('pointerleave', onLeave)
      gsap.killTweensOf(el)
      el.remove()
    }
  }, [])

  return null
}
