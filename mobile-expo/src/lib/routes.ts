/**
 * Registre des écrans — source unique pour la navigation, le menu « Plus » et le
 * fil d'Ariane. Chaque entrée correspond à une vue du SPA web
 * (`src/lib/view-paths.ts`) : c'est ce qui garantit la **parité des interfaces**.
 *
 * `status` documente l'avancement réel du portage (voir README §État des écrans) :
 *  - `done`     : écran fonctionnel branché sur l'API ;
 *  - `partial`  : écran existant, fonctionnalités secondaires manquantes ;
 *  - `pending`  : route existante, écran à porter (placeholder explicite, jamais
 *                 de faux contenu).
 */
import type { ViewType } from './permissions';

export type ScreenStatus = 'done' | 'partial' | 'pending';

export interface ScreenMeta {
  view: ViewType;
  /** Libellé métier affiché (2 mots maximum — DESIGN.md §4). */
  label: string;
  /** Groupe de navigation. */
  group: 'principal' | 'scolaire' | 'finance' | 'administration' | 'compte';
  /** Icône lucide (nom exporté par lucide-react-native). */
  icon: string;
  status: ScreenStatus;
  /** Écran montré dans la barre d'onglets basse. */
  tab?: boolean;
  /** Onglets visibles pour les rôles hors école (plateforme/corporate/support). */
  description?: string;
}

export const SCREENS: ScreenMeta[] = [
  { view: 'dashboard', label: 'Accueil', group: 'principal', icon: 'LayoutDashboard', status: 'done', tab: true, description: 'Tableau de bord du rôle' },
  { view: 'students', label: 'Élèves', group: 'scolaire', icon: 'Users', status: 'done', tab: true, description: 'Effectifs, fiches, inscriptions' },
  { view: 'payments', label: 'Paiements', group: 'finance', icon: 'CreditCard', status: 'done', tab: true, description: 'Encaissements et reçus' },
  { view: 'grades', label: 'Notes', group: 'scolaire', icon: 'BookOpen', status: 'done', tab: true, description: 'Saisie et consultation' },
  { view: 'attendance', label: 'Présences', group: 'scolaire', icon: 'CalendarCheck', status: 'done', description: 'Appel par classe et par jour' },
  { view: 'classes', label: 'Classes', group: 'scolaire', icon: 'School', status: 'done', description: 'Sections, titulaires, effectifs' },
  { view: 'personnel', label: 'Personnel', group: 'administration', icon: 'UsersRound', status: 'partial', description: 'Comptes et rôles' },
  { view: 'bulletin', label: 'Bulletins', group: 'scolaire', icon: 'FileText', status: 'partial', description: 'Génération et envoi' },
  { view: 'homework', label: 'Devoirs', group: 'scolaire', icon: 'PenTool', status: 'pending', description: 'Devoirs par classe' },
  { view: 'discipline', label: 'Discipline', group: 'scolaire', icon: 'Shield', status: 'done', description: 'Listes noire/grise/blanche' },
  { view: 'conduct', label: 'Conduite', group: 'scolaire', icon: 'ClipboardList', status: 'pending', description: 'Demandes de sanction' },
  { view: 'convocation', label: 'Convocations', group: 'scolaire', icon: 'Mail', status: 'done', description: 'Convocations des parents' },
  { view: 'class-passing', label: 'Passage', group: 'scolaire', icon: 'ListChecks', status: 'pending', description: 'Décisions de fin d’année' },
  { view: 'events', label: 'Événements', group: 'scolaire', icon: 'CalendarDays', status: 'pending', description: 'Calendrier scolaire' },
  { view: 'parents', label: 'Parents', group: 'scolaire', icon: 'UsersRound', status: 'partial', description: 'Comptes parents et enfants' },
  { view: 'parent-qr', label: 'QR parents', group: 'scolaire', icon: 'QrCode', status: 'partial', description: 'Inscription par QR code' },
  { view: 'finance', label: 'Situation', group: 'finance', icon: 'Wallet', status: 'partial', description: 'Recettes, dépenses, solde' },
  { view: 'debts', label: 'Dettes', group: 'finance', icon: 'AlertTriangle', status: 'done', description: 'Restes à payer par élève' },
  { view: 'payment-verification', label: 'Vérification', group: 'finance', icon: 'ShieldCheck', status: 'done', description: 'Valider les paiements en ligne' },
  { view: 'payment-config', label: 'Config. paiements', group: 'finance', icon: 'Settings', status: 'pending', description: 'Passerelles, frais, devises' },
  { view: 'online-payment', label: 'Payer en ligne', group: 'finance', icon: 'CreditCard', status: 'partial', description: 'Orange Money, M-Pesa…' },
  { view: 'reports', label: 'Rapports', group: 'administration', icon: 'BarChart3', status: 'pending', description: 'Rapports et exports' },
  { view: 'communications', label: 'Communications', group: 'administration', icon: 'Megaphone', status: 'done', description: 'Annonces aux parents' },
  { view: 'medical', label: 'Infirmerie', group: 'scolaire', icon: 'Stethoscope', status: 'partial', description: 'Visites et dispensations' },
  { view: 'medical-records', label: 'Fiches médicales', group: 'scolaire', icon: 'HeartPulse', status: 'pending', description: 'Dossiers de santé' },
  { view: 'schools', label: 'Écoles', group: 'administration', icon: 'Building2', status: 'done', description: 'Parc des écoles' },
  { view: 'school-reviews', label: 'Avis', group: 'administration', icon: 'Star', status: 'pending', description: 'Modération des avis' },
  { view: 'corporates', label: 'Groupes', group: 'administration', icon: 'Briefcase', status: 'pending', description: 'Entreprises clientes' },
  { view: 'corporate', label: 'Mon groupe', group: 'administration', icon: 'Briefcase', status: 'pending', description: 'Vue multi-écoles' },
  { view: 'platform-control', label: 'Contrôle', group: 'administration', icon: 'SlidersHorizontal', status: 'pending', description: 'Réglages plateforme' },
  { view: 'platform-emails', label: 'Emails', group: 'administration', icon: 'Mail', status: 'pending', description: 'Emails officiels' },
  { view: 'activity-logs', label: 'Journal', group: 'administration', icon: 'ScrollText', status: 'pending', description: 'Journal d’activité' },
  { view: 'pricing', label: 'Tarifs', group: 'administration', icon: 'DollarSign', status: 'pending', description: 'Grille des forfaits' },
  { view: 'whatsapp-config', label: 'WhatsApp', group: 'administration', icon: 'MessageCircle', status: 'pending', description: 'Connexion de l’agent' },
  { view: 'personalization', label: 'Apparence', group: 'administration', icon: 'Palette', status: 'pending', description: 'Couleurs et logo' },
  { view: 'my-subscription', label: 'Mon abonnement', group: 'compte', icon: 'Crown', status: 'partial', description: 'Forfait de l’école' },
  { view: 'support', label: 'Support', group: 'compte', icon: 'LifeBuoy', status: 'partial', description: 'Tickets et aide' },
  { view: 'settings', label: 'Réglages', group: 'compte', icon: 'Settings', status: 'partial', description: 'École, frais, sessions' },
  { view: 'profile', label: 'Profil', group: 'compte', icon: 'UserCircle', status: 'done', description: 'Compte et sécurité' },
  { view: 'docs', label: 'Documentation', group: 'compte', icon: 'BookOpen', status: 'pending', description: 'Guide utilisateur' },
];

