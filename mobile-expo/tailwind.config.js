/**
 * Design tokens Tailwind — ÉduGest mobile.
 *
 * ⚠️ Source de vérité visuelle : `src/theme/colors.ts`. Les valeurs ci-dessous
 * sont la conversion sRGB exacte des tokens OKLCH du web (`src/lib/constants.ts`)
 * — React Native ne sait pas rendre `oklch()`. Ne jamais écrire une couleur en
 * dur dans un composant : ajouter le token ici et l'utiliser via `className` ou
 * `colors`.
 *
 * Anti-« vibe code » (voir DESIGN.md) :
 *  - UNE couleur de marque (vert profond), UN accent métallique (or) ;
 *  - pas de dégradé violet, pas d'indigo, pas d'Inter, pas d'emoji-icône ;
 *  - rayons et ombres limités à l'échelle ci-dessous (pas de valeurs au hasard).
 */
/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./app/**/*.{ts,tsx}', './src/**/*.{ts,tsx}'],
  presets: [require('nativewind/preset')],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        // Marque
        accent: '#008c6c',
        'accent-deep': '#006871',
        'accent-soft': '#d4f8ed',
        gold: '#e48e26',
        'gold-deep': '#be7100',
        'gold-soft': '#ffe8cc',
        // Sémantique
        success: '#3a9742',
        'success-soft': '#dff6de',
        warning: '#e48e26',
        danger: '#d73337',
        info: '#3a84ca',
        // Surfaces & texte
        surface: '#f7fbfa',
        ivory: '#f2f6f5',
        'ivory-warm': '#edf4f1',
        card: '#ffffff',
        border: '#e2e5e8',
        'border-light': '#d8e0dd',
        ink: '#050c13',
        'ink-soft': '#4d5660',
        muted: '#636a71',
        // Sombre (sidebar / landing / écrans premium)
        night: '#050c13',
        'night-alt': '#051a15',
      },
      fontFamily: {
        sans: ['Jakarta_400Regular'],
        'sans-medium': ['Jakarta_500Medium'],
        'sans-semibold': ['Jakarta_600SemiBold'],
        'sans-bold': ['Jakarta_700Bold'],
        'sans-black': ['Jakarta_800ExtraBold'],
        display: ['Playfair_600SemiBold'],
        'display-bold': ['Playfair_700Bold'],
        'display-italic': ['Playfair_400Regular_Italic'],
        mono: ['JetBrainsMono_400Regular'],
        'mono-bold': ['JetBrainsMono_700Bold'],
      },
      fontSize: {
        // Échelle mobile (inlineRem = 14px) — 6 paliers, pas 20.
        micro: ['10px', { lineHeight: '14px', letterSpacing: '0.08em' }],
        tiny: ['12px', { lineHeight: '16px' }],
        small: ['13px', { lineHeight: '18px' }],
        body: ['15px', { lineHeight: '21px' }],
        title: ['18px', { lineHeight: '24px' }],
        headline: ['22px', { lineHeight: '28px' }],
        display: ['30px', { lineHeight: '34px', letterSpacing: '-0.02em' }],
      },
      borderRadius: {
        card: '16px',
        field: '12px',
        pill: '999px',
      },
      spacing: {
        // Rythme vertical : 4 / 8 / 12 / 16 / 20 / 24 / 32 / 40
        gutter: '16px',
        screen: '20px',
      },
    },
  },
  plugins: [],
};
