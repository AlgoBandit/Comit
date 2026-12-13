import type { Me } from '@commit/core';
import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  type DateFormat,
  DateFormatPicker,
  TimeZonePicker,
  type UseCase,
  UseCasePicker,
} from '../prefs';
import { useMe, useUpdateMe } from '../queries';
import { signOut } from '../session';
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
