import { create } from 'zustand'
import { viewToPath, parsePath, PUBLIC_VIEWS, PRE_AUTH_ONLY_VIEWS } from './view-paths'
// Effet de bord : plafonne les appels /api/ à 6 en parallèle (anti « hung »
// workerd — voir src/lib/api-limiter.ts). Chargé tôt pour couvrir authFetch.
import './api-limiter'

// ─── Persistence Keys ────────────────────────────────────────────────────────

const STORAGE_KEY = 'edugest_session';

function getStoredSession() {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch { return null; }
}

function saveSession(data: { view?: string; sidebar?: boolean; role?: string | null; userData?: UserData | null }) {
  if (typeof window === 'undefined') return;
  try {
    const existing = getStoredSession() || {};
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...existing, ...data }));
  } catch {}
}

function clearSession() {
  if (typeof window === 'undefined') return;
  try { localStorage.removeItem(STORAGE_KEY); } catch {}
}

// ─── Session : COOKIE httpOnly uniquement ───────────────────────────────────
// SÉCURITÉ : le token de session ne vit PLUS dans le localStorage ni dans une
// variable JS globale — il est invisible au JavaScript (cookie httpOnly posé
// par /api/auth, /api/auth/google/callback). authFetch n'envoie donc plus
// d'en-tête Authorization : le navigateur attache automatiquement le cookie
// aux requêtes same-origin. Les API acceptent encore Bearer pour les clients
// non-navigateurs (app mobile).

/**
 * Helper to make authenticated API requests
 */
export async function authFetch(url: string, options: RequestInit = {}): Promise<Response> {
  const headers: Record<string, string> = {
    ...(options.headers as Record<string, string> || {}),
  };

  if (options.body && typeof options.body === 'string') {
    headers['Content-Type'] = 'application/json';
  }

  // credentials: 'same-origin' (défaut fetch) → le cookie httpOnly part avec
  // chaque requête ; rien d'autre à faire côté client.
  const res = await fetch(url, {
    ...options,
    headers,
  });

  if (res.status === 401) {
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('auth:unauthorized'));
    }
  }

  if (res.status === 403) {
    try {
      const cloned = res.clone();
      const body = await cloned.json();
      if (body.subscriptionRequired) {
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('subscription:required', { detail: body }));
        }
      }
    } catch { /* not JSON */ }
  }

  return res;
}

// ─── Desktop app (Electron) : pas de landing page ──────────────────────────
// L'application de bureau démarre directement sur l'écran de connexion ;
// le SITE WEB, lui, affiche la landing publique à la racine (et après
// déconnexion). Toute navigation vers 'home' (landing) est donc rabattue
// sur 'login' UNIQUEMENT dans l'exe — voir resolveView() ci-dessous.
//
// isDesktopApp : détection au runtime via le user-agent Electron (les
// variables NEXT_PUBLIC_* sont figées au build et ne peuvent pas servir ici).
export function isDesktopApp(): boolean {
  if (typeof navigator === 'undefined') return false;
  // DOUBLE critère : user-agent Electron + hôte local. L'exe Kelasi 360 sert
  // l'app sur http://127.0.0.1 — vérifier l'hôte exclut les navigateurs
  // tiers bátis sur Electron (leur UA contient aussi « Electron/… ») :
  // l'import de base et la synchro restent réservés au VRAI exe.
  return (
    /electron/i.test(navigator.userAgent || '') &&
    /^(127\.0\.0\.1|localhost|\[::1\])$/i.test(window.location.hostname)
  );
}

function resolveView(view: ViewType): ViewType {
  // 'home' (landing) → connexion : UNIQUEMENT dans l'exe (l'app de bureau
  // démarre sur l'écran de connexion). Le site web garde la landing.
  if (view === 'home' && isDesktopApp()) return 'login';
  return view;
}

// ─── Browser URL sync ────────────────────────────────────────────────────
// The whole app is a single-page application driven by `currentView`.
// These helpers keep the browser address bar synchronised with real paths
// (/login, /dashboard, /students…) so every screen has a readable URL,
// deep links work and back/forward behave like normal navigation.
// The mapping itself lives in src/lib/view-paths.ts (shared with next.config).

