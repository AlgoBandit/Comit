import { Body, Controller, Get, Patch } from '@nestjs/common';
import { type Me, type UpdateMeInput, updateMeSchema } from '@commit/core';
import { type AuthContext, CurrentAuth, ZodPipe } from './common/http.js';
import { PrismaService } from './infra.js';

@Controller('users')
export class UsersController {
  constructor(private readonly prisma: PrismaService) {}

  @Get('me')
  me(@CurrentAuth() auth: AuthContext): Promise<Me> {
    return this.load(auth.userId);
  }

  @Patch('me')
  async update(
    @CurrentAuth() auth: AuthContext,
    @Body(new ZodPipe(updateMeSchema)) body: UpdateMeInput,
  ): Promise<Me> {
    const { displayName, onboardingCompleted, ...prefs } = body;
    await this.prisma.$transaction(async (tx) => {
      if (displayName !== undefined) {
        await tx.userProfile.update({ where: { userId: auth.userId }, data: { displayName } });
      }
      const current = await tx.userPreferences.findUniqueOrThrow({
        where: { userId: auth.userId },
      });
      await tx.userPreferences.update({
        where: { userId: auth.userId },
        data: {
          ...prefs,
          // Keep the first completion time.
          ...(onboardingCompleted && !current.onboardingCompletedAt
            ? { onboardingCompletedAt: new Date() }
            : {}),
        },
      });
    });
    return this.load(auth.userId);
  }

  private async load(userId: string): Promise<Me> {
    const u = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      include: { profile: true, preferences: true },
    });
    const p = u.preferences;
    return {
      id: u.id,
      email: u.email,
      emailVerified: u.emailVerifiedAt !== null,
      displayName: u.profile?.displayName ?? null,
      locale: (p?.locale ?? 'en') as Me['locale'],
      timezone: p?.timezone ?? 'UTC',
      dateFormat: (p?.dateFormat ?? 'DMY') as Me['dateFormat'],
      useCases: (p?.useCases ?? []) as Me['useCases'],
      onboardingCompleted: Boolean(p?.onboardingCompletedAt),
      createdAt: u.createdAt.toISOString(),
    };
  }
}