export const SCREEN_BY_VIEW: Record<string, ScreenMeta> = SCREENS.reduce<Record<string, ScreenMeta>>(
  (acc, s) => {
    if (!acc[s.view]) acc[s.view] = s;
    return acc;
  },
  {},
);

/** Onglets bas par rôle — 5 maximum (au-delà, on passe par « Plus »). */
export function tabsForRole(role: string | null | undefined): ViewType[] {
  if (!role) return [];
  if (role === 'PARENT') return ['dashboard', 'grades', 'bulletin', 'payment-verification', 'profile'];
  if (role === 'TEACHER' || role === 'HEAD_TEACHER') return ['dashboard', 'classes', 'grades', 'homework', 'profile'];
  if (role === 'CASHIER') return ['dashboard', 'payments', 'debts', 'finance', 'profile'];
  if (role.startsWith('DISCIPLINE')) return ['dashboard', 'discipline', 'attendance', 'communications', 'profile'];
  if (role === 'MEDICAL') return ['dashboard', 'medical', 'medical-records', 'students', 'profile'];
  if (role === 'SECRETARY') return ['dashboard', 'students', 'payments', 'convocation', 'profile'];
  if (role === 'CORPORATE_ADMIN' || role === 'SUPPORT_AGENT') return ['dashboard', 'support', 'profile'];
  // SCHOOL_ADMIN, DIRECTION_*, SUPER_ADMIN_GLOBAL
  return ['dashboard', 'students', 'payments', 'grades', 'profile'];
}
