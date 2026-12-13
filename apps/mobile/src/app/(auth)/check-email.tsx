import { useMutation } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { api } from '../../session';
import { Button, ErrorMessage, Notice, Screen, T } from '../../ui';

export default function CheckEmail() {
  const { t } = useTranslation();
  const { email = '' } = useLocalSearchParams<{ email?: string }>();
  const resend = useMutation({
    mutationFn: () =>
      api.request('/auth/verify/resend', { method: 'POST', body: { email }, auth: false }),
  });

  return (
    <Screen>
      <T variant="title" role="header">
        {t('checkEmail.title')}
      </T>
      <T muted>{t('checkEmail.body', { email })}</T>
      {resend.isSuccess ? <Notice>{t('checkEmail.resent')}</Notice> : null}
      <ErrorMessage error={resend.error} />
      {email ? (
        <Button
          label={t('checkEmail.resend')}
          variant="secondary"
          loading={resend.isPending}
          onPress={() => resend.mutate()}
        />
      ) : null}
      <Button
        label={t('checkEmail.toSignIn')}
        variant="link"
        onPress={() => router.replace('/login')}
      />
    </Screen>
  );
}
