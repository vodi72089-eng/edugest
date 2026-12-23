'use client'

/* Ampoule « éclaire la page » pour les pages publiques sombres
   (vérification de document, retrouver mon enfant, vérification OTP).
   Allumée : la page entière passe en clair. Le choix est mémorisé. */

import { useEffect, useSyncExternalStore } from 'react'
import { Lightbulb, LightbulbOff } from 'lucide-react'

const KEY = 'kelasi.pageLight'
const EVENT = 'kelasi:page-light'

function getSnapshot(): boolean {
  try {
    return localStorage.getItem(KEY) === '1'
  } catch {
    return false
  }
}
const getServerSnapshot = () => false
function subscribe(cb: () => void) {
  window.addEventListener(EVENT, cb)
  window.addEventListener('storage', cb)
  return () => {
    window.removeEventListener(EVENT, cb)
    window.removeEventListener('storage', cb)
  }
}

export default function PageLightBulb() {
  const on = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot)

  // Le mode clair ne s'applique que tant que cette page est montée.
  useEffect(() => {
    document.documentElement.classList.toggle('k-page-light', on)
    return () => document.documentElement.classList.remove('k-page-light')
  }, [on])

  const toggle = () => {
    try {
      localStorage.setItem(KEY, on ? '0' : '1')
    } catch {
      /* stockage indisponible */
    }
    window.dispatchEvent(new Event(EVENT))
  }

  return (
    <button
      type="button"
      onClick={toggle}
      aria-pressed={on}
      aria-label={on ? 'Éteindre : revenir au thème sombre' : 'Allumer : passer la page en clair'}
      title={on ? 'Éteindre la lumière' : 'Allumer la lumière'}
      className={`k-page-bulb${on ? ' is-on' : ''}`}
    >
      {on ? <Lightbulb size={18} aria-hidden="true" /> : <LightbulbOff size={18} aria-hidden="true" />}
    </button>
  )
}
