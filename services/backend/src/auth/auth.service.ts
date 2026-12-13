import { createHash, randomBytes } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import type { AuthTokens, LoginInput, RegisterInput } from '@commit/core';
import * as argon2 from 'argon2';
import { ApiError, type AuthContext } from '../common/http.js';
import { type Prisma, type EmailTokenPurpose } from '../generated/prisma/client.js';
import { PrismaService, RedisService } from '../infra.js';
import { PrivacyService } from '../privacy/privacy.service.js';
import { MailService } from './mail.service.js';

const MIN = 60_000;
const DAY = 24 * 60 * MIN;
export const ACCESS_TTL_MS = 15 * MIN;
const REFRESH_IDLE_MS = 30 * DAY;
const SESSION_ABSOLUTE_MS = 90 * DAY;
const TOKEN_TTL_MS: Record<EmailTokenPurpose, number> = {
  verify_email: DAY,
  password_reset: 60 * MIN,
};
export const LOGIN_MAX_FAILURES = 5;
const LOGIN_FAILURE_WINDOW_SEC = 15 * 60;

export const newToken = () => randomBytes(32).toString('base64url');
export const hashToken = (t: string) => createHash('sha256').update(t).digest('hex');
const hashPassword = (p: string) => argon2.hash(p, { type: argon2.argon2id });
const minDate = (a: Date, b: Date) => (a < b ? a : b);

type Tx = Prisma.TransactionClient;
export interface ClientInfo {
  ip?: string;
  deviceLabel?: string;
}

