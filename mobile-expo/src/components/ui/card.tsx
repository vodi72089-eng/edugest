import { Pressable, View } from 'react-native';
import { cn } from '@/lib/cn';
import { palette } from '@/theme/colors';
import { shadow } from '@/theme/tokens';
import { AppText } from './text';

/** Carte — surface blanche, rayon 16, ombre unique `sm`. */
export function Card({
  children,
  className,
  accentColor,
  onPress,
  accessibilityLabel,
}: {
  children: React.ReactNode;
  className?: string;
  /** Barre de statut à gauche (payé/partiel/impayé) — remplace une pastille. */
  accentColor?: string;
  onPress?: () => void;
  accessibilityLabel?: string;
}) {
  const body = (
    <View
      className={cn('overflow-hidden rounded-card bg-card p-md', className)}
      style={[shadow.sm, accentColor ? { borderLeftWidth: 4, borderLeftColor: accentColor } : null]}
    >
      {children}
    </View>
  );
  if (!onPress) return body;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel} onPress={onPress} className="active:opacity-95">
      {body}
    </Pressable>
  );
}

/**
 * Tuile statistique. Deux tailles :
 *  - `hero` : le chiffre clé de l'écran (fond sombre, typo display) — une seule
 *    par écran, c'est la tuile « bento » principale ;
 *  - `default` : tuiles secondaires, layout asymétrique assumé (DESIGN.md règle 6).
 */
export function StatCard({
  label,
  value,
  delta,
  icon,
  color = palette.accent,
  size = 'default',
  onPress,
}: {
  label: string;
  value: string;
  delta?: string;
  icon?: React.ReactNode;
  color?: string;
  size?: 'hero' | 'default';
  onPress?: () => void;
}) {
  const isHero = size === 'hero';
  const content = (
    <View
      className={cn('rounded-card p-md', isHero ? 'bg-night' : 'bg-card')}
      style={[
        shadow.sm,
        isHero ? null : { borderLeftWidth: 4, borderLeftColor: color },
      ]}
    >
      <View className="mb-xs flex-row items-center justify-between">
        <AppText variant="micro" tone={isHero ? 'muted' : 'muted'}>
          {label}
        </AppText>
        {icon ? (
          <View
            className="h-9 w-9 items-center justify-center rounded-pill"
            style={{ backgroundColor: isHero ? 'rgba(255,255,255,0.10)' : `${color}1A` }}
          >
            {icon}
          </View>
        ) : null}
      </View>
      <AppText
        variant={isHero ? 'display' : 'headline'}
        tone={isHero ? 'inverse' : 'ink'}
        tabular
        className="tracking-tight"
      >
        {value}
      </AppText>
      {delta ? (
        <AppText variant="tiny" tone="muted" className="mt-xxs">
          {delta}
        </AppText>
      ) : null}
    </View>
  );

  if (!onPress) return content;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${label} : ${value}`} onPress={onPress} className="active:opacity-95">
      {content}
    </Pressable>
  );
}
