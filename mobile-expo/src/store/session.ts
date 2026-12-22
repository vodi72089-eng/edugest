/**
 * Session — source de vérité côté mobile.
 *
 * Différences assumées avec le web (`src/lib/store.ts`) :
 *  - le jeton est un **Bearer** conservé dans `expo-secure-store` (chiffré par
 *    l'OS) et non un cookie httpOnly (impossible à poser depuis React Native) ;
 *  - les données non sensibles (profil, école, école active) sont dans
 *    AsyncStorage pour un démarrage instantané hors-ligne ;
 *  - la restauration revalide la session auprès de `/api/auth/me` : si le jeton
 *    a été révoqué (le web affiche « sessions » et permet la révocation), on
 *    sort proprement au lieu de laisser l'utilisateur sur des écrans vides.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { create } from 'zustand';
import { ApiError, apiFetch, onUnauthorized, setAuthToken, unwrap } from '@/api/client';
import type { AuthUser, School, UserRole } from '@/api/types';

const TOKEN_KEY = 'edugest.mobile.token';
const PROFILE_KEY = 'edugest.mobile.profile';

interface PersistedProfile {
  user: AuthUser | null;
  school: School | null;
  activeSchoolId: string | null;
}

type SessionStatus = 'loading' | 'signedOut' | 'signedIn';

interface SessionState {
  status: SessionStatus;
  user: AuthUser | null;
  school: School | null;
  role: UserRole | null;
  activeSchoolId: string | null;
  /** L'école n'a pas le forfait requis pour l'app mobile (offre Professionnel). */
  mobileAccessDenied: boolean;
  /** Dernière erreur de connexion, à afficher dans le formulaire. */
  lastError: string | null;

  signIn: (identifier: string, password: string) => Promise<void>;
  signOut: (options?: { silent?: boolean }) => Promise<void>;
  restore: () => Promise<void>;
  setActiveSchool: (schoolId: string | null) => void;
  refreshProfile: () => Promise<void>;
  subscriptionTier: () => string;
}

async function persistProfile(profile: PersistedProfile) {
  try {
    await AsyncStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
  } catch {
    /* stockage indisponible : la session reste valide en mémoire */
  }
}

async function readProfile(): Promise<PersistedProfile> {
  try {
    const raw = await AsyncStorage.getItem(PROFILE_KEY);
    if (!raw) return { user: null, school: null, activeSchoolId: null };
    return JSON.parse(raw) as PersistedProfile;
  } catch {
    return { user: null, school: null, activeSchoolId: null };
  }
}

