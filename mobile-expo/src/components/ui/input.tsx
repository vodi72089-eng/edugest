import { useState } from 'react';
import { Pressable, TextInput, View, type TextInputProps } from 'react-native';
import { Eye, EyeOff, Search, X } from 'lucide-react-native';
import { cn } from '@/lib/cn';
import { palette } from '@/theme/colors';
import { AppText } from './text';

/** Enveloppe de champ : libellé, aide, message d'erreur (jamais d'alerte seule). */
export function Field({
  label,
  hint,
  error,
  children,
  className,
}: {
  label: string;
  hint?: string;
  error?: string | null;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <View className={cn('mb-sm', className)}>
      <AppText variant="tiny" className="mb-xxs font-sans-medium">
        {label}
      </AppText>
      {children}
      {error ? (
        <AppText variant="tiny" tone="danger" className="mt-xxs">
          {error}
        </AppText>
      ) : hint ? (
        <AppText variant="tiny" tone="muted" className="mt-xxs">
          {hint}
        </AppText>
      ) : null}
    </View>
  );
}

export interface InputProps extends TextInputProps {
  invalid?: boolean;
  className?: string;
}

export function Input({ invalid, className, style, ...rest }: InputProps) {
  return (
    <TextInput
      placeholderTextColor={palette.muted}
      className={cn(
        'h-12 rounded-field border bg-card px-sm font-sans text-body text-ink',
        invalid ? 'border-danger' : 'border-border-light',
        className,
      )}
      style={[{ color: palette.ink }, style]}
      {...rest}
    />
  );
}

/** Champ mot de passe avec bascule d'affichage (accessibilité annoncée). */
export function PasswordInput(props: InputProps) {
  const [visible, setVisible] = useState(false);
  return (
    <View className="justify-center">
      <Input secureTextEntry={!visible} className="pr-11" {...props} />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={visible ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
        onPress={() => setVisible((v) => !v)}
        hitSlop={8}
        className="absolute right-xs h-11 w-11 items-center justify-center"
      >
        {visible ? <EyeOff size={18} color={palette.muted} /> : <Eye size={18} color={palette.muted} />}
      </Pressable>
    </View>
  );
}

/** Recherche locale (listes) — vocabulaire métier mis en placeholder. */
export function SearchBar({
  value,
  onChangeText,
  placeholder = 'Rechercher',
  autoFocus,
}: {
  value: string;
  onChangeText: (v: string) => void;
  placeholder?: string;
  autoFocus?: boolean;
}) {
  return (
    <View className="mb-sm flex-row items-center gap-xs rounded-field border border-border-light bg-card px-sm">
      <Search size={16} color={palette.muted} />
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={palette.muted}
        autoFocus={autoFocus}
        returnKeyType="search"
        accessibilityLabel={placeholder}
        className="h-12 flex-1 font-sans text-body"
        style={{ color: palette.ink }}
      />
      {value.length > 0 ? (
        <Pressable accessibilityRole="button" accessibilityLabel="Effacer la recherche" onPress={() => onChangeText('')} hitSlop={8}>
          <X size={16} color={palette.muted} />
        </Pressable>
      ) : null}
    </View>
  );
}
