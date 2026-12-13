import { DELETION_GRACE_DAYS, formatDateOnly, localDate } from '@commit/core';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, Linking, View } from 'react-native';
import { useDeleteAccount, useMe, useSubscription } from '../../queries';
import { forgetSession } from '../../session';
import { colors, space } from '../../theme';
import { Button, ErrorMessage, Field, Screen, T } from '../../ui';

export default function DeleteAccount() {
  const { t } = useTranslation();
  const me = useMe().data!;
  const sub = useSubscription().data;
  const del = useDeleteAccount();
  const [password, setPassword] = useState('');
  const paid = sub && sub.plan !== 'free' && sub.status !== 'none';

  const confirm = () =>
    Alert.alert(
      t('privacy.confirmTitle'),
      t('privacy.confirmBody', { days: DELETION_GRACE_DAYS }),
      [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('privacy.confirmDelete'),
          style: 'destructive',
          onPress: () =>
            del.mutate(password, {
              onSuccess: ({ scheduledFor }) => {
                const date = formatDateOnly(
                  localDate(new Date(scheduledFor), me.timezone),
                  me.dateFormat,
                );
                // The server has already signed this phone out; forget the session here too.
                Alert.alert(t('privacy.scheduledTitle'), t('privacy.scheduledBody', { date }), [
                  { text: t('common.ok'), onPress: () => void forgetSession() },
                ]);
              },
            }),
        },
      ],
    );

  return (
    <Screen>
      <T>{t('privacy.deleteWhat', { days: DELETION_GRACE_DAYS })}</T>
      <View style={{ gap: space.xs }}>
        <T>• {t('privacy.deleteOwned')}</T>
        <T>• {t('privacy.deleteShared')}</T>
        <T>• {t('privacy.deleteKept')}</T>
        <T>• {t('privacy.deleteCancel')}</T>
      </View>
      {paid ? (
        <View style={{ gap: space.xs }}>
          <T style={{ color: colors.error }}>{t('privacy.deleteSubscription')}</T>
          {sub.managementUrl ? (
            <Button
              variant="link"
              label={t('privacy.manageSubscription')}
              onPress={() => void Linking.openURL(sub.managementUrl!)}
            />
          ) : null}
        </View>
      ) : null}
      <T muted>{t('privacy.exportFirst')}</T>
      <Field
        label={t('privacy.password')}
        value={password}
        onChangeText={setPassword}
        secureTextEntry
        autoCapitalize="none"
        autoComplete="current-password"
        textContentType="password"
      />
      <ErrorMessage error={del.error} />
      <Button
        label={t('privacy.deleteButton')}
        loading={del.isPending}
        disabled={!password}
        onPress={confirm}
      />
    </Screen>
  );
}
