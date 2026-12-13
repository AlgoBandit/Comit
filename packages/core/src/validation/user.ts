import { z } from 'zod';
import { isValidTimeZone } from '../deadline.js';

// Translations ship per locale; add one here only when its translation file exists in the app.
export const SUPPORTED_LOCALES = ['en'] as const;
export const DATE_FORMATS = ['DMY', 'MDY', 'YMD'] as const;
export const USE_CASES = ['personal', 'family', 'work', 'business', 'financial', 'other'] as const;

export const updateMeSchema = z
  .strictObject({
    displayName: z.string().trim().min(1).max(80),
    locale: z.enum(SUPPORTED_LOCALES),
    timezone: z.string().max(64).refine(isValidTimeZone, 'Unknown time zone'),
    dateFormat: z.enum(DATE_FORMATS),
    useCases: z.array(z.enum(USE_CASES)).max(USE_CASES.length),
    onboardingCompleted: z.literal(true), // one-way: onboarding can be finished, not undone
  })
  .partial()
  .refine((v) => Object.keys(v).length > 0, 'Nothing to update');

export type UpdateMeInput = z.infer<typeof updateMeSchema>;

export const meSchema = z.object({
  id: z.uuid(),
  email: z.email().nullable(),
  emailVerified: z.boolean(),
  displayName: z.string().nullable(),
  locale: z.enum(SUPPORTED_LOCALES),
  timezone: z.string(),
  dateFormat: z.enum(DATE_FORMATS),
  useCases: z.array(z.enum(USE_CASES)),
  onboardingCompleted: z.boolean(),
  createdAt: z.iso.datetime(),
});
export type Me = z.infer<typeof meSchema>;

/** Every API error has this body. */
export const apiErrorSchema = z.object({
  error: z.object({
    code: z.string(),
    message: z.string(),
    requestId: z.string().optional(),
    details: z.unknown().optional(),
  }),
});
export type ApiErrorBody = z.infer<typeof apiErrorSchema>;