export function syncUrl(view: ViewType, mode: 'push' | 'replace', preserveQuery = false) {
  if (typeof window === 'undefined') return;
  // preserveQuery : à la RESTAURATION (reload, deep link, Retour/Avant), la
  // recherche ?q= fait partie de l'adresse — on la garde pour que la vue
  // s'ouvre avec le même filtre. À la NAVIGATION (clic menu), on la laisse
  // tomber : la recherche appartient à la vue qu'on quitte.
  const query = preserveQuery ? window.location.search : '';
  const subTab = view === 'payment-config' ? useEduGestStore.getState().paymentConfigTab : null;
  const target = viewToPath(view, subTab) + query;
  const current = window.location.pathname + window.location.search;
  if (current === target) return;
  try {
    if (mode === 'push') {
      window.history.pushState({ edugestView: view }, '', target);
    } else {
      window.history.replaceState({ edugestView: view }, '', target);
    }
    // Prévenir l'UI (fil d'Ariane de la barre supérieure) que l'adresse a changé :
    // replaceState/pushState ne déclenchent PAS popstate, on émet un événement dédié.
    window.dispatchEvent(new CustomEvent('edugest:url'));
  } catch { /* ignore */ }
}

function applyView(view: ViewType) {
  const resolved = resolveView(view);
  useEduGestStore.setState({ currentView: resolved });
  saveSession({ view: resolved });
}

export type ViewType =
  | 'home'
  | 'login'
  | 'create-school'
  | 'school-detail'
  | 'dashboard'
  | 'students'
  | 'classes'
  | 'grades'
  | 'payments'
  | 'finance'
  | 'discipline'
  | 'communications'
  | 'homework'
  | 'profile'
  | 'pricing'
  | 'class-passing'
  | 'convocation'
  | 'schools'
  | 'bulletin'
  | 'admin-analytics'
  | 'whatsapp-config'
  | 'platform-control'
  | 'personnel'
  | 'teacher-signup'
  | 'settings'
  | 'school-reviews'
  | 'payment-verification'
  | 'payment-config'
  | 'medical-records'
  | 'online-payment'
  | 'debts'
  | 'my-subscription'
  | 'medical'
  | 'parent-qr'
  | 'parents'
  | 'personalization'
  | 'attendance'
  | 'events'
  | 'reports'
  | 'corporate'
  | 'corporates'
  | 'support'
  | 'docs'
  | 'platform-emails'
  | 'activity-logs'
  | 'conduct'

export type UserRole =
  | 'SUPER_ADMIN_GLOBAL'
  | 'SCHOOL_ADMIN'
  | 'SECRETARY'
  | 'CASHIER'
  | 'DIRECTION_MATERNELLE'
  | 'DIRECTION_PRIMAIRE'
  | 'DIRECTION_SECONDAIRE'
  | 'DISCIPLINE_MATERNELLE'
  | 'DISCIPLINE_PRIMAIRE'
  | 'DISCIPLINE_SECONDAIRE'
  | 'TEACHER'
  | 'HEAD_TEACHER'
  | 'EPS'
  | 'PARENT'
  | 'MEDICAL'
  | 'CORPORATE_ADMIN'
  | 'SUPPORT_AGENT'

export interface UserData {
  id: string
  name: string
  role: UserRole
  // null = admin plateforme (SUPER_ADMIN_GLOBAL) : rattaché à aucune école
  schoolId: string | null
  schoolName: string
  schoolLogo?: string | null
  schoolDesign?: { primary: string; accent: string; gold: string } | null
  initials: string
  profileImageUrl?: string | null
  subjectName?: string | null
  classNames?: string | null
  isTitulaire?: boolean
  subscriptionTier?: string
  // Téléphone de l'utilisateur (rapports programmés : destinataire par défaut)
  phone?: string | null
}

interface EduGestStore {
  currentView: ViewType
  setCurrentView: (view: ViewType) => void

  userRole: UserRole | null
  setUserRole: (role: UserRole | null) => void

  userData: UserData | null
  setUserData: (data: UserData | null) => void

  selectedSchoolId: string | null
  setSelectedSchoolId: (id: string | null) => void

  // École ACTIVE pour l'admin plateforme (SUPER_ADMIN_GLOBAL) : le super
  // admin n'appartient à aucune école — quand il parcourt une vue scolaire
  // (élèves, paiements, discipline…), il choisit explicitement l'école de
  // contexte. Toujours null pour les autres rôles (ils utilisent userData.schoolId).
  activeSchoolId: string | null
  // Nom de l'école active (parallèle à activeSchoolId) : affiché dans le fil
  // d'Ariane de la barre supérieure — l'utilisateur voit toujours OÙ il se
  // trouve (« Kelasi 360 / Élèves / La Réussite ») sans deviner par l'ID.
  activeSchoolName: string | null
  setActiveSchoolId: (id: string | null, name?: string | null) => void

