import { passwordSchema } from '@commit/core';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { Controller, useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { z } from 'zod';
import { fieldError } from '../../forms';
import { api } from '../../session';
import { Button, ErrorMessage, Field, Notice, Screen, T } from '../../ui';

const schema = z.object({ newPassword: passwordSchema });

/** Opened from the emailed link: commit://reset-password?token=… */
export default function ResetPassword() {
  const { t } = useTranslation();
  const { token = '' } = useLocalSearchParams<{ token?: string }>();
  const form = useForm<z.infer<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: { newPassword: '' },
  });
  const reset = useMutation({
    mutationFn: ({ newPassword }: z.infer<typeof schema>) =>
      api.request('/auth/password-reset/confirm', {
        method: 'POST',
        body: { token, newPassword },
        auth: false,
      }),
  });

  if (reset.isSuccess) {
    return (
      <Screen>
        <Notice>{t('reset.done')}</Notice>
        <Button label={t('reset.toSignIn')} onPress={() => router.replace('/login')} />
      </Screen>
    );
  }
  return (
    <Screen>
      <T variant="title" role="header">
        {t('reset.title')}
      </T>
      <Controller
        control={form.control}
        name="newPassword"
        render={({ field, fieldState }) => (
          <Field
            label={t('reset.newPassword')}
            value={field.value}
            onChangeText={field.onChange}
            onBlur={field.onBlur}
            error={fieldError(t, 'newPassword', fieldState.error)}
            secureTextEntry
            autoComplete="new-password"
          />
        )}
      />
      <ErrorMessage error={reset.error} />
      <Button
        label={t('reset.submit')}
        loading={reset.isPending}
        onPress={form.handleSubmit((body) => reset.mutate(body))}
      />
    </Screen>
  );
}
