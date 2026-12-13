import type { AuthTokens } from '@commit/core';
import { useMutation } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { api, signIn } from '../../session';
import { Button, ErrorMessage, Loading, Screen, T } from '../../ui';

/** Opened from the emailed link: commit://verify-email?token=… */
export default function VerifyEmail() {
  const { t } = useTranslation();
  const { token = '' } = useLocalSearchParams<{ token?: string }>();
  const verify = useMutation({
    mutationFn: () =>
      api.request<AuthTokens>('/auth/verify', { method: 'POST', body: { token }, auth: false }),
    onSuccess: signIn, // the root navigator then moves to onboarding
  });
  const { mutate } = verify;

  useEffect(() => {
    mutate();
  }, [mutate]);

  if (verify.isError) {
    return (
      <Screen>
        <T variant="title" role="header">
          {t('verify.failedTitle')}
        </T>
        <ErrorMessage error={verify.error} />
        <Button label={t('common.retry')} variant="secondary" onPress={() => verify.mutate()} />
        <Button
          label={t('verify.toStart')}
          variant="link"
          onPress={() => router.replace('/welcome')}
        />
      </Screen>
    );
  }
  return <Loading />;
}
