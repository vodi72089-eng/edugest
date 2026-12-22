import { useEffect } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useFonts } from 'expo-font';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Toaster } from 'sonner-native';
import { fontAssets } from '@/theme/fonts';
import { useSession } from '@/store/session';
import '../global.css';

SplashScreen.preventAutoHideAsync().catch(() => {});

/**
 * Client React Query : une seule tentative de reprise (le réseau mobile est
 * instable, insister 3 fois donne une impression de blocage), cache de 60 s,
 * rechargement au retour du réseau.
 */
const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      staleTime: 60_000,
      refetchOnReconnect: true,
      refetchOnWindowFocus: false,
    },
    mutations: { retry: 0 },
  },
});

export default function RootLayout() {
  const [fontsLoaded] = useFonts(fontAssets);
  const restore = useSession((s) => s.restore);
  const status = useSession((s) => s.status);

  useEffect(() => {
    void restore();
  }, [restore]);

  useEffect(() => {
    if (fontsLoaded) void SplashScreen.hideAsync();
  }, [fontsLoaded]);

  // On n'affiche rien tant que les polices ne sont pas prêtes : un premier rendu
  // en police système puis un « saut » typographique est le signe visuel n°1
  // d'une app bâclée.
  if (!fontsLoaded) return null;

  void status;

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <QueryClientProvider client={queryClient}>
          <StatusBar style="dark" />
          <Stack screenOptions={{ headerShown: false, animation: 'slide_from_right' }}>
            <Stack.Screen name="index" />
            <Stack.Screen name="(auth)" />
            <Stack.Screen name="(app)" />
          </Stack>
          <Toaster position="top-center" />
        </QueryClientProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