  selectedStudentId: string | null
  setSelectedStudentId: (id: string | null) => void

  highlightedId: string | null
  setHighlightedId: (id: string | null) => void

  pendingPaymentStudent: { id: string; firstName: string; lastName: string; matricule: string; classId?: string; tranche?: string; amount?: number } | null
  setPendingPaymentStudent: (student: { id: string; firstName: string; lastName: string; matricule: string; classId?: string; tranche?: string; amount?: number } | null) => void

  // Enfant ciblé depuis le dashboard parent (puce Notes/Bulletin/Paiements/Discipline)
  // → consommé UNE fois par la vue de destination pour présélectionner l'enfant.
  pendingStudentFocus: { id: string; firstName: string; lastName: string; matricule: string; classId?: string; photoUrl?: string } | null
  setPendingStudentFocus: (student: { id: string; firstName: string; lastName: string; matricule: string; classId?: string; photoUrl?: string } | null) => void

  sidebarOpen: boolean
  setSidebarOpen: (open: boolean) => void

  disciplineTab: 'BLACKLIST' | 'GREYLIST' | 'WHITELIST'
  setDisciplineTab: (tab: 'BLACKLIST' | 'GREYLIST' | 'WHITELIST') => void

  // Onglet actif de Config. Paiements — synchronisé avec l'URL
  // (/payment-config/transactions, /payment-config/currency…) pour que chaque
  // onglet ait une adresse fixe et partageable.
  paymentConfigTab: 'gateways' | 'fees' | 'currency' | 'transactions'
  setPaymentConfigTab: (tab: 'gateways' | 'fees' | 'currency' | 'transactions') => void

  searchQuery: string
  setSearchQuery: (q: string) => void

  login: (role: UserRole, data: UserData) => void
  logout: () => void
}

// ─── Initial State from localStorage ─────────────────────────────────────────

function getInitialState() {
  // SSR : "home" garantit un état déterministe côté serveur. Côté navigateur,
  // lire immédiatement le chemin demandé évite qu'une restauration asynchrone
  // fasse apparaître la landing pendant quelques millisecondes sur /login,
  // /events ou une autre route. Home() garde l'écran neutre jusqu'à la fin de
  // restoreSession(), donc cette différence server/client ne fuit pas à l'écran.
  const pathname = typeof window === 'undefined' ? null : window.location.pathname;
  const urlView = pathname ? parsePath(pathname).view : null;
  const initialView = resolveView((urlView || 'home') as ViewType);
  return {
    currentView: initialView,
    userRole: null as UserRole | null,
    userData: null as UserData | null,
    sidebarOpen: false,
  };
}

/**
 * École de contexte pour les requêtes scolaires :
 * - SUPER_ADMIN_GLOBAL → activeSchoolId (choisie explicitement, sinon null)
 * - tous les autres rôles → leur propre école (userData.schoolId)
 * À utiliser dans les vues à portée école — renvoie null tant que le super
 * admin n'a pas choisi d'école (les vues affichent alors un état vide,
 * JAMAIS les données de la 1re école par effet de bord).
 */
export function getActiveSchoolId(): string | null {
  const s = useEduGestStore.getState();
  if (!s.userData) return null;
  if (s.userData.role === 'SUPER_ADMIN_GLOBAL') return s.activeSchoolId;
  return s.userData.schoolId ?? null;
}

