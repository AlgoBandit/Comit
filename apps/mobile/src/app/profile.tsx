import type { Me } from '@commit/core';
import { useMutation } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Switch, View } from 'react-native';
import {
  type DateFormat,
  DateFormatPicker,
  TimeZonePicker,
  type UseCase,
  UseCasePicker,
} from '../prefs';
import {
  useMe,
  useNotificationPrefs,
  useSubscription,
  useUpdateMe,
  useUpdateNotificationPrefs,
} from '../queries';
import { signOut } from '../session';
import { colors, space } from '../theme';
import { Button, ErrorMessage, Field, Notice, Screen, T } from '../ui';

export default function Profile() {
  const me = useMe().data;
  return me ? <ProfileForm me={me} /> : null;
}

function ProfileForm({ me }: { me: Me }) {
  const { t } = useTranslation();
  const update = useUpdateMe();
  const logout = useMutation({ mutationFn: signOut });
  const [displayName, setDisplayName] = useState(me.displayName ?? '');
  const [timezone, setTimezone] = useState(me.timezone);
  const [dateFormat, setDateFormat] = useState<DateFormat>(me.dateFormat);
  const [useCases, setUseCases] = useState<UseCase[]>(me.useCases);

  return (
    <Screen>
      <T muted>{me.email ?? ''}</T>
      <Field
        label={t('register.name')}
        value={displayName}
        onChangeText={setDisplayName}
        autoCapitalize="words"
        maxLength={80}
      />
      <TimeZonePicker value={timezone} onChange={setTimezone} />
      <DateFormatPicker value={dateFormat} onChange={setDateFormat} timeZone={timezone} />
      <T variant="label">{t('onboarding.useCasesTitle')}</T>
      <UseCasePicker value={useCases} onChange={setUseCases} />
      {update.isSuccess && !update.isPending ? <Notice>{t('profile.saved')}</Notice> : null}
      <ErrorMessage error={update.error} />
      <Button
        label={t('common.save')}
        loading={update.isPending}
        disabled={!displayName.trim()}
        onPress={() =>
          update.mutate({ displayName: displayName.trim(), timezone, dateFormat, useCases })
        }
      />
      <PlanButton />
      <Button
        variant="secondary"
        label={t('support.title')}
        onPress={() => router.push('/support')}
      />
      <Button
        variant="secondary"
        label={t('privacy.title')}
        onPress={() => router.push('/privacy')}
      />
      <NotificationSettings />
      <ErrorMessage error={logout.error} />
      <Button
        label={t('profile.signOut')}
        variant="secondary"
        loading={logout.isPending}
        onPress={() => logout.mutate()}
      />
    </Screen>
  );
}

function NotificationSettings() {
  const { t } = useTranslation();
  const prefs = useNotificationPrefs();
  const update = useUpdateNotificationPrefs();
  if (!prefs.data) return <ErrorMessage error={prefs.error} />;
  const p = update.isPending ? { ...prefs.data, ...update.variables } : prefs.data;
  return (
    <View style={{ gap: space.sm }}>
      <T variant="label">{t('profile.notifications.title')}</T>
      {(['reminders', 'changes', 'push', 'email'] as const).map((k) => (
        <View key={k} style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
          <T style={{ flex: 1 }}>{t(`profile.notifications.${k}`)}</T>
          <Switch
            accessibilityLabel={t(`profile.notifications.${k}`)}
            value={p[k]}
            onValueChange={(v) => update.mutate({ [k]: v })}
            trackColor={{ true: colors.accent }}
          />
        </View>
      ))}
      <ErrorMessage error={update.error} />
    </View>
  );
}

function PlanButton() {
  const { t } = useTranslation();
  const plan = useSubscription().data?.plan;
  return (
    <Button
      variant="secondary"
      label={plan ? t('plans.yourPlan', { plan: t(`plans.name.${plan}`) }) : t('plans.title')}
      onPress={() => router.push('/plans')}
    />
  );
}
