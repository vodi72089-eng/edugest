// ─────────────────────────────────────────────────────────────────────────────
// Bibliothèque d'icônes animées — Kelasi 360
//
// Source : Flaticon (https://www.flaticon.com/animated-icons), auteur « Freepik »,
// style « Basic Accent Outline » (trait noir fin + accent turquoise).
// Licence : gratuite pour usage personnel et commercial AVEC attribution
// obligatoire → chaque entrée porte un lien `source` vers sa page Flaticon et
// la page /bibliotheque affiche les crédits complets.
//
// Fichiers servis localement depuis public/icons/animated/ :
//   - {name}.gif : animation (128px, téléchargé depuis cdn-icons-gif.flaticon.com)
//   - {name}.png : image statique de secours (256px, cdn-icons-png.flaticon.com)
//
// Pour ajouter une icône : télécharger le GIF 128px et le PNG 256px de l'icône
// choisie (mêmes motifs d'URL), déposer les fichiers ici, puis ajouter une
// entrée ci-dessous avec son attribution.
// ─────────────────────────────────────────────────────────────────────────────

export const ANIMATED_ICON_CATEGORIES = [
  'Établissement & personnes',
  'Vie scolaire',
  'Organisation & suivi',
  'Finances',
  'Communication & système',
] as const

export type AnimatedIconCategory = (typeof ANIMATED_ICON_CATEGORIES)[number]

const FLATICON_BASE = 'https://www.flaticon.com/free-animated-icon/'

/** Entrées brutes : clé technique → [slug_flaticon, id, libellé, catégorie]. */
const ENTRIES = {
  // Établissement & personnes
  'ecoles': ['school-building_19026320', 'Écoles', 'Établissement & personnes'],
  'universite': ['university_6454236', 'Université / campus', 'Établissement & personnes'],
  'classes': ['classroom-lesson_19015288', 'Classes & cours', 'Établissement & personnes'],
  'eleves': ['student_19026293', 'Élèves', 'Établissement & personnes'],
  'enseignants': ['teacher_18173748', 'Enseignants', 'Établissement & personnes'],
  'personnel': ['teamwork_19026313', 'Personnel & équipes', 'Établissement & personnes'],
  'inscriptions': ['id-card_19026300', 'Inscriptions & profil', 'Établissement & personnes'],
  'parents': ['user_19035049', 'Gestion des parents', 'Établissement & personnes'],
  'profil': ['profile_19015314', 'Mon profil', 'Établissement & personnes'],
  'verification': ['verified_18999135', 'Vérification & confirmations', 'Établissement & personnes'],
  'qr-parents': ['qr-code_7994392', 'QR Parents', 'Établissement & personnes'],
  // Vie scolaire
  'devoirs': ['homework_19011423', 'Devoirs', 'Vie scolaire'],
  'cahier-de-texte': ['notes_17518063', 'Cahier de texte', 'Vie scolaire'],
  'matieres': ['maths_12419108', 'Matières', 'Vie scolaire'],
  'bibliotheque': ['books_17518057', 'Bibliothèque', 'Vie scolaire'],
  'lecture': ['book_17518085', 'Lecture', 'Vie scolaire'],
  'cartable': ['backpack_19026312', 'Cartable / rentrée', 'Vie scolaire'],
  'diplomes': ['graduation_18173834', 'Diplômés', 'Vie scolaire'],
  'diplome': ['graduation-cap_19015304', 'Diplômes & certificats', 'Vie scolaire'],
  'service-medical': ['heartbeat_19036878', 'Service médical', 'Vie scolaire'],
  'fiches-medicales': ['stethoscope_6449661', 'Fiches médicales', 'Vie scolaire'],
  'medaille': ['medal_15578865', 'Mérites & récompenses', 'Vie scolaire'],
  'trophee': ['trophy_13311710', 'Trophées & succès', 'Vie scolaire'],
  'interdiction': ['no-entry-sign_19028751', 'Liste noire & interdictions', 'Vie scolaire'],
  // Organisation & suivi
  'emploi-du-temps': ['schedule_19026321', 'Emploi du temps', 'Organisation & suivi'],
  'calendrier': ['calendar_16104383', 'Calendrier', 'Organisation & suivi'],
  'echeances': ['deadline_15578515', 'Échéances', 'Organisation & suivi'],
  'presences': ['checklist_15578518', 'Présences', 'Organisation & suivi'],
  'evaluations': ['evaluate_19026319', 'Évaluations & examens', 'Organisation & suivi'],
  'suivi-personnel': ['employee_15578407', 'Suivi du personnel', 'Organisation & suivi'],
  // Finances
  'paiements': ['payment_19008347', 'Paiements & frais', 'Finances'],
  'caisse': ['wallet_19008359', 'Caisse & portefeuille', 'Finances'],
  'recettes': ['money-bag_16122084', 'Recettes', 'Finances'],
  'finances': ['growth_18818459', 'Finances & croissance', 'Finances'],
  'salaires': ['salary_19026325', 'Salaires', 'Finances'],
  'depenses': ['cost_15578916', 'Dépenses & dettes', 'Finances'],
  'abonnement': ['crown_9251659', 'Abonnement & forfaits', 'Finances'],
  // Communication & système
  'messagerie': ['conversation_15578485', 'Messagerie & SMS', 'Communication & système'],
  'notifications': ['alarm-bell_16767262', 'Notifications & alertes', 'Communication & système'],
  'convocation': ['megaphone_16104320', 'Convocations & annonces', 'Communication & système'],
  'email': ['email_19036512', 'Emails', 'Communication & système'],
  'plateforme': ['globe_12419096', 'Contrôle plateforme', 'Communication & système'],
  'avis': ['star_19009724', 'Avis & évaluations école', 'Communication & système'],
  'support': ['customer-service_19017586', 'Support client', 'Communication & système'],
  'recherche': ['search_17569494', 'Recherche', 'Communication & système'],
  'parametres': ['setting_15578420', 'Paramètres', 'Communication & système'],
  'securite': ['shield_19021968', 'Sécurité', 'Communication & système'],
  'tableau-de-bord': ['dashboard_15578463', 'Tableau de bord', 'Communication & système'],
  'statistiques': ['pie-chart_15578441', 'Statistiques', 'Communication & système'],
  'documents': ['file_15578411', 'Documents & rapports', 'Communication & système'],
} as const satisfies Record<string, [string, string, AnimatedIconCategory]>

