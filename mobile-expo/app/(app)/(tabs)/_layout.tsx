import { Tabs } from 'expo-router';
import { ICONS } from '@/lib/icons';
import { SCREEN_BY_VIEW, tabsForRole } from '@/lib/routes';
import { palette } from '@/theme/colors';
import { useSession } from '@/store/session';
import type { ViewType } from '@/lib/permissions';

/**
 * Barre d'onglets basse — **calculée par rôle** (5 onglets maximum, comme
 * `tabsForRole`, porté du web). Un onglet dont la vue n'existe pas pour le rôle
 * n'est jamais monté : l'utilisateur ne voit que ce qu'il peut ouvrir.
 *
 * Note : `Tabs` (stable) plutôt que les onglets natifs (`expo-router/unstable-native-tabs`)
 * — la bascule est prévue dans DESIGN.md dès que l'API native sort de « unstable ».
 */
export default function TabsLayout() {
  const role = useSession((s) => s.role);
  const tabs = tabsForRole(role) as ViewType[];

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: palette.accent,
        tabBarInactiveTintColor: palette.muted,
        tabBarStyle: {
          backgroundColor: palette.card,
          borderTopColor: palette.border,
          height: 64,
          paddingTop: 6,
          paddingBottom: 8,
        },
        tabBarLabelStyle: { fontFamily: 'Jakarta_500Medium', fontSize: 11 },
      }}
    >
      {tabs.map((view) => {
        const meta = SCREEN_BY_VIEW[view];
        const Icon = ICONS[meta?.icon ?? 'Info'];
        return (
          <Tabs.Screen
            key={view}
            name={view}
            options={{
              title: meta?.label ?? view,
              tabBarIcon: ({ color, size }) => (Icon ? <Icon size={size ?? 20} color={color} strokeWidth={1.75} /> : null),
            }}
          />
        );
      })}
      {/* Toute vue non listée dans les onglets reste atteignable via le menu « Plus ». */}
      <Tabs.Screen name="more" options={{ href: null }} />
    </Tabs>
  );
}