export const useSession = create<SessionState>((set, get) => ({
  status: 'loading',
  user: null,
  school: null,
  role: null,
  activeSchoolId: null,
  mobileAccessDenied: false,
  lastError: null,

  async signIn(identifier, password) {
    set({ lastError: null });
    const isEmail = identifier.includes('@');
    try {
      const payload = await apiFetch('/api/auth', {
        method: 'POST',
        anonymous: true,
        body: {
          ...(isEmail ? { email: identifier.trim().toLowerCase() } : { phone: identifier.trim() }),
          password,
          // `client: 'mobile'` → le serveur renvoie un jeton (et applique la
          // règle d'offre : Professionnel et supérieur, abonnement actif).
          client: 'mobile',
        },
      });
      const data = unwrap<{ user?: AuthUser; school?: School | null; token?: string } & AuthUser>(
        payload,
      );
      const user: AuthUser = (data.user ?? (data as unknown as AuthUser))!;
      const school = data.school ?? null;
      const token = data.token ?? null;

      if (!token) {
        // Cas réel : compte éligible côté rôle mais jeton absent (école sans
        // offre mobile active) — on l'annonce plutôt que de créer une session
        // fantôme (c'était le bug du web avec le login WhatsApp).
        throw new ApiError(
          "L'application mobile est réservée aux écoles avec un abonnement Professionnel actif. Contactez votre direction.",
          403,
          { mobileAccessDenied: true },
        );
      }

      setAuthToken(token);
      await SecureStore.setItemAsync(TOKEN_KEY, token).catch(() => {});
      await persistProfile({ user, school, activeSchoolId: school?.id ?? user.schoolId ?? null });

      set({
        status: 'signedIn',
        user,
        school,
        role: user.role,
        activeSchoolId: school?.id ?? user.schoolId ?? null,
        mobileAccessDenied: false,
      });
    } catch (error) {
      const apiError = error as ApiError;
      const message =
        apiError instanceof ApiError
          ? apiError.message
          : 'Connexion impossible. Vérifiez vos identifiants.';
      set({
        lastError: message,
        mobileAccessDenied: Boolean(apiError?.mobileAccessDenied) || /professionnel/i.test(message),
      });
      throw error;
    }
  },

  async signOut(options) {
    setAuthToken(null);
    await SecureStore.deleteItemAsync(TOKEN_KEY).catch(() => {});
    await AsyncStorage.removeItem(PROFILE_KEY).catch(() => {});
    if (!options?.silent) {
      // Révocation serveur (best effort) : ne bloque jamais la déconnexion locale.
      await apiFetch('/api/auth/logout', { method: 'POST' }).catch(() => {});
    }
    set({
      status: 'signedOut',
      user: null,
      school: null,
      role: null,
      activeSchoolId: null,
      mobileAccessDenied: false,
      lastError: null,
    });
  },

  async restore() {
    const [token, profile] = await Promise.all([
      SecureStore.getItemAsync(TOKEN_KEY).catch(() => null),
      readProfile(),
    ]);

    if (!token) {
      set({ status: 'signedOut' });
      return;
    }

    setAuthToken(token);
    set({
      status: 'signedIn',
      user: profile.user,
      school: profile.school,
      role: profile.user?.role ?? null,
      activeSchoolId: profile.activeSchoolId,
    });

    // Revalidation : le jeton peut avoir été révoqué (écran « sessions » du web).
    try {
      const payload = await apiFetch('/api/auth/me');
      const data = unwrap<{ user?: AuthUser; school?: School | null }>(payload);
      if (data?.user) {
        const user = data.user;
        const school = data.school ?? null;
        set((state) => ({
          user,
          school,
          role: user.role,
          activeSchoolId: state.activeSchoolId ?? school?.id ?? user.schoolId ?? null,
        }));
        await persistProfile({
          user,
          school,
          activeSchoolId: get().activeSchoolId,
        });
      }
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        await get().signOut({ silent: true });
      }
      // Erreur réseau : on garde la session locale (mode dégradé hors-ligne).
    }
  },

  setActiveSchool(schoolId) {
    set({ activeSchoolId: schoolId });
    void persistProfile({
      user: get().user,
      school: get().school,
      activeSchoolId: schoolId,
    });
  },

  async refreshProfile() {
    try {
      const payload = await apiFetch('/api/profile');
      const data = unwrap<AuthUser>(payload);
      if (data?.id) {
        set({ user: data, role: data.role });
        await persistProfile({ user: data, school: get().school, activeSchoolId: get().activeSchoolId });
      }
    } catch {
      /* non bloquant */
    }
  },

  subscriptionTier() {
    return get().school?.subscriptionTier ?? 'FREEMIUM';
  },
}));

// Toute réponse 401 (jeton révoqué, sessions purgées) déclenche une sortie propre.
onUnauthorized(() => {
  const state = useSession.getState();
  if (state.status === 'signedIn') void state.signOut({ silent: true });
});

/** École de contexte pour les requêtes (SAG : école choisie ; sinon la sienne). */
export function getActiveSchoolId(): string | null {
  const { user, activeSchoolId } = useSession.getState();
  if (!user) return null;
  if (user.role === 'SUPER_ADMIN_GLOBAL' || user.role === 'CORPORATE_ADMIN') return activeSchoolId;
  return user.schoolId ?? null;
}
