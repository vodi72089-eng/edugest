import { Redirect } from 'expo-router';
import { LoadingScreen } from '@/components/ui/states';
import { useSession } from '@/store/session';

/**
 * Aiguillage d'entrée : session en cours de restauration → écran de chargement
 * (jamais un flash de l'écran de connexion, qui donne l'impression d'une
 * déconnexion à chaque ouverture).
 */
export default function Index() {
  const status = useSession((s) => s.status);

  if (status === 'loading') return <LoadingScreen label="Ouverture de la session…" />;
  if (status === 'signedIn') return <Redirect href="/(app)/(tabs)" />;
  return <Redirect href="/(auth)/login" />;
}