@Injectable()
export class AuthService {
  private dummyHash?: Promise<string>;

  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly mail: MailService,
    private readonly privacy: PrivacyService,
  ) {}

  // ---- registration & verification -------------------------------------------------------------

  async register(input: RegisterInput, client: ClientInfo): Promise<void> {
    // Hash on every path so existing and new emails take the same time.
    const passwordHash = await hashPassword(input.password);
    const existing = await this.prisma.user.findUnique({
      where: { email: input.email },
      include: { identities: { where: { provider: 'password' } } },
    });

    if (existing) {
      const identity = existing.identities[0];
      if (!existing.emailVerifiedAt && identity) {
        // Unverified: the latest sign-up wins and older links die, so whoever pre-registered
        // someone else's address can never end up owning it.
        const token = await this.prisma.$transaction(async (tx) => {
          await tx.authIdentity.update({ where: { id: identity.id }, data: { passwordHash } });
          await tx.userProfile.update({
            where: { userId: existing.id },
            data: { displayName: input.displayName },
          });
          return this.issueEmailToken(tx, existing.id, 'verify_email');
        });
        this.mail.sendVerification(input.email, token);
      } else {
        this.mail.sendAlreadyRegistered(input.email);
      }
      return;
    }

    let token: string;
    try {
      token = await this.prisma.$transaction(async (tx) => {
        const user = await tx.user.create({
          data: {
            email: input.email,
            identities: {
              create: { provider: 'password', providerSubject: input.email, passwordHash },
            },
            profile: { create: { displayName: input.displayName } },
            preferences: { create: {} },
          },
        });
        await this.audit(tx, user.id, 'register', client);
        return this.issueEmailToken(tx, user.id, 'verify_email');
      });
    } catch (err) {
      // Concurrent sign-up with the same email: same outcome as "already exists".
      if (isUniqueViolation(err)) return;
      throw err;
    }
    this.mail.sendVerification(input.email, token);
  }

  async resendVerification(email: string): Promise<void> {
    const user = await this.prisma.user.findUnique({ where: { email } });
    if (!user || user.emailVerifiedAt || user.status !== 'active') return;
    const token = await this.prisma.$transaction((tx) =>
      this.issueEmailToken(tx, user.id, 'verify_email'),
    );
    this.mail.sendVerification(email, token);
  }

  async verifyEmail(token: string, client: ClientInfo): Promise<AuthTokens> {
    return this.prisma.$transaction(async (tx) => {
      const userId = await this.consumeEmailToken(tx, token, 'verify_email');
      const user = await tx.user.update({
        where: { id: userId },
        data: { emailVerifiedAt: new Date(), lastLoginAt: new Date() },
      });
      if (user.status !== 'active')
        throw new ApiError(403, 'ACCOUNT_UNAVAILABLE', 'This account is not active');
      await this.audit(tx, userId, 'email_verified', client);
      return this.createSession(tx, userId, client);
    });
  }

  // ---- login & sessions ------------------------------------------------------------------------

  async login(input: LoginInput, client: ClientInfo): Promise<AuthTokens> {
    // Keyed by the submitted email whether or not it exists, so the lockout reveals nothing.
    const failKey = `loginfail:${hashToken(input.email)}`;
    if (Number(await this.redis.get(failKey)) >= LOGIN_MAX_FAILURES) {
      throw new ApiError(
        429,
        'TOO_MANY_ATTEMPTS',
        'Too many failed sign-in attempts. Try again later or reset your password.',
      );
    }

    const identity = await this.prisma.authIdentity.findUnique({
      where: { provider_providerSubject: { provider: 'password', providerSubject: input.email } },
      include: { user: true },
    });
    this.dummyHash ??= hashPassword(newToken());
    const valid = await argon2.verify(
      identity?.passwordHash ?? (await this.dummyHash),
      input.password,
    );

    if (!identity || !valid) {
      await this.redis.multi().incr(failKey).expire(failKey, LOGIN_FAILURE_WINDOW_SEC, 'NX').exec();
      await this.audit(this.prisma, identity?.userId ?? null, 'login_failed', client);
      throw new ApiError(401, 'INVALID_CREDENTIALS', 'Email or password is incorrect');
    }
    await this.redis.del(failKey);

    // Only reachable with the correct password, so these do not leak account existence.
    const cancelling = canCancelDeletion(identity.user);
    if (identity.user.status !== 'active' && !cancelling)
      throw new ApiError(403, 'ACCOUNT_UNAVAILABLE', 'This account is not active');
    if (!identity.user.emailVerifiedAt)
      throw new ApiError(403, 'EMAIL_NOT_VERIFIED', 'Verify your email address first');

    const tokens = await this.prisma.$transaction(async (tx) => {
      // Signing in is how a user takes back their own deletion request.
      if (cancelling && !(await this.privacy.cancel(tx, identity.userId, 'user', client.ip)))
        throw new ApiError(403, 'ACCOUNT_UNAVAILABLE', 'This account is not active');
      await tx.user.update({ where: { id: identity.userId }, data: { lastLoginAt: new Date() } });
      await this.audit(tx, identity.userId, 'login', client);
      return this.createSession(tx, identity.userId, client);
    });
    if (cancelling && identity.user.email) this.mail.sendDeletionCancelled(identity.user.email);
    return tokens;
  }

  /** Rotates both tokens. Presenting an already-rotated refresh token revokes the session (likely theft). */
  async refresh(refreshToken: string, client: ClientInfo): Promise<AuthTokens> {
    const hash = hashToken(refreshToken);
    const now = new Date();
    const session = await this.prisma.session.findUnique({
      where: { refreshTokenHash: hash },
      include: { user: true },
    });

    if (!session) {
      // shortcut: only the immediately previous token is remembered; keep a token table if deeper reuse detection is needed.
      const reused = await this.prisma.session.findUnique({ where: { previousRefreshHash: hash } });
      if (reused && !reused.revokedAt) {
        await this.prisma.$transaction(async (tx) => {
          await tx.session.update({
            where: { id: reused.id },
            data: { revokedAt: now, revokeReason: 'refresh_reuse' },
          });
          await this.audit(tx, reused.userId, 'refresh_token_reuse', client);
        });
      }
      throw invalidRefresh();
    }
    if (
      session.revokedAt ||
      session.refreshExpiresAt <= now ||
      session.absoluteExpiresAt <= now ||
      session.user.status !== 'active'
    ) {
      throw invalidRefresh();
    }

    const access = newToken();
    const refresh = newToken();
    const accessExpiresAt = minDate(
      new Date(now.getTime() + ACCESS_TTL_MS),
      session.absoluteExpiresAt,
    );
    // Conditional update: two concurrent refreshes with the same token cannot both succeed.
    const { count } = await this.prisma.session.updateMany({
      where: { id: session.id, refreshTokenHash: hash, revokedAt: null },
      data: {
        accessTokenHash: hashToken(access),
        accessExpiresAt,
        refreshTokenHash: hashToken(refresh),
        previousRefreshHash: hash,
        refreshExpiresAt: minDate(
          new Date(now.getTime() + REFRESH_IDLE_MS),
          session.absoluteExpiresAt,
        ),
        lastUsedAt: now,
      },
    });
    if (count !== 1) throw invalidRefresh();
    return {
      accessToken: access,
      accessTokenExpiresIn: secondsUntil(accessExpiresAt, now),
      refreshToken: refresh,
    };
  }

  /** Called on every authenticated request: revocation and suspension apply immediately. */
  async authenticate(accessToken: string): Promise<AuthContext | null> {
    const session = await this.prisma.session.findUnique({
      where: { accessTokenHash: hashToken(accessToken) },
      select: {
        id: true,
        userId: true,
        revokedAt: true,
        accessExpiresAt: true,
        user: { select: { status: true } },
      },
    });
    if (
      !session ||
      session.revokedAt ||
      session.accessExpiresAt <= new Date() ||
      session.user.status !== 'active'
    ) {
      return null;
    }
    return { userId: session.userId, sessionId: session.id };
  }

  async logout(auth: AuthContext): Promise<void> {
    await this.prisma.session.updateMany({
      where: { id: auth.sessionId, revokedAt: null },
      data: { revokedAt: new Date(), revokeReason: 'logout' },
    });
  }

  listSessions(auth: AuthContext) {
    return this.prisma.session
      .findMany({
        where: { userId: auth.userId, revokedAt: null, refreshExpiresAt: { gt: new Date() } },
        select: { id: true, deviceLabel: true, createdAt: true, lastUsedAt: true },
        orderBy: { lastUsedAt: 'desc' },
      })
      .then((rows) => rows.map((s) => ({ ...s, current: s.id === auth.sessionId })));
  }

  async revokeSession(auth: AuthContext, sessionId: string, client: ClientInfo): Promise<void> {
    const { count } = await this.prisma.session.updateMany({
      where: { id: sessionId, userId: auth.userId, revokedAt: null },
      data: { revokedAt: new Date(), revokeReason: 'user_revoked' },
    });
    if (count === 0) throw new ApiError(404, 'NOT_FOUND', 'Session not found');
    await this.audit(this.prisma, auth.userId, 'session_revoked', client);
  }

  // ---- password reset --------------------------------------------------------------------------

  async requestPasswordReset(email: string): Promise<void> {
    const identity = await this.prisma.authIdentity.findUnique({
      where: { provider_providerSubject: { provider: 'password', providerSubject: email } },
      include: { user: true },
    });
    // A user who asked to delete their account can still reset, then sign in to cancel.
    if (!identity || (identity.user.status !== 'active' && !canCancelDeletion(identity.user)))
      return;
    const token = await this.prisma.$transaction((tx) =>
      this.issueEmailToken(tx, identity.userId, 'password_reset'),
    );
    this.mail.sendPasswordReset(email, token);
  }

  async confirmPasswordReset(
    token: string,
    newPassword: string,
    client: ClientInfo,
  ): Promise<void> {
    const passwordHash = await hashPassword(newPassword);
    const email = await this.prisma.$transaction(async (tx) => {
      const userId = await this.consumeEmailToken(tx, token, 'password_reset');
      const now = new Date();
      await tx.authIdentity.update({
        where: { userId_provider: { userId, provider: 'password' } },
        data: { passwordHash },
      });
      // The user just proved they control the mailbox.
      const user = await tx.user.update({ where: { id: userId }, data: { emailVerifiedAt: now } });
      await tx.session.updateMany({
        where: { userId, revokedAt: null },
        data: { revokedAt: now, revokeReason: 'password_reset' },
      });
      await this.audit(tx, userId, 'password_reset', client);
      return user.email;
    });
    if (email) await this.redis.del(`loginfail:${hashToken(email)}`);
  }

  // ---- helpers ---------------------------------------------------------------------------------

  private async createSession(tx: Tx, userId: string, client: ClientInfo): Promise<AuthTokens> {
    const now = Date.now();
    const access = newToken();
    const refresh = newToken();
    await tx.session.create({
      data: {
        userId,
        accessTokenHash: hashToken(access),
        accessExpiresAt: new Date(now + ACCESS_TTL_MS),
        refreshTokenHash: hashToken(refresh),
        refreshExpiresAt: new Date(now + REFRESH_IDLE_MS),
        absoluteExpiresAt: new Date(now + SESSION_ABSOLUTE_MS),
        deviceLabel: client.deviceLabel?.slice(0, 200),
      },
    });
    return {
      accessToken: access,
      accessTokenExpiresIn: ACCESS_TTL_MS / 1000,
      refreshToken: refresh,
    };
  }

  /** Invalidates any earlier unused token of the same purpose, then issues a new one. */
  private async issueEmailToken(
    tx: Tx,
    userId: string,
    purpose: EmailTokenPurpose,
  ): Promise<string> {
    const now = new Date();
    await tx.emailToken.updateMany({
      where: { userId, purpose, usedAt: null },
      data: { usedAt: now },
    });
    const token = newToken();
    await tx.emailToken.create({
      data: {
        userId,
        purpose,
        tokenHash: hashToken(token),
        expiresAt: new Date(now.getTime() + TOKEN_TTL_MS[purpose]),
      },
    });
    return token;
  }

  /** Single use: the conditional update means a token can be consumed once even under races. */
  private async consumeEmailToken(
    tx: Tx,
    token: string,
    purpose: EmailTokenPurpose,
  ): Promise<string> {
    const now = new Date();
    const row = await tx.emailToken.findUnique({ where: { tokenHash: hashToken(token) } });
    if (row?.purpose === purpose && !row.usedAt && row.expiresAt > now) {
      const { count } = await tx.emailToken.updateMany({
        where: { id: row.id, usedAt: null },
        data: { usedAt: now },
      });
      if (count === 1) return row.userId;
    }
    throw new ApiError(400, 'INVALID_TOKEN', 'This link is invalid or has expired');
  }

  private async audit(db: Tx, userId: string | null, type: string, client: ClientInfo) {
    await db.auditLog.create({ data: { userId, type, ip: client.ip?.slice(0, 64) } });
  }
}

const canCancelDeletion = (u: { status: string; deletionByAdmin: boolean }) =>
  u.status === 'pending_deletion' && !u.deletionByAdmin;

const invalidRefresh = () =>
  new ApiError(401, 'INVALID_REFRESH_TOKEN', 'Session expired. Please sign in again.');
const secondsUntil = (d: Date, now: Date) => Math.floor((d.getTime() - now.getTime()) / 1000);

function isUniqueViolation(err: unknown): boolean {
  return typeof err === 'object' && err !== null && 'code' in err && err.code === 'P2002';
}
