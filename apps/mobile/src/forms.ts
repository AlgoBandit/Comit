import type { TFunction } from 'i18next';
import type { FieldError } from 'react-hook-form';

/** Field-level messages in the user's language (Zod's own messages are English-only). */
export function fieldError(t: TFunction, field: string, error?: FieldError): string | undefined {
  if (!error) return undefined;
  if (field === 'email') return t('validation.email');
  if (field === 'password' || field === 'newPassword') return t('validation.passwordLength');
  return t('validation.required');
}
