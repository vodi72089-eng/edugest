// From Uiverse.io by SelfMadeSystem - https://uiverse.io/SelfMadeSystem/sweet-dolphin-36
// MIT License, Copyright (c) SelfMadeSystem (SelfMadeSystem)
//
// Motif animé (pluie d'étoiles) affiché en fond du héros quand le thème sombre
// est actif. Classes préfixées `k-starfield` : aucun conflit avec le reste de
// la feuille. Le HTML d'origine (`<div class="container">`) est conservé tel
// quel, seule la classe change.

export default function StarfieldPattern({ className = '' }: { className?: string }) {
  return <div className={`k-starfield ${className}`.trim()} aria-hidden="true" />
}
