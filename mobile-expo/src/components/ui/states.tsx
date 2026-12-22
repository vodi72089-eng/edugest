import { ActivityIndicator, Pressable, ScrollView, View } from 'react-native';
import { RefreshCw, WifiOff } from 'lucide-react-native';
import { cn } from '@/lib/cn';
import { palette } from '@/theme/colors';
import { AppText } from './text';
import { Button } from './button';

/** Écran vide : une phrase métier, une action concrète — jamais un écran blanc. */
export function EmptyState({
  title,
  message,
  icon,
  actionLabel,
  onAction,
}: {
  title: string;
  message?: string;
  icon?: React.ReactNode;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <View className="items-center justify-center px-lg py-xxl">
      {icon ? (
        <View className="mb-sm h-16 w-16 items-center justify-center rounded-pill bg-ivory">{icon}</View>
      ) : null}
      <AppText variant="title" className="text-center">
        {title}
      </AppText>
      {message ? (
        <AppText variant="small" tone="muted" className="mt-xxs text-center">
          {message}
        </AppText>
      ) : null}
      {actionLabel && onAction ? (
        <Button label={actionLabel} variant="outline" size="sm" className="mt-md" onPress={onAction} />
      ) : null}
    </View>
  );
}

/**
 * Erreur : on explique la cause réelle (message serveur) et on propose de
 * réessayer. Jamais de « Une erreur est survenue » seul.
 */
export function ErrorState({
  message,
  onRetry,
  title = 'Chargement impossible',
}: {
  message?: string;
  onRetry?: () => void;
  title?: string;
}) {
  return (
    <View className="items-center justify-center px-lg py-xxl">
      <View className="mb-sm h-16 w-16 items-center justify-center rounded-pill bg-ivory">
        <WifiOff size={26} color={palette.danger} />
      </View>
      <AppText variant="title" className="text-center">
        {title}
      </AppText>
      <AppText variant="small" tone="muted" className="mt-xxs text-center">
        {message ?? 'Vérifiez votre connexion puis réessayez.'}
      </AppText>
      {onRetry ? (
        <Button
          label="Réessayer"
          variant="outline"
          size="sm"
          className="mt-md"
          icon={<RefreshCw size={16} color={palette.accent} />}
          onPress={onRetry}
        />
      ) : null}
    </View>
  );
}

/** Squelette : même gabarit que le contenu final (pas un rectangle générique). */
export function Skeleton({ className, height = 16 }: { className?: string; height?: number }) {
  return <View className={cn('rounded-field bg-ivory-warm', className)} style={{ height }} />;
}

/** Liste en chargement : 5 lignes au format « avatar + 2 lignes de texte ». */
export function LoadingList({ rows = 5 }: { rows?: number }) {
  return (
    <View className="gap-sm">
      {Array.from({ length: rows }).map((_, i) => (
        <View key={i} className="flex-row items-center gap-sm rounded-card bg-card p-md">
          <Skeleton className="h-10 w-10 rounded-pill" height={40} />
          <View className="flex-1 gap-xxs">
            <Skeleton className="h-3 w-3/5" height={12} />
            <Skeleton className="h-3 w-2/5" height={12} />
          </View>
        </View>
      ))}
    </View>
  );
}

export function LoadingScreen({ label = 'Chargement…' }: { label?: string }) {
  return (
    <View className="flex-1 items-center justify-center gap-sm bg-ivory">
      <ActivityIndicator color={palette.accent} />
      <AppText variant="small" tone="muted">
        {label}
      </AppText>
    </View>
  );
}

/** Bannière hors-ligne (les données en cache restent consultables). */
export function OfflineBanner({ onRetry }: { onRetry?: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel="Réessayer la connexion" onPress={onRetry} className="mb-sm flex-row items-center gap-xs rounded-field bg-gold-soft px-sm py-xs">
      <WifiOff size={16} color={palette.goldDeep} />
      <AppText variant="tiny" style={{ color: palette.goldDeep }} className="flex-1">
        Hors ligne — données en cache. Touchez pour réessayer.
      </AppText>
      <RefreshCw size={14} color={palette.goldDeep} />
    </Pressable>
  );
}

/**
 * Écran à porter : affiché pour les vues dont le portage n'est pas terminé.
 * Volontairement **explicite** (titre, ce qui est attendu, où c'est implémenté
 * côté web) — jamais de faux contenu, jamais de « bientôt disponible » vague.
 */
export function PendingScreen({
  title,
  webSource,
  bullets,
  onBack,
}: {
  title: string;
  webSource: string;
  bullets: string[];
  onBack?: () => void;
}) {
  return (
    <ScrollView contentContainerClassName="p-screen" className="flex-1 bg-ivory">
      <View className="mb-md h-1.5 w-8 rounded-pill" style={{ backgroundColor: palette.gold }} />
      <AppText variant="headline">{title}</AppText>
      <AppText variant="small" tone="muted" className="mt-xxs">
        Écran en cours de portage depuis le web ({webSource}).
      </AppText>
      <View className="mt-md rounded-card bg-card p-md">
        <AppText variant="micro" tone="muted" className="mb-xs">
          CE QUE CET ÉCRAN FERA
        </AppText>
        {bullets.map((b) => (
          <AppText key={b} variant="small" className="mb-xxs">
            • {b}
          </AppText>
        ))}
      </View>
      {onBack ? <Button label="Retour" variant="outline" className="mt-md" onPress={onBack} /> : null}
    </ScrollView>
  );
}
