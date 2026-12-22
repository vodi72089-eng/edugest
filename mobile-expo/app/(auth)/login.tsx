import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { ArrowRight, Lock, Mail } from 'lucide-react-native';
import { ApiError } from '@/api/client';
import { AppText, TitleBlock } from '@/components/ui/text';
import { Button } from '@/components/ui/button';
import { Field, Input, PasswordInput } from '@/components/ui/input';
import { palette } from '@/theme/colors';
import { useSession } from '@/store/session';

/**
 * Connexion — l'écran le plus vu de l'app, donc celui qui porte l'identité.
 *
 * Choix assumés (DESIGN.md) :
 *  - fond sombre dégradé (vert profond) + filet doré : l'écran se reconnaît en
 *    capture d'écran, contrairement à un formulaire blanc centré générique ;
 *  - un seul champ identifiant (e-mail OU téléphone) : les écoles utilisent
 *    majoritairement le téléphone (connexion WhatsApp côté web) ;
 *  - l'erreur serveur est affichée telle quelle (elle est déjà en français) et
 *    le cas « offre mobile requise » renvoie vers un écran dédié.
 */
export default function LoginScreen() {
  const router = useRouter();
  const signIn = useSession((s) => s.signIn);
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit() {
    if (!identifier.trim() || !password) {
      setError('Renseignez votre identifiant et votre mot de passe.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await signIn(identifier, password);
      router.replace('/(app)/(tabs)');
    } catch (e) {
      if (e instanceof ApiError && e.mobileAccessDenied) {
        router.push('/(auth)/mobile-required');
        return;
      }
      setError(e instanceof Error ? e.message : 'Connexion impossible.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <View className="flex-1 bg-night">
      <LinearGradient
        colors={[palette.nightAlt, palette.night, palette.night]}
        className="absolute inset-0"
      />
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        className="flex-1"
      >
        <ScrollView contentContainerClassName="flex-grow justify-center p-screen">
          <View className="mb-xl">
            <View className="mb-md h-1.5 w-8 rounded-pill" style={{ backgroundColor: palette.gold }} />
            <AppText variant="display" className="font-display-bold" style={{ color: palette.white }}>
              EduGest
            </AppText>
            <AppText variant="small" className="mt-xxs" style={{ color: 'rgba(255,255,255,0.62)' }}>
              La gestion scolaire, dans votre poche.
            </AppText>
          </View>

          <View className="rounded-card bg-white/6 p-md" style={{ borderWidth: 1, borderColor: 'rgba(255,255,255,0.10)' }}>
            <View className="mb-md flex-row items-center gap-xs">
              <Lock size={16} color={palette.gold} />
              <AppText variant="micro" style={{ color: 'rgba(255,255,255,0.72)' }}>
                ESPACE SÉCURISÉ
              </AppText>
            </View>

            <Field label="Identifiant">
              <Input
                value={identifier}
                onChangeText={setIdentifier}
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="email-address"
                placeholder="Téléphone ou e-mail"
                textContentType="username"
                className="border-transparent bg-white/8"
                style={{ color: palette.white }}
              />
            </Field>

            <Field label="Mot de passe">
              <PasswordInput
                value={password}
                onChangeText={setPassword}
                placeholder="••••••••"
                textContentType="password"
                className="border-transparent bg-white/8"
                style={{ color: palette.white }}
                onSubmitEditing={onSubmit}
              />
            </Field>

            {error ? (
              <View className="mb-sm rounded-field px-xs py-xs" style={{ backgroundColor: 'rgba(215,51,55,0.16)' }}>
                <AppText variant="tiny" style={{ color: '#ffd9d9' }}>
                  {error}
                </AppText>
              </View>
            ) : null}

            <Button
              label="Se connecter"
              variant="gold"
              size="lg"
              loading={submitting}
              onPress={onSubmit}
              icon={<ArrowRight size={18} color={palette.ink} />}
            />
          </View>

          <View className="mt-md flex-row items-center gap-xs">
            <Mail size={14} color="rgba(255,255,255,0.45)" />
            <AppText variant="tiny" style={{ color: 'rgba(255,255,255,0.45)' }}>
              Mot de passe oublié ? Contactez le secrétariat de votre école.
            </AppText>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}