export function restoreSession() {
  if (typeof window === 'undefined') return;
  const session = getStoredSession();
  const store = useEduGestStore.getState();

  // The URL is the first-class source of truth: a deep link like /students
  // restores the Students view directly. Without a deep link, authenticated
  // users land on the dashboard; anonymous users see the public landing.
  const { view: urlView, subTab } = parsePath(window.location.pathname);
  const authed = !!(session && (session.role || session.userData));

  if (authed) {
    let view: ViewType = 'dashboard';
    if (
      urlView &&
      urlView !== 'home' &&
      urlView !== 'login' &&
      !(PRE_AUTH_ONLY_VIEWS as readonly string[]).includes(urlView)
    ) {
      view = urlView as ViewType;
    } else if (session.view && session.view !== 'home') {
      view = session.view as ViewType;
    }
    // Sous-onglet de Config. Paiements depuis l'URL (deep link / refresh)
    if (view === 'payment-config' && subTab) {
      store.setPaymentConfigTab(subTab as 'gateways' | 'fees' | 'currency' | 'transactions');
    }
    if (session.role) store.setUserRole(session.role as UserRole);
    if (session.userData) store.setUserData(session.userData as UserData);
    if (session.sidebar) store.setSidebarOpen(true);
    applyView(view);
    syncUrl(view, 'replace', true);
  } else {
    // Non authentifié : l'écran public demandé (docs, tarifs, école…) reste
    // accessible ; SANS deep link on atterrit sur la landing publique
    // (rabattue sur 'login' uniquement dans l'exe — voir resolveView) ;
    // un deep link auth-only ou inconnu retombe sur le formulaire de connexion.
    const view: ViewType =
      urlView && (PUBLIC_VIEWS as readonly string[]).includes(urlView)
        ? (urlView as ViewType)
        : urlView
          ? 'login'
          : resolveView('home');
    const resolved = resolveView(view);
    applyView(resolved);
    syncUrl(resolved, 'replace');
    // ── Amorçage via le cookie httpOnly ────────────────────────────────────
    // Pas de session locale, mais le cookie peut exister (connexion Google,
    // changement de machine, F5 après revocation localStorage) : on demande
    // au serveur qui nous somme. Non bloquant, une seule fois par page.
    void bootstrapSessionFromCookie();
  }
}

// Garde anti-doublon : /api/auth/me n'est interrogé qu'une fois par chargement.
let cookieBootstrapDone = false;
async function bootstrapSessionFromCookie() {
  if (cookieBootstrapDone || typeof window === 'undefined') return;
  cookieBootstrapDone = true;
  try {
    const res = await fetch('/api/auth/me'); // cookie httpOnly envoyé auto.
    if (!res.ok) return; // anonyme ou session expirée → on reste sur la vue publique
    const j = await res.json();
    const user = j?.data?.user;
    if (!user?.id) return;
    const store = useEduGestStore.getState();
    if (store.userRole) return; // une session locale a pris le dessus entre-temps
    const role = user.role as UserRole;
    const school = j.data.school;
    store.setUserRole(role);
    store.setUserData({
      id: user.id,
      name: user.name || '',
      role,
      schoolId: user.schoolId ?? null,
      schoolName: school?.name || '',
      schoolLogo: school?.logo || null,
      initials: (user.name || '?').split(' ').map((w: string) => w[0]).join('').substring(0, 2).toUpperCase(),
      subscriptionTier: school?.subscriptionTier || 'FREEMIUM',
    } as UserData);
    // Connexion révélée par le cookie → tableau de bord (comme après login).
    applyView('dashboard');
    syncUrl('dashboard', 'replace');
  } catch { /* réseau indisponible → vue publique */ }
}

// ─── Session-restore watchdog ────────────────────────────────────────────────
// If the initial React hydration fails (slow network, stale/truncated JS chunk
// under heavy load), `restoreSession()` may never run and an authenticated
// user silently lands on the public landing even though localStorage still
// holds a valid session. The watchdog re-runs the (idempotent) restore a few
// times during the first seconds until the session is actually applied.
export function startSessionRestoreWatchdog() {
  if (typeof window === 'undefined') return () => {};
  let tries = 0;
  const iv = setInterval(() => {
    tries++;
    if (useEduGestStore.getState().userRole) {
      clearInterval(iv);
      return;
    }
    // Only act when a stored session exists — anonymous visitors are untouched.
    if (getStoredSession()) restoreSession();
    if (tries >= 10) clearInterval(iv);
  }, 1000);
  return () => clearInterval(iv);
}

