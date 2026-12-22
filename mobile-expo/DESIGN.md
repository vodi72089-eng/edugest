# EduGest Mobile — Design System & règles anti-« vibe code »

> Document de référence **obligatoire** avant d'écrire un écran. Un écran qui ne
> respecte pas cette checklist est refusé en revue.

## Pourquoi ce document

Une app générée par IA se reconnaît en 3 secondes : dégradé violet, police Inter,
icônes stock, grille de 3 cartes identiques, emojis à la place d'icônes, ombres
et rayons aléatoires. C'est ce que la recherche appelle le **AI-slop**. EduGest a
déjà une identité forte côté web (vert profond + or, Playfair + Jakarta, filet
doré en en-tête) : la version mobile doit la **prolonger**, pas repartir de zéro.

Références exploitées pour ce document :

- [Nativewind vs Tamagui vs Gluestack: React Native UI in 2026](https://kanopylabs.com/blog/nativewind-vs-tamagui-vs-gluestack) — choix de la couche de style (NativeWind = défaut pour une app **mobile-only** au design **custom** ; Tamagui se justifie surtout en universel web+native ; Gluestack pour des composants prêts à l'emploi).
- [Growth — UX & Design (anti-AI-slop layer), celo-org/celopedia-skills](https://github.com/celo-org/celopedia-skills/blob/a75d1974/skills/celopedia-skill/references/growth-ux-design.md) — « One color is a brand. Five colors is decoration. », mobile-first 360×640, signaux de confiance, quick wins (remplacer Inter, remplacer le dégradé violet, remplacer les icônes stock, ajouter un visuel d'ancrage).
- [Native tabs — Expo Router](https://docs.expo.dev/router/advanced/native-tabs/) — onglets natifs (SDK 54+), à préférer à une tab bar JS.
- [Mobile design thinking (agentic-awesome-skills)](https://github.com/sickn33/agentic-awesome-skills/blob/main/skills/mobile-design/mobile-design-thinking.md) — hiérarchie d'un écran mobile, densité, décisions avant décoration.

## 1. Les 10 règles non négociables

| # | Règle | Interdit | Attendu chez EduGest |
|---|-------|----------|----------------------|
| 1 | **Une couleur de marque** | dégradé violet/indigo, 5 couleurs décoratives | vert profond `#008c6c` = marque ; or `#e48e26` = accent métallique unique (filets, badges, CTA secondaires) |
| 2 | **Typographie distinctive** | Inter, Roboto par défaut | Plus Jakarta Sans (texte), Playfair Display (titres de marque), JetBrains Mono (matricules, montants techniques) |
| 3 | **Icônes cohérentes** | emojis comme icônes, mélange de 3 sets | `lucide-react-native` uniquement, taille 16/18/20/24, `strokeWidth` 1.75 |
| 4 | **Un visuel d'ancrage** | rien de reconnaissable | le **filet doré** (`rule-gold`) au-dessus de chaque titre d'écran + monogramme carré arrondi pour les écoles |
| 5 | **Mobile d'abord (360×640)** | layout pensé desktop puis réduit | une colonne, zones tactiles ≥ 44 pt, marges 20 px, pas de texte < 12 px |
| 6 | **Bento, pas grille uniforme** | 3 cartes identiques alignées | tuile « héros » (chiffre clé) + tuiles secondaires de tailles différentes |
| 7 | **Échelle fermée** | rayons/ombres/tailles au hasard | rayons `card 16 / field 12 / pill` ; 3 ombres ; 8 tailles de texte (voir §3) |
| 8 | **États systématiques** | écran vide sans explication, spinner infini | tout écran gère `loading` (squelette), `empty` (message + action), `error` (message + réessayer), `offline` |
| 9 | **Langue de l'utilisateur** | jargon technique, anglais | français, vocabulaire scolaire (« matricule », « tranche », « minerval »), jamais « API », « endpoint », « token » |
| 10 | **Confiance avant esthétique** | chiffres inventés, faux avis | données réelles de l'API, badges « vérifié » quand la donnée l'est, aucune statistique factice |

## 2. Identité

- **Marque** : vert profond. **Accent** : or. **Neutre chaud** : ivoire (jamais de blanc pur en fond d'écran).
- **Surfaces** : écrans clairs = `bg-ivory` ; écrans premium/plataire et en-têtes = `bg-night` (`#050c13`) avec texte `white/90`.
- **Filet doré** : signature visuelle reprise du web (`h-1.5 w-8 rounded-pill bg-gold`).
- **Monogramme** : carré arrondi 44 px, dégradé vertical vert→or, initiales en Jakarta 700. Identique à la sidebar web.

## 3. Tokens

### Couleurs (conversion sRGB exacte des tokens OKLCH du web)

| Token | Hex | Usage |
|-------|-----|-------|
| `accent` | `#008c6c` | actions primaires, navigation active, valeurs positives |
| `accent-deep` | `#006871` | états pressés, dégradés |
| `accent-soft` | `#d4f8ed` | fonds de badge « actif », tuiles informatives |
| `gold` | `#e48e26` | accent de marque, filets, CTA secondaires, chiffres clés |
| `gold-soft` | `#ffe8cc` | fonds de badge « à renouveler » |
| `success` / `success-soft` | `#3a9742` / `#dff6de` | payé, présent, approuvé |
| `warning` | `#e48e26` | partiel, en attente |
| `danger` | `#d73337` | impayé, absent, refusé |
| `info` | `#3a84ca` | information neutre |
| `ink` / `ink-soft` / `muted` | `#050c13` / `#4d5660` / `#636a71` | titres / texte courant / texte secondaire |
| `ivory` / `ivory-warm` / `surface` / `card` | `#f2f6f5` / `#edf4f1` / `#f7fbfa` / `#ffffff` | fonds d'écran / fonds alternés / fonds de section / cartes |
| `border` / `border-light` | `#e2e5e8` / `#d8e0dd` | séparateurs, contours de champ |
| `night` / `night-alt` | `#050c13` / `#051a15` | écrans sombres, dégradé de marque |

### Typographie

`display` 30/34 (chiffre héros) · `headline` 22/28 · `title` 18/24 · `body` 15/21 · `small` 13/18 · `tiny` 12/16 · `micro` 10/14 (majuscules espacées, libellés). **Jamais** en dessous de 12 px pour du contenu.

### Espacement

4 / 8 / 12 / 16 / 20 / 24 / 32 / 40. Marges d'écran = 20. Hauteur de ligne de liste = 64. Zone tactile minimale = 44.

### Rayons / ombres / mouvement

`card 16` · `field 12` · `pill 999`. Trois ombres seulement : `sm` (cartes), `md` (feuilles), `lg` (modales). Mouvement : 150–250 ms, `ease-out`, jamais de rebond > 1.05 ni d'animation > 400 ms.

## 4. Anatomie d'un écran

```
<Screen>                          // SafeArea + fond ivoire + StatusBar
  <AppBar title="Élèves" />       // optionnel : retour, recherche, action
  <rule-gold />                   // ancrage de marque, toujours au-dessus du titre
  <SectionHeader title="..." />
  <FlashList … />                 // listes virtualisées pour > 20 éléments
  <Fab />                         // action principale, une seule par écran
</Screen>
```

Règles de structure : **une** action principale par écran ; le titre d'écran fait au plus 2 mots ; la recherche vit dans l'AppBar quand elle est globale, dans la section quand elle est locale ; les filtres sont des puces horizontales, jamais un `<Picker>` caché.

## 5. Composants et leurs états

| Composant | États obligatoires |
|-----------|--------------------|
| `Button` | `primary` (vert), `gold`, `outline`, `ghost`, `danger` · `loading` · `disabled` · hauteur 48 |
| `Input` | `default`, `focus` (anneau vert 2 px), `error` (texte + bord danger), `disabled` |
| `Card` | `default`, `interactive` (press), `accent-left` (barre de couleur = statut) |
| `StatCard` | valeur `tabular-nums`, libellé `micro`, icône dans une pastille dégradée |
| `Badge` | `success` / `warning` / `danger` / `info` / `neutral` — jamais plus de 2 badges par ligne |
| `EmptyState` | illustration lucide 40 px + phrase + action |
| `ErrorState` | cause lisible + bouton « Réessayer » |
| `Skeleton` | même gabarit que le contenu final (pas de rectangle générique) |

## 6. Accessibilité & robustesse

- `accessibilityLabel` sur toute icône-action ; `accessibilityRole="button"`.
- Contraste ≥ 4.5:1 (les couples du tableau §3 sont validés).
- Support du texte agrandi (pas de hauteur fixe sur les lignes de texte).
- Réseau instable : React Query avec `retry: 1`, cache 5 min, bannière hors-ligne, jamais de spinner infini.
- Montants toujours formatés par `formatCurrency` (jamais de concaténation manuelle).

## 7. Checklist de revue (à cocher avant de proposer un écran)

1. [ ] Aucune couleur en dur : tout vient de `src/theme/colors.ts` / classes Tailwind du thème.
2. [ ] Le filet doré et le titre suivent l'anatomie §4.
3. [ ] Les 4 états (§1 règle 8) existent réellement (pas de `if (loading) return null`).
4. [ ] Zones tactiles ≥ 44 pt, texte ≥ 12 px, icônes lucide uniquement.
5. [ ] Données réelles de l'API, aucun chiffre de démonstration.
6. [ ] Libellés en français métier (matricule, tranche, minerval…).
7. [ ] Testé sur écran 360×640 et 430×932, clair et sombre (si l'écran est sombre).
8. [ ] `npx tsc --noEmit` + `npm run lint` sans erreur.

## 8. Correspondance avec le web (parité fonctionnelle)

| Web (`src/components/views`) | Mobile |
|---|---|
| `StudentsView` | `app/(app)/students/index.tsx` + `[id].tsx` |
| `PaymentsView` | `app/(app)/payments/index.tsx` + `record.tsx` |
| `GradesView` | `app/(app)/grades/index.tsx` |
| `AttendanceView` | `app/(app)/attendance/[classId].tsx` |
| `DettesView` | `app/(app)/debts.tsx` |
| `DisciplineView` | `app/(app)/discipline.tsx` |
| `CommunicationsView` | `app/(app)/communications.tsx` |
| `SettingsView` | `app/(app)/settings/index.tsx` (+ sous-onglets) |
| … (liste exhaustive et état d'avancement : `README.md` §État des écrans) | |
