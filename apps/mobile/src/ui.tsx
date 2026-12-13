import { router } from 'expo-router';
import { HeaderShownContext } from 'expo-router/react-navigation';
import { type ReactNode, useContext } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  type TextInputProps,
  type TextStyle,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ApiError } from './api-client';
import { colors, minTouch, radius, space, type } from './theme';

export function Screen({ children, scroll = true }: { children: ReactNode; scroll?: boolean }) {
  const underHeader = useContext(HeaderShownContext); // the header already covers the top inset
  const body = scroll ? (
    <ScrollView
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="interactive"
      automaticallyAdjustKeyboardInsets // keeps focused fields and buttons above the keyboard (iOS)
    >
      {children}
    </ScrollView>
  ) : (
    <View style={[styles.content, { flex: 1 }]}>{children}</View>
  );
  return (
    <SafeAreaView style={styles.screen} edges={underHeader ? ['bottom'] : ['top', 'bottom']}>
      {body}
    </SafeAreaView>
  );
}

export function T({
  variant = 'body',
  muted,
  style,
  children,
  role,
}: {
  variant?: keyof typeof type;
  muted?: boolean;
  style?: TextStyle;
  children: ReactNode;
  role?: 'header';
}) {
  return (
    <Text
      accessibilityRole={role}
      style={[type[variant] as TextStyle, { color: muted ? colors.textMuted : colors.text }, style]}
    >
      {children}
    </Text>
  );
}

export function Button({
  label,
  onPress,
  variant = 'primary',
  loading,
  disabled,
}: {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'link';
  loading?: boolean;
  disabled?: boolean;
}) {
  const inactive = disabled || loading;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: inactive, busy: loading }}
      disabled={inactive}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        variant === 'primary' && { backgroundColor: colors.accent },
        variant === 'secondary' && { borderWidth: 1, borderColor: colors.border },
        variant === 'link' && { alignSelf: 'center' },
        (pressed || inactive) && { opacity: 0.6 },
      ]}
    >
      {loading ? (
        <ActivityIndicator color={colors.onAccent} />
      ) : (
        <Text
          style={[
            type.label as TextStyle,
            { color: variant === 'link' ? colors.accentSoft : colors.onAccent },
          ]}
        >
          {label}
        </Text>
      )}
    </Pressable>
  );
}

export function Field({
  label,
  error,
  style,
  ...input
}: TextInputProps & { label: string; error?: string }) {
  return (
    <View style={{ gap: space.xs }}>
      <T variant="label">{label}</T>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={colors.textMuted}
        {...input}
        style={[styles.input, error ? { borderColor: colors.error } : null, style]}
      />
      {error ? (
        <T variant="caption" style={{ color: colors.error }}>
          {error}
        </T>
      ) : null}
    </View>
  );
}

/** Choice chip used for single and multi select. */
export function Chip({
  label,
  selected,
  onPress,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked: selected }}
      accessibilityLabel={label}
      onPress={onPress}
      style={[
        styles.chip,
        selected && { backgroundColor: colors.accent, borderColor: colors.accent },
      ]}
    >
      <T variant="label">{label}</T>
    </Pressable>
  );
}

/** Shows an API failure in the user's language; never swallowed. */
export function ErrorMessage({ error }: { error: unknown }) {
  const { t } = useTranslation();
  if (!error) return null;
  const code = error instanceof ApiError ? error.code : 'unknown';
  const key = `errors.${code}`;
  return (
    <View accessibilityRole="alert" style={styles.errorBox}>
      <T style={{ color: colors.error }}>{t(key, { defaultValue: t('errors.unknown') })}</T>
      {code.startsWith('PLAN_LIMIT_') ? (
        <Button variant="link" label={t('plans.see')} onPress={() => router.push('/plans')} />
      ) : null}
    </View>
  );
}

export function Notice({ children }: { children: ReactNode }) {
  return (
    <View accessibilityRole="alert" style={styles.noticeBox}>
      <T>{children}</T>
    </View>
  );
}

export function Loading() {
  const { t } = useTranslation();
  return (
    <View style={[styles.screen, styles.center]}>
      <ActivityIndicator color={colors.accentSoft} accessibilityLabel={t('common.loading')} />
    </View>
  );
}

export const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: space.lg, gap: space.md, flexGrow: 1 },
  center: { alignItems: 'center', justifyContent: 'center' },
  button: {
    minHeight: minTouch + 8,
    borderRadius: radius.md,
    paddingHorizontal: space.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  input: {
    minHeight: minTouch + 4,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    color: colors.text,
    paddingHorizontal: space.md,
    fontSize: 16,
  },
  chip: {
    minHeight: minTouch,
    paddingHorizontal: space.md,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    justifyContent: 'center',
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: space.lg,
    gap: space.sm,
  },
  errorBox: { borderRadius: radius.md, padding: space.md, backgroundColor: '#3B1D24' },
  noticeBox: { borderRadius: radius.md, padding: space.md, backgroundColor: colors.surfaceRaised },
});
