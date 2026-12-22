import { useRouter } from 'expo-router';
import { Crown, LogOut } from 'lucide-react-native';
import { Screen } from '@/components/ui/screen';
import { AppText, TitleBlock } from '@/components/ui/text';
import { Button } from '@/components/ui/button';
import { palette } from '@/theme/colors';

/**
 * Offre mobile requise — le serveur refuse `client: 'mobile'` pour les écoles
 * sans abonnement Professionnel actif (`MOBILE_ELIGIBLE_TIERS`). On l'explique
 * avec les mots de l'école, pas avec un code d'erreur.
 */
export default function MobileRequiredScreen() {
  const router = useRouter();
  return (
    <Screen>
      <TitleBlock
        title="Application mobile non incluse"
        subtitle="Le forfait de votre école ne couvre pas encore l'application mobile."
      />

      <AppText variant="body" className="mb-sm">
        L'accès mobile fait partie de l'offre <AppText variant="body" className="font-sans-semibold">Professionnel</AppText> et
        supérieure, avec un abonnement actif. Votre direction peut l'activer depuis
        « Mon abonnement » sur la version web.
      </AppText>

      <AppText variant="small" tone="muted" className="mb-md">
        En attendant, toutes les fonctionnalités restent disponibles sur la version
        web et sur l'application de bureau : élèves, paiements, notes, bulletins,
        discipline, communications.
      </AppText>

      <Button
        label="J'ai compris"
        variant="gold"
        icon={<Crown size={16} color={palette.ink} />}
        onPress={() => router.replace('/(auth)/login')}
      />
      <Button
        label="Revenir à la connexion"
        variant="ghost"
        className="mt-xs"
        icon={<LogOut size={16} color={palette.accent} />}
        onPress={() => router.replace('/(auth)/login')}
      />
    </Screen>
  );
}
