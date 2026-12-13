import { Inject, Injectable, Logger } from '@nestjs/common';
import { createTransport, type Transporter } from 'nodemailer';
import { CONFIG, type Config } from '../config.js';

/** SMTP works with Mailpit locally and with SES/Postmark SMTP in production. */
@Injectable()
export class MailService {
  private readonly transport: Transporter;
  private readonly logger = new Logger(MailService.name);

  constructor(@Inject(CONFIG) private readonly config: Config) {
    this.transport = createTransport(config.SMTP_URL);
  }

  link(path: string, token: string) {
    return `${this.config.APP_LINK_BASE_URL}${path}?token=${encodeURIComponent(token)}`;
  }

  /**
   * Sent without awaiting, so registered and unknown emails take the same time to answer
   * (no account enumeration). Failures are logged; the user can request a resend.
   * shortcut: no retry; move to the BullMQ worker with retries when the worker exists (Phase 5).
   */
  private send(to: string, subject: string, text: string, kind: string) {
    this.transport
      .sendMail({ from: this.config.EMAIL_FROM, to, subject, text })
      .catch((err: unknown) => this.logger.error({ err, kind }, 'Email delivery failed'));
  }

  sendVerification(to: string, token: string) {
    this.send(
      to,
      'Verify your COMMIT email',
      `Confirm your email address to finish creating your COMMIT account:\n\n${this.link('verify-email', token)}\n\nThis link expires in 24 hours. If you did not sign up, ignore this email.`,
      'verify_email',
    );
  }

  sendAlreadyRegistered(to: string) {
    this.send(
      to,
      'COMMIT sign-up attempt',
      'Someone tried to create a COMMIT account with this email address, but you already have one. If this was you, sign in or reset your password. If not, you can ignore this email.',
      'already_registered',
    );
  }

  sendPasswordReset(to: string, token: string) {
    this.send(
      to,
      'Reset your COMMIT password',
      `Use this link to choose a new password:\n\n${this.link('reset-password', token)}\n\nThis link expires in 1 hour and signs you out on all devices. If you did not ask for this, ignore this email.`,
      'password_reset',
    );
  }

  sendInvitation(to: string, inviter: string, title: string, link: string) {
    this.send(
      to,
      `${inviter} shared a commitment with you on COMMIT`,
      `${inviter} wants to keep track of this together:\n\n"${title}"\n\nOpen the invitation in the COMMIT app (you will be asked to sign in):\n\n${link}\n\nThe link works once and expires in 14 days. If you don't know ${inviter}, ignore this email.`,
      'invitation',
    );
  }

  /** Awaited by the worker, which retries failed deliveries on its next tick. */
  sendNotification(to: string, title: string, body: string) {
    return this.transport.sendMail({
      from: this.config.EMAIL_FROM,
      to,
      subject: `COMMIT: ${title}`,
      text: `${body}\n\nOpen COMMIT to see it. You can turn these emails off in Profile → Notifications.`,
    });
  }

  /** Awaited: the CLI and the invite call report a failed send instead of losing the link. */
  sendAdminSetup(to: string, name: string, link: string) {
    return this.transport.sendMail({
      from: this.config.EMAIL_FROM,
      to,
      subject: 'Set up your COMMIT admin account',
      text: `Hi ${name},\n\nYou were given access to the COMMIT admin console. Open this link to choose a password and connect an authenticator app:\n\n${link}\n\nThe link works once and expires in 48 hours. If you did not expect this, ignore this email and tell the COMMIT team.`,
    });
  }
}
