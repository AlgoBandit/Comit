import { passwordResetRequestSchema } from '@commit/core';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { Controller, useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import type { z } from 'zod';
import { fieldError } from '../../forms';
import { api } from '../../session';
import { Button, ErrorMessage, Field, Notice, Screen, T } from '../../ui';

export default function ForgotPassword() {
  const { t } = useTranslation();
  const form = useForm<
    z.input<typeof passwordResetRequestSchema>,
    unknown,
    z.output<typeof passwordResetRequestSchema>
  >({
    resolver: zodResolver(passwordResetRequestSchema),
    defaultValues: { email: '' },
  });
  const request = useMutation({
    mutationFn: (body: { email: string }) =>
      api.request('/auth/password-reset/request', { method: 'POST', body, auth: false }),
  });

  return (
    <Screen>
      <T variant="title" role="header">
        {t('forgot.title')}
      </T>
      <T muted>{t('forgot.body')}</T>
      <Controller
        control={form.control}
        name="email"
        render={({ field, fieldState }) => (
          <Field
            label={t('common.email')}
            value={field.value}
            onChangeText={field.onChange}
            onBlur={field.onBlur}
            error={fieldError(t, 'email', fieldState.error)}
            autoCapitalize="none"
            autoComplete="email"
            keyboardType="email-address"
          />
        )}
      />
      {request.isSuccess ? <Notice>{t('forgot.sent')}</Notice> : null}
      <ErrorMessage error={request.error} />
      <Button
        label={t('forgot.submit')}
        loading={request.isPending}
        onPress={form.handleSubmit((body) => request.mutate(body))}
      />
    </Screen>
  );
}
