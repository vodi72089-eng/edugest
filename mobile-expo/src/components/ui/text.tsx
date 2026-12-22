import { Text, View, type TextProps } from 'react-native';
import { cn } from '@/lib/cn';
import { palette } from '@/theme/colors';

type Variant = 'display' | 'headline' | 'title' | 'body' | 'small' | 'tiny' | 'micro';
type Tone = 'ink' | 'soft' | 'muted' | 'inverse' | 'gold' | 'accent' | 'danger' | 'success';

const variantClass: Record<Variant, string> = {
  display: 'font-display-bold text-display',
  headline: 'font-sans-bold text-headline',
  title: 'font-sans-semibold text-title',
  body: 'font-sans text-body',
  small: 'font-sans text-small',
  tiny: 'font-sans text-tiny',
  micro: 'font-sans-semibold text-micro uppercase',
};

const toneColor: Record<Tone, string> = {
  ink: palette.ink,
  soft: palette.inkSoft,
  muted: palette.muted,
  inverse: palette.white,
  gold: palette.gold,
  accent: palette.accent,
  danger: palette.danger,
  success: palette.success,
};

export interface AppTextProps extends TextProps {
  variant?: Variant;
  tone?: Tone;
  /** Chiffres alignés (montants, effectifs) — indispensable dans les listes. */
  tabular?: boolean;
  className?: string;
}

/**
 * Texte de l'application. **Tout** texte passe par ce composant : c'est ce qui
 * garantit l'échelle typographique (DESIGN.md §3) et évite les tailles inventées
 * écran par écran.
 */
export function AppText({
  variant = 'body',
  tone = 'ink',
  tabular,
  className,
  style,
  ...rest
}: AppTextProps) {
  return (
    <Text
      className={cn(variantClass[variant], className)}
      style={[
        { color: toneColor[tone] },
        tone === 'muted' || tone === 'soft' ? { letterSpacing: 0 } : null,
        tabular ? { fontVariant: ['tabular-nums'] } : null,
        style,
      ]}
      {...rest}
    />
  );
}

/** Libellé de section : petites majuscules espacées, avec action optionnelle. */
export function SectionHeader({ title, action }: { title: string; action?: React.ReactNode }) {
  return (
    <View className="mb-xs mt-lg flex-row items-center justify-between">
      <AppText variant="micro" tone="muted">
        {title}
      </AppText>
      {action}
    </View>
  );
}

/**
 * En-tête de marque : filet doré (ancrage visuel EduGest) + titre + sous-titre.
 * Ouvre chaque écran — c'est la signature qui rend une capture reconnaissable
 * (règle 4 du DESIGN.md).
 */
export function TitleBlock({
  title,
  subtitle,
  right,
}: {
  title: string;
  subtitle?: string;
  right?: React.ReactNode;
}) {
  return (
    <View className="mb-md">
      <View className="mb-sm h-1.5 w-8 rounded-pill" style={{ backgroundColor: palette.gold }} />
      <View className="flex-row items-start justify-between gap-sm">
        <View className="flex-1">
          <AppText variant="headline" className="tracking-tight">
            {title}
          </AppText>
          {subtitle ? (
            <AppText variant="small" tone="muted" className="mt-xxs">
              {subtitle}
            </AppText>
          ) : null}
        </View>
        {right}
      </View>
    </View>
  );
}
