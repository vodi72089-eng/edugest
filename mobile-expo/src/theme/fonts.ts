/**
 * Polices — reprises de l'identité web (auto-hébergées côté web, Google Fonts ici).
 *
 * Plus Jakarta Sans : texte courant (200→800).
 * Playfair Display : titres de marque (chiffres héros, noms d'école).
 * JetBrains Mono : données techniques (matricules, références de reçu, montants
 * tabulaires) — c'est ce qui donne l'aspect « registre officiel » d'EduGest.
 *
 * Les clés exportées ici sont EXACTEMENT celles déclarées dans
 * `tailwind.config.js > fontFamily` : ne pas renommer l'une sans l'autre.
 */
import {
  PlusJakartaSans_400Regular,
  PlusJakartaSans_500Medium,
  PlusJakartaSans_600SemiBold,
  PlusJakartaSans_700Bold,
  PlusJakartaSans_800ExtraBold,
} from '@expo-google-fonts/plus-jakarta-sans';
import {
  PlayfairDisplay_400Regular,
  PlayfairDisplay_400Regular_Italic,
  PlayfairDisplay_600SemiBold,
  PlayfairDisplay_700Bold,
} from '@expo-google-fonts/playfair-display';
import { JetBrainsMono_400Regular, JetBrainsMono_700Bold } from '@expo-google-fonts/jetbrains-mono';

export const fontAssets = {
  Jakarta_400Regular: PlusJakartaSans_400Regular,
  Jakarta_500Medium: PlusJakartaSans_500Medium,
  Jakarta_600SemiBold: PlusJakartaSans_600SemiBold,
  Jakarta_700Bold: PlusJakartaSans_700Bold,
  Jakarta_800ExtraBold: PlusJakartaSans_800ExtraBold,
  Playfair_600SemiBold: PlayfairDisplay_600SemiBold,
  Playfair_700Bold: PlayfairDisplay_700Bold,
  Playfair_400Regular_Italic: PlayfairDisplay_400Regular_Italic,
  JetBrainsMono_400Regular: JetBrainsMono_400Regular,
  JetBrainsMono_700Bold: JetBrainsMono_700Bold,
} as const;

export type FontKey = keyof typeof fontAssets;
