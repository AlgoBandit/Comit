import { z } from 'zod';
import { isValidCurrency } from '../money.js';
import { CATEGORY_KEYS } from './commitment.js';

const uuid = z.uuid();

// ---------- Capture ----------

export const CAPTURE_SOURCES = ['ai_text', 'ai_image', 'share'] as const;
export const captureInputSchema = z.strictObject({
  /** Text typed, pasted, shared, or read on the device from an image. Images never leave the phone. */
  text: z.string().trim().min(3).max(8000),
  source: z.enum(CAPTURE_SOURCES),
});
export type CaptureInput = z.infer<typeof captureInputSchema>;

/**
 * What the model must return. Every field is required and nullable, as strict structured outputs
 * demand. The server re-checks every suggestion with `checkSuggestion` before showing it.
 */
export const extractionSchema = z.object({
  suggestions: z
    .array(
      z.object({
        title: z.string(),
        details: z.string().nullable(),
        direction: z.enum(['i_owe', 'they_owe', 'personal']),
        personName: z.string().nullable(),
        deadlineDate: z.string().nullable(), // YYYY-MM-DD in the user's time zone
        deadlineTime: z.string().nullable(), // HH:MM, only with a date
        amountMinor: z.number().int().nullable(),
        currency: z.string().nullable(),
        categoryKey: z.enum(CATEGORY_KEYS),
        /** Exact words from the input that state the promise. Used to reject invented suggestions. */
        quote: z.string(),
      }),
    )
    .max(10),
});
export type Extraction = z.infer<typeof extractionSchema>;
export type RawSuggestion = Extraction['suggestions'][number];

export const suggestionSchema = z.object({
  title: z.string(),
  details: z.string().nullable(),
  direction: z.enum(['i_owe', 'they_owe', 'personal']),
  personName: z.string().nullable(),
  deadlineDate: z.string().nullable(),
  deadlineTime: z.string().nullable(),
  amount: z.object({ minor: z.number().int(), currency: z.string() }).nullable(),
  categoryKey: z.enum(CATEGORY_KEYS),
  quote: z.string(),
});
export type Suggestion = z.infer<typeof suggestionSchema>;

const norm = (s: string) => s.toLowerCase().replace(/\s+/g, ' ').trim();
const validDate = (s: string) =>
  /^\d{4}-\d{2}-\d{2}$/.test(s) && new Date(`${s}T00:00:00Z`).toISOString().startsWith(s);

/**
 * The model only suggests; this decides what reaches the user. Returns null for a suggestion that
 * is not grounded in the input (quote not found) or has no usable title. Bad optional fields are
 * dropped rather than trusted.
 */
export function checkSuggestion(raw: RawSuggestion, input: string): Suggestion | null {
  const title = raw.title.trim().slice(0, 200);
  if (!title || raw.quote.trim().length < 3 || !norm(input).includes(norm(raw.quote))) return null;
  const date = raw.deadlineDate && validDate(raw.deadlineDate) ? raw.deadlineDate : null;
  const time =
    date && raw.deadlineTime && /^([01]\d|2[0-3]):[0-5]\d$/.test(raw.deadlineTime)
      ? raw.deadlineTime
      : null;
  const currency = raw.currency?.toUpperCase() ?? null;
  const amount =
    raw.amountMinor !== null &&
    raw.amountMinor >= 0 &&
    Number.isSafeInteger(raw.amountMinor) &&
    currency &&
    isValidCurrency(currency)
      ? { minor: raw.amountMinor, currency }
      : null;
  const personName =
    raw.direction === 'personal' ? null : raw.personName?.trim().slice(0, 120) || null;
  return {
    title,
    details: raw.details?.trim().slice(0, 2000) || null,
    direction: personName || raw.direction === 'personal' ? raw.direction : 'personal',
    personName,
    deadlineDate: date,
    deadlineTime: time,
    amount,
    categoryKey: raw.categoryKey,
    quote: raw.quote.trim(),
  };
}

export const CAPTURE_STATUSES = ['queued', 'running', 'succeeded', 'failed'] as const;
export const captureJobSchema = z.object({
  id: uuid,
  status: z.enum(CAPTURE_STATUSES),
  source: z.enum(CAPTURE_SOURCES),
  suggestions: z.array(suggestionSchema),
  /** Suggestions the server rejected because they were not grounded in the text. */
  rejected: z.number().int(),
  errorCode: z.string().nullable(),
  createdAt: z.iso.datetime(),
});
export type CaptureJob = z.infer<typeof captureJobSchema>;

// ---------- Assistant ----------

export const assistantInputSchema = z.strictObject({
  messages: z
    .array(
      z.strictObject({
        role: z.enum(['user', 'assistant']),
        content: z.string().trim().min(1).max(4000),
      }),
    )
    .min(1)
    .max(20)
    .refine((m) => m.at(-1)?.role === 'user', 'The last message must be from the user'),
});
export type AssistantInput = z.infer<typeof assistantInputSchema>;
export const assistantReplySchema = z.object({ reply: z.string() });

// ---------- Usage ----------

export const aiUsageSchema = z.object({
  /** Calendar month in UTC, e.g. 2026-12. */
  period: z.string(),
  used: z.number().int(),
  limit: z.number().int(),
  available: z.boolean(),
});
export type AiUsage = z.infer<typeof aiUsageSchema>;
