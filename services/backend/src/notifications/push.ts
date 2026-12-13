import { createSign } from 'node:crypto';
import { connect } from 'node:http2';
import type { Config } from '../config.js';

export interface PushMessage {
  title: string;
  body: string;
  commitmentId: string | null;
}
/** 'gone' means the token is dead (app removed): the device row is disabled. */
export type PushResult = 'sent' | 'gone' | 'failed';
export interface PushSender {
  send(platform: 'ios' | 'android', token: string, msg: PushMessage): Promise<PushResult>;
}
export const PUSH_SENDER = Symbol('PUSH_SENDER');

const b64url = (v: string | Buffer) => Buffer.from(v).toString('base64url');
function jwt(alg: 'ES256' | 'RS256', header: object, claims: object, pem: string) {
  const input = `${b64url(JSON.stringify({ alg, typ: 'JWT', ...header }))}.${b64url(JSON.stringify(claims))}`;
  const sig = createSign('SHA256')
    .update(input)
    .sign({ key: pem, ...(alg === 'ES256' && { dsaEncoding: 'ieee-p1363' as const }) });
  return `${input}.${b64url(sig)}`;
}

/**
 * Real APNs (HTTP/2, token auth) and FCM (HTTP v1). Each platform works only when its keys are
 * configured; otherwise sends to it are skipped, never faked.
 * UNVERIFIED: no keys were available when this was written.
 */
export class ProviderPushSender implements PushSender {
  private apnsToken?: { value: string; at: number };
  private fcmToken?: { value: string; until: number };

  constructor(private readonly config: Config) {}

  async send(platform: 'ios' | 'android', token: string, msg: PushMessage): Promise<PushResult> {
    try {
      return platform === 'ios' ? await this.apns(token, msg) : await this.fcm(token, msg);
    } catch {
      return 'failed';
    }
  }

  private apns(token: string, msg: PushMessage): Promise<PushResult> {
    const c = this.config;
    if (!c.APNS_KEY_ID || !c.APNS_TEAM_ID || !c.APNS_PRIVATE_KEY || !c.APNS_BUNDLE_ID)
      return Promise.resolve('failed');
    // Apple wants the provider token refreshed at most hourly and at least every 60 minutes.
    if (!this.apnsToken || Date.now() - this.apnsToken.at > 50 * 60_000) {
      const pem = c.APNS_PRIVATE_KEY.replaceAll('\\n', '\n');
      this.apnsToken = {
        value: jwt(
          'ES256',
          { kid: c.APNS_KEY_ID },
          { iss: c.APNS_TEAM_ID, iat: Math.floor(Date.now() / 1000) },
          pem,
        ),
        at: Date.now(),
      };
    }
    const host =
      c.APNS_ENV === 'production'
        ? 'https://api.push.apple.com'
        : 'https://api.sandbox.push.apple.com';
    const body = JSON.stringify({
      aps: { alert: { title: msg.title, body: msg.body }, sound: 'default' },
      commitmentId: msg.commitmentId,
    });
    return new Promise((resolve) => {
      const session = connect(host);
      session.on('error', () => resolve('failed'));
      const req = session.request({
        ':method': 'POST',
        ':path': `/3/device/${token}`,
        authorization: `bearer ${this.apnsToken!.value}`,
        'apns-topic': c.APNS_BUNDLE_ID!,
        'apns-push-type': 'alert',
        'content-type': 'application/json',
      });
      let status = 0;
      let reply = '';
      req.on('response', (h) => (status = Number(h[':status'])));
      req.on('data', (d: Buffer) => (reply += d.toString()));
      req.on('end', () => {
        session.close();
        if (status === 200) resolve('sent');
        else if (
          status === 410 ||
          reply.includes('BadDeviceToken') ||
          reply.includes('Unregistered')
        )
          resolve('gone');
        else resolve('failed');
      });
      req.on('error', () => resolve('failed'));
      req.end(body);
    });
  }

  private async fcm(token: string, msg: PushMessage): Promise<PushResult> {
    if (!this.config.FCM_SERVICE_ACCOUNT_JSON) return 'failed';
    const sa = JSON.parse(this.config.FCM_SERVICE_ACCOUNT_JSON) as {
      project_id: string;
      client_email: string;
      private_key: string;
    };
    if (!this.fcmToken || this.fcmToken.until < Date.now() + 60_000) {
      const now = Math.floor(Date.now() / 1000);
      const assertion = jwt(
        'RS256',
        {},
        {
          iss: sa.client_email,
          scope: 'https://www.googleapis.com/auth/firebase.messaging',
          aud: 'https://oauth2.googleapis.com/token',
          iat: now,
          exp: now + 3600,
        },
        sa.private_key,
      );
      const res = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
          assertion,
        }),
      });
      if (!res.ok) return 'failed';
      const t = (await res.json()) as { access_token: string; expires_in: number };
      this.fcmToken = { value: t.access_token, until: Date.now() + t.expires_in * 1000 };
    }
    const res = await fetch(
      `https://fcm.googleapis.com/v1/projects/${sa.project_id}/messages:send`,
      {
        method: 'POST',
        headers: {
          authorization: `Bearer ${this.fcmToken.value}`,
          'content-type': 'application/json',
        },
        body: JSON.stringify({
          message: {
            token,
            notification: { title: msg.title, body: msg.body },
            data: msg.commitmentId ? { commitmentId: msg.commitmentId } : {},
          },
        }),
      },
    );
    if (res.ok) return 'sent';
    return res.status === 404 || (await res.text()).includes('UNREGISTERED') ? 'gone' : 'failed';
  }
}
