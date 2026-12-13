import { type AuthTokens, loginSchema } from '@commit/core';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { router } from 'expo-router';
import { Controller, useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import type { z } from 'zod';
import { ApiError } from '../../api-client';
import { fieldError } from '../../forms';
import { api, signIn } from '../../session';
import { Button, ErrorMessage, Field, Screen, T } from '../../ui';

type Input = z.input<typeof loginSchema>;
const FIELDS = ['email', 'password'] as const;

export default function Login() {
  const { t } = useTranslation();
  const form = useForm<Input, unknown, z.output<typeof loginSchema>>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  });
  const login = useMutation({
    mutationFn: (body: z.output<typeof loginSchema>) =>
      api.request<AuthTokens>('/auth/login', { method: 'POST', body, auth: false }),
    onSuccess: signIn,
  });
  const unverified = login.error instanceof ApiError && login.error.code === 'EMAIL_NOT_VERIFIED';

  return (
    <Screen>
      <T variant="title" role="header">
        {t('login.title')}
      </T>
      {FIELDS.map((name) => (
        <Controller
          key={name}
          control={form.control}
          name={name}
          render={({ field, fieldState }) => (
            <Field
              label={t(`common.${name}`)}
              value={field.value}
              onChangeText={field.onChange}
              onBlur={field.onBlur}
              error={fieldError(t, name, fieldState.error)}
              autoCapitalize="none"
              autoComplete={name === 'email' ? 'email' : 'current-password'}
              keyboardType={name === 'email' ? 'email-address' : 'default'}
              secureTextEntry={name === 'password'}
              returnKeyType={name === 'password' ? 'go' : 'next'}
              onSubmitEditing={
                name === 'password'
                  ? () => void form.handleSubmit((body) => login.mutate(body))()
                  : undefined
              }
            />
          )}
        />
      ))}
      <ErrorMessage error={login.error} />
      {unverified ? (
        <Button
          label={t('login.resendVerification')}
          variant="secondary"
          onPress={() =>
            router.push({ pathname: '/check-email', params: { email: form.getValues('email') } })
          }
        />
      ) : null}
      <Button
        label={t('login.submit')}
        loading={login.isPending}
        onPress={form.handleSubmit((body) => login.mutate(body))}
      />
      <Button
        label={t('login.forgot')}
        variant="link"
        onPress={() => router.push('/forgot-password')}
      />
    </Screen>
  );
}