// Back / forward buttons: translate the URL they land on back into a view.
if (typeof window !== 'undefined') {
  window.addEventListener('popstate', () => {
    const store = useEduGestStore.getState();
    const { view: urlView, subTab } = parsePath(window.location.pathname);
    let target: ViewType = resolveView((urlView || 'home') as ViewType);
    if (!store.userRole && !(PUBLIC_VIEWS as readonly string[]).includes(target)) {
      // Anonymous users can never land on an auth-only view.
      target = 'login';
    } else if (store.userRole && target === 'login') {
      // Authenticated users never fall back to the pre-auth login screen.
      target = store.currentView;
    }
    // Retour/avant vers /payment-config/<onglet> : onglet exact restauré
    if (target === 'payment-config' && subTab) {
      store.setPaymentConfigTab(subTab as 'gateways' | 'fees' | 'currency' | 'transactions');
    }
    applyView(target);
    syncUrl(target, 'replace', true);
  });
}

const initial = getInitialState();

export const useEduGestStore = create<EduGestStore>((set, get) => ({
  currentView: initial.currentView,
  setCurrentView: (view) => {
    const resolved = resolveView(view);
    applyView(resolved);
    syncUrl(resolved, 'push');
  },

  userRole: initial.userRole,
  setUserRole: (role) => {
    set({ userRole: role });
    saveSession({ role });
  },

  userData: initial.userData,
  setUserData: (data) => {
    set({ userData: data });
    saveSession({ userData: data });
  },

  selectedSchoolId: null,
  setSelectedSchoolId: (id) => set({ selectedSchoolId: id }),

  activeSchoolId: null,
  activeSchoolName: null,
  setActiveSchoolId: (id, name) => {
    // name fourni → id+name ensemble (sélection dans la sidebar) ;
    // id null → tout réinitialiser (retour à la vue plateforme) ;
    // id seul → conserver le nom déjà connu (appels historiques 1-argument).
    set({
      activeSchoolId: id,
      activeSchoolName: name !== undefined ? name : (id ? get().activeSchoolName : null),
    })
  },

  selectedStudentId: null,
  setSelectedStudentId: (id) => set({ selectedStudentId: id }),

  highlightedId: null,
  setHighlightedId: (id) => set({ highlightedId: id }),

  pendingPaymentStudent: null,
  setPendingPaymentStudent: (student) => set({ pendingPaymentStudent: student }),

  pendingStudentFocus: null,
  setPendingStudentFocus: (student) => set({ pendingStudentFocus: student }),

  sidebarOpen: initial.sidebarOpen,
  setSidebarOpen: (open) => {
    set({ sidebarOpen: open });
    saveSession({ sidebar: open });
  },

  disciplineTab: 'GREYLIST',
  setDisciplineTab: (tab) => set({ disciplineTab: tab }),

  paymentConfigTab: 'gateways',
  setPaymentConfigTab: (tab) => set({ paymentConfigTab: tab }),

  searchQuery: '',
  setSearchQuery: (q) => set({ searchQuery: q }),

  login: (role, data) => {
    // SÉCURITÉ : aucun token stocké côté JS — la session vit dans le cookie
    // httpOnly posé par l'API de connexion.
    // Vue d'entrée selon le rôle : le compte corporate arrive dans SON espace
    // (multi-écoles), le support dans sa file de tickets — pas de dashboard école
    // qui n'a aucun sens pour ces comptes hors établissement (schoolId null).
    const DEFAULT_VIEW_BY_ROLE: Partial<Record<UserRole, ViewType>> = {
      CORPORATE_ADMIN: 'corporate',
      SUPPORT_AGENT: 'support',
    };
    const startView = DEFAULT_VIEW_BY_ROLE[role] || 'dashboard';
    const sessionData = { view: startView, role, userData: data, sidebar: false } as never;
    set({
      userRole: role,
      userData: data,
      currentView: startView,
      sidebarOpen: false,
    });
    saveSession(sessionData);
    syncUrl(startView, 'replace');
  },

  logout: () => {
    // Best-effort: notify the server to revoke the session (le cookie httpOnly
    // identifie la session côté serveur — l'en-tête Authorization est inutile).
    // We don't await — the local state is cleared immediately so the UI is
    // responsive even if the network is slow.
    try {
      fetch('/api/auth/logout', { method: 'POST' }).catch(() => { /* best effort */ });
    } catch {
      /* ignore */
    }
    clearSession();
    const homeView = resolveView('home');
    set({
      userRole: null,
      userData: null,
      currentView: homeView,
      sidebarOpen: false,
      selectedSchoolId: null,
      activeSchoolId: null,
      activeSchoolName: null,
      selectedStudentId: null,
      pendingStudentFocus: null,
      pendingPaymentStudent: null,
    });
    syncUrl(homeView, 'replace');
  },
}))
