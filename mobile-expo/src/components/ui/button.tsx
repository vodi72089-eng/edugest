import { ActivityIndicator, Pressable, View, type PressableProps } from 'react-native';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/cn';
import { palette } from '@/theme/colors';
import { AppText } from './text';

const button = cva(
  'flex-row items-center justify-center gap-xs rounded-field px-md active:opacity-90',
  {
    variants: {
      variant: {
        primary: 'bg-accent',
        gold: 'bg-gold',
        outline: 'border border-border-light bg-card',
        ghost: 'bg-transparent',
        danger: 'bg-danger',
      },
      size: {
        md: 'h-12',
        sm: 'h-10 px-sm',
        lg: 'h-14',
      },
      disabled: {
        true: 'opacity-50',
        false: '',
      },
    },
    defaultVariants: { variant: 'primary', size: 'md', disabled: false },
  },
);

const labelTone: Record<NonNullable<VariantProps<typeof button>['variant']>, string> = {
  primary: palette.white,
  gold: palette.ink,
  outline: palette.ink,
  ghost: palette.accent,
  danger: palette.white,
};

export interface ButtonProps extends Omit<PressableProps, 'children'>, VariantProps<typeof button> {
  label: string;
  icon?: React.ReactNode;
  loading?: boolean;
  className?: string;
}

/**
 * Bouton unique de l'app : hauteur 48 (zone tactile confortable), 5 variantes,
 * un seul style primaire par écran (DESIGN.md §4).
 */
export function Button({
  label,
  icon,
  loading,
  variant = 'primary',
  size = 'md',
  disabled,
  className,
  ...rest
}: ButtonProps) {
  const isDisabled = Boolean(disabled) || Boolean(loading);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: isDisabled, busy: Boolean(loading) }}
      accessibilityLabel={label}
      disabled={isDisabled}
      className={cn(button({ variant, size, disabled: isDisabled }), className)}
      {...rest}
    >
      {loading ? (
        <ActivityIndicator size="small" color={labelTone[variant ?? 'primary']} />
      ) : (
        icon
      )}
      <AppText variant="small" className="font-sans-semibold" style={{ color: labelTone[variant ?? 'primary'] }}>
        {label}
      </AppText>
    </Pressable>
  );
}

/** Action iconique (barre d'écran, ligne de liste). Zone tactile 44 pt garantie. */
export function IconButton({
  icon,
  onPress,
  accessibilityLabel,
  tone = 'ink',
  className,
}: {
  icon: React.ReactNode;
  onPress?: () => void;
  accessibilityLabel: string;
  tone?: 'ink' | 'inverse';
  className?: string;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      hitSlop={8}
      className={cn('h-11 w-11 items-center justify-center rounded-pill active:bg-black/5', className)}
      style={tone === 'inverse' ? { backgroundColor: 'rgba(255,255,255,0.12)' } : undefined}
    >
      {icon}
    </Pressable>
  );
}

/** Action principale flottante — une seule par écran. */
export function Fab({
  icon,
  label,
  onPress,
}: {
  icon: React.ReactNode;
  label: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      className="absolute bottom-lg right-lg h-14 flex-row items-center gap-xs rounded-pill bg-accent px-md active:opacity-90"
      style={{
        shadowColor: palette.ink,
        shadowOpacity: 0.25,
        shadowRadius: 14,
        shadowOffset: { width: 0, height: 6 },
        elevation: 8,
      }}
    >
      <View>{icon}</View>
      <AppText variant="small" className="font-sans-semibold" style={{ color: palette.white }}>
        {label}
      </AppText>
    </Pressable>
  );
}
