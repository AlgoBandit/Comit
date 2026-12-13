import { z } from 'zod';

export const emailSchema = z
  .email()
  .max(254)
  .transform((e) => e.toLowerCase());
// NIST 800-63B: length over composition rules. Upper bound stops hashing-cost abuse.
export const passwordSchema = z.string().min(10).max(200);
const tokenSchema = z.string().min(20).max(200);

export const registerSchema = z.strictObject({
  email: emailSchema,
  password: passwordSchema,
  displayName: z.string().trim().min(1).max(80),
});
export const loginSchema = z.strictObject({
  email: emailSchema,
  password: z.string().min(1).max(200),
});
export const verifyEmailSchema = z.strictObject({ token: tokenSchema });
export const refreshSchema = z.strictObject({ refreshToken: tokenSchema });
export const passwordResetRequestSchema = z.strictObject({ email: emailSchema });
export const passwordResetConfirmSchema = z.strictObject({
  token: tokenSchema,
  newPassword: passwordSchema,
});
export const resendVerificationSchema = z.strictObject({ email: emailSchema });

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;

export const authTokensSchema = z.object({
  accessToken: z.string(),
  accessTokenExpiresIn: z.number().int().describe('seconds'),
  refreshToken: z.string(),
});
export type AuthTokens = z.infer<typeof authTokensSchema>;

export const sessionListSchema = z.object({
  items: z.array(
    z.object({
      id: z.uuid(),
      deviceLabel: z.string().nullable(),
      createdAt: z.iso.datetime(),
      lastUsedAt: z.iso.datetime(),
      current: z.boolean(),
    }),
  ),
});
export const messageSchema = z.object({ message: z.string() });