export type AnimatedIconName = keyof typeof ENTRIES

export interface AnimatedIconDef {
  /** Clé technique : `<AnimatedIcon name={…} />` */
  name: AnimatedIconName
  /** Libellé lisible (interface FR) */
  label: string
  /** Catégorie (page catalogue) */
  category: AnimatedIconCategory
  /** GIF animé servi localement */
  gif: string
  /** PNG statique de secours (mouvement réduit, impression) */
  png: string
  /** Page Flaticon (attribution obligatoire) */
  source: string
  /** Identifiant Flaticon (slug_id) */
  flaticonId: string
}

export const animatedIcons: readonly AnimatedIconDef[] = Object.entries(ENTRIES).map(
  ([name, [flaticonId, label, category]]) => ({
    name: name as AnimatedIconName,
    label,
    category,
    gif: `/icons/animated/${name}.webp`,
    png: `/icons/animated/${name}.png`,
    source: `${FLATICON_BASE}${flaticonId}`,
    flaticonId,
  })
)

/** Accès par clé : O(1), typé et sûr. */
export const animatedIconByName = Object.fromEntries(
  animatedIcons.map((def) => [def.name, def])
) as Record<AnimatedIconName, AnimatedIconDef>

/** Icônes groupées par catégorie (ordre du tableau ANIMATED_ICON_CATEGORIES). */
export const animatedIconsByCategory: Record<AnimatedIconCategory, AnimatedIconDef[]> =
  ANIMATED_ICON_CATEGORIES.reduce(
    (acc, category) => {
      acc[category] = animatedIcons.filter((def) => def.category === category)
      return acc
    },
    {} as Record<AnimatedIconCategory, AnimatedIconDef[]>
  )
