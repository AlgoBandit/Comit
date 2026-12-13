import { registerSchema } from '@commit/core';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { router } from 'expo-router';
import { Controller, useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import type { z } from 'zod';
import { fieldError } from '../../forms';
import { api } from '../../session';
import { Button, ErrorMessage, Field, Screen, T } from '../../ui';

type Input = z.input<typeof registerSchema>;
const FIELDS = ['displayName', 'email', 'password'] as const;

export default function Register() {
  const { t } = useTranslation();
  const form = useForm<Input, unknown, z.output<typeof registerSchema>>({
    resolver: zodResolver(registerSchema),
    defaultValues: { displayName: '', email: '', password: '' },
  });
  const submit = useMutation({
    mutationFn: (body: z.output<typeof registerSchema>) =>
      api.request('/auth/register', { method: 'POST', body, auth: false }),
    onSuccess: (_, body) =>
      router.replace({ pathname: '/check-email', params: { email: body.email } }),
  });

  return (
    <Screen>
      <T variant="title" role="header">
        {t('register.title')}
      </T>
      {FIELDS.map((name) => (
        <Controller
          key={name}
          control={form.control}
          name={name}
          render={({ field, fieldState }) => (
            <Field
              label={name === 'displayName' ? t('register.name') : t(`common.${name}`)}
              value={field.value}
              onChangeText={field.onChange}
              onBlur={field.onBlur}
              error={fieldError(t, name, fieldState.error)}
              autoCapitalize={name === 'displayName' ? 'words' : 'none'}
              autoComplete={
                name === 'displayName' ? 'name' : name === 'email' ? 'email' : 'new-password'
              }
              keyboardType={name === 'email' ? 'email-address' : 'default'}
              secureTextEntry={name === 'password'}
              returnKeyType={name === 'password' ? 'go' : 'next'}
              onSubmitEditing={
                name === 'password'
                  ? () => void form.handleSubmit((body) => submit.mutate(body))()
                  : undefined
              }
            />
          )}
        />
      ))}
      <T variant="caption" muted>
        {t('register.passwordHint')}
      </T>
      <ErrorMessage error={submit.error} />
      <Button
        label={t('register.submit')}
        loading={submit.isPending}
        onPress={form.handleSubmit((body) => submit.mutate(body))}
      />
    </Screen>
  );
}
