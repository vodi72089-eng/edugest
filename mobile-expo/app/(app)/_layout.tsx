import { Redirect, Stack } from 'expo-router';
import { LoadingScreen } from '@/components/ui/states';
import { useSession } from '@/store/session';

/**
 * Zone protégée. La garde est **côté client** (confort) — la vraie barrière reste
 * le serveur (chaque route vérifie le jeton et les permissions). Un utilisateur
 * dont le jeton est révoqué est déconnecté par le client HTTP (401 → store).
 */
export default function AppLayout() {
  const status = useSession((s) => s.status);

  if (status === 'loading') return <LoadingScreen />;
  if (status === 'signedOut') return <Redirect href="/(auth)/login" />;

  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="(tabs)" />
      <Stack.Screen name="v/[view]" />
      <Stack.Screen name="more" options={{ presentation: 'modal' }} />
      <Stack.Screen name="notifications" />
    </Stack>
  );
}
