import { Pressable, View } from 'react-native';
import { Image } from 'expo-image';
import { cn } from '@/lib/cn';
import { palette, statusTone, type StatusTone } from '@/theme/colors';
import { getInitials } from '@/lib/format';
import { AppText } from './text';

export function Badge({
  label,
  tone = 'neutral',
  className,
}: {
  label: string;
  tone?: StatusTone;
  className?: string;
}) {
  const t = statusTone[tone];
  return (
    <View className={cn('flex-row items-center gap-xxs self-start rounded-pill px-xs py-xxs', className)} style={{ backgroundColor: t.bg }}>
      <View className="h-1.5 w-1.5 rounded-pill" style={{ backgroundColor: t.dot }} />
      <AppText variant="micro" className="normal-case tracking-normal" style={{ color: t.fg }}>
        {label}
      </AppText>
    </View>
  );
}

/** Puce de filtre horizontale (sections, tranches, statuts). */
export function Chip({
  label,
  active,
  onPress,
}: {
  label: string;
  active?: boolean;
  onPress?: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: Boolean(active) }}
      accessibilityLabel={label}
      onPress={onPress}
      className={cn(
        'h-9 justify-center rounded-pill border px-sm',
        active ? 'border-accent bg-accent' : 'border-border-light bg-card',
      )}
    >
      <AppText variant="tiny" className="font-sans-medium" style={{ color: active ? palette.white : palette.inkSoft }}>
        {label}
      </AppText>
    </Pressable>
  );
}

/**
 * Avatar : photo si disponible, sinon monogramme à dégradé vert→or (identité
 * EduGest — jamais un rond gris anonyme).
 */
export function Avatar({
  uri,
  name,
  size = 40,
  rounded = true,
}: {
  uri?: string | null;
  name?: string | null;
  size?: number;
  rounded?: boolean;
}) {
  const radius = rounded ? size / 2 : 12;
  if (uri) {
    return (
      <Image
        source={{ uri }}
        style={{ width: size, height: size, borderRadius: radius, backgroundColor: palette.ivory }}
        contentFit="cover"
        accessibilityLabel={name ? `Photo de ${name}` : 'Photo'}
      />
    );
  }
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: radius,
        backgroundColor: palette.accent,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <AppText variant="small" className="font-sans-bold" style={{ color: palette.white }}>
        {getInitials(name)}
      </AppText>
    </View>
  );
}

/** Monogramme d'école : carré arrondi dégradé, comme la sidebar web. */
export function SchoolMark({ name, size = 44 }: { name?: string | null; size?: number }) {
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: 14,
        backgroundColor: palette.accentDeep,
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 2,
        borderColor: palette.gold,
      }}
    >
      <AppText variant="small" className="font-sans-bold" style={{ color: palette.white }}>
        {getInitials(name)}
      </AppText>
    </View>
  );
}
