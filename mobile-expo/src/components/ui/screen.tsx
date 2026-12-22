import { ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { ChevronLeft } from 'lucide-react-native';
import { cn } from '@/lib/cn';
import { palette } from '@/theme/colors';
import { screenPadding } from '@/theme/tokens';
import { AppText } from './text';
import { IconButton } from './button';

/**
 * Conteneur d'écran : gère le SafeArea (encoche + barre gestuelle), le fond
 * ivoire (jamais de blanc pur) et le défilement. `scroll={false}` pour les
 * écrans à liste virtualisée (FlashList gère son propre scroll).
 */
export function Screen({
  children,
  scroll = true,
  dark = false,
  padded = true,
  className,
  contentClassName,
  refreshControl,
}: {
  children: React.ReactNode;
  scroll?: boolean;
  dark?: boolean;
  padded?: boolean;
  className?: string;
  contentClassName?: string;
  refreshControl?: React.ReactElement;
}) {
  const insets = useSafeAreaInsets();
  const bg = dark ? 'bg-night' : 'bg-ivory';

  if (!scroll) {
    return (
      <View className={cn('flex-1', bg, className)} style={{ paddingTop: insets.top }}>
        {children}
      </View>
    );
  }

  return (
    <ScrollView
      className={cn('flex-1', bg, className)}
      style={{ paddingTop: insets.top }}
      contentContainerStyle={{
        paddingHorizontal: padded ? screenPadding : 0,
        paddingBottom: insets.bottom + 32,
      }}
      contentContainerClassName={contentClassName}
      keyboardShouldPersistTaps="handled"
      refreshControl={refreshControl}
    >
      {children}
    </ScrollView>
  );
}

/**
 * Barre d'écran : retour, titre centré à gauche, actions à droite. Le titre reste
 * court (2 mots) — le détail vit dans `TitleBlock`.
 */
export function AppBar({
  title,
  subtitle,
  back = false,
  right,
  dark = false,
  onBack,
}: {
  title: string;
  subtitle?: string;
  back?: boolean;
  right?: React.ReactNode;
  dark?: boolean;
  onBack?: () => void;
}) {
  const router = useRouter();
  const tint = dark ? palette.white : palette.ink;
  return (
    <View
      className={cn('flex-row items-center gap-xs px-sm py-xs', dark ? 'bg-night' : 'bg-ivory')}
    >
      {back ? (
        <IconButton
          accessibilityLabel="Revenir en arrière"
          onPress={() => (onBack ? onBack() : router.back())}
          icon={<ChevronLeft size={22} color={tint} />}
        />
      ) : null}
      <View className="flex-1">
        <AppText variant="title" className="tracking-tight" style={{ color: tint }} numberOfLines={1}>
          {title}
        </AppText>
        {subtitle ? (
          <AppText variant="tiny" tone={dark ? 'muted' : 'muted'} numberOfLines={1}>
            {subtitle}
          </AppText>
        ) : null}
      </View>
      {right}
    </View>
  );
}
