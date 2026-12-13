import { randomUUID } from 'node:crypto';
import { Readable } from 'node:stream';
import { inflateRawSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { AdminService } from '../src/admin/admin.service.js';
import type { RevenueCatClient } from '../src/billing/revenuecat.js';
import { Storage } from '../src/evidence/storage.js';
import { PrivacyService } from '../src/privacy/privacy.service.js';
import {
  api,
  app,
  inbox,
  newEmail,
  PASSWORD,
  prisma,
  registeredAndVerified,
  tokenIn,
  useApp,
} from './harness.js';

type Body = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

/** Test-only stand-in for RevenueCat (no account exists here): records customer deletions. */
const rcDeleted: string[] = [];
const revenueCat: RevenueCatClient = {
  subscriber: () => Promise.resolve({ entitlements: {}, subscriptions: {} }),
  deleteSubscriber: (id) => {
    rcDeleted.push(id);
    return Promise.resolve();
  },
};
useApp({ revenueCat });

const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
  'base64',
);

async function user(email = newEmail()) {
  const { tokens } = await registeredAndVerified(email);
  const me = (await api().get('/users/me', tokens.accessToken).expect(200)).body as Body;
  return { token: tokens.accessToken as string, id: me.id as string, email };
}
async function commitment(token: string, title: string) {
  const categoryId = ((await api().get('/categories', token).expect(200)).body.items as Body[])[0]!
    .id as string;
  return (
    await api()
      .post('/commitments', { categoryId, title, responsible: [{ self: true }] }, token, {
        'Idempotency-Key': randomUUID(),
      })
      .expect(201)
  ).body as Body;
}
/** Owner shares `c` with `member` (comment access) through a real invitation. */
async function share(owner: { token: string }, member: { token: string }, c: Body) {
  const inv = (
    await api()
      .post(`/commitments/${c.id}/invitations`, { access: 'comment' }, owner.token)
      .expect(201)
  ).body as Body;
  const token = /token=([A-Za-z0-9_-]+)/.exec(inv.link as string)![1]!;
  await api().post(`/invitations/${token}/accept`, undefined, member.token).expect(200);
}
/** A clean proof file stored in real S3, as the scanner would leave it. */
async function proof(commitmentId: string, uploadedBy: string, fileName = 'receipt.png') {
  const objectKey = `evidence/${commitmentId}/${randomUUID()}.png`;
  await app.get(Storage).put(objectKey, Readable.from(PNG), 'image/png');
  return prisma.commitmentEvidence.create({
    data: {
      commitmentId,
      uploadedBy,
      objectKey,
      fileName,
      mimeType: 'image/png',
      sizeBytes: PNG.length,
      status: 'clean',
    },
  });
}
const signIn = (email: string) => api().post('/auth/login', { email, password: PASSWORD });

describe('account deletion', () => {
  it('needs the password; then signs out everywhere, closes invitations, warns members', async () => {
    const owner = await user();
    const member = await user();
    const c = await commitment(owner.token, 'Shared plan');
    await share(owner, member, c);
    const open = await api()
      .post(`/commitments/${c.id}/invitations`, { access: 'view' }, owner.token)
      .expect(201);

    await api().post('/users/me/delete', { password: 'wrong password' }, owner.token).expect(403);
    const res = await api()
      .post('/users/me/delete', { password: PASSWORD }, owner.token)
      .expect(202);
    const days = (Date.parse(res.body.scheduledFor as string) - Date.now()) / 86_400_000;
    expect(days).toBeGreaterThan(29.9);
    expect(days).toBeLessThanOrEqual(30);

    await api().get('/users/me', owner.token).expect(401); // session revoked
    expect(await prisma.user.findUnique({ where: { id: owner.id } })).toMatchObject({
      status: 'pending_deletion',
      deletionByAdmin: false,
    });
    const inv = await prisma.invitation.findUnique({ where: { id: open.body.id as string } });
    expect(inv!.revokedAt).not.toBeNull();
    const note = await prisma.notification.findFirst({
      where: { userId: member.id, type: 'owner_deleting' },
    });
    expect(note).toMatchObject({ commitmentId: c.id });
    expect(note!.body).toContain('Shared plan');
    // The member still has it during the grace period, so they can save what they need.
    await api().get(`/commitments/${c.id}`, member.token).expect(200);
    const mails = await inbox(owner.email, 2);
    expect(mails.some((m) => m.subject.includes('will be deleted'))).toBe(true);
    // Asking twice is a conflict, not a second schedule (no session left, so check the service).
    await expect(app.get(PrivacyService).schedule(owner.id, false)).rejects.toMatchObject({
      status: 409,
    });
  });

  it('signing in again cancels a deletion the user started; reset works meanwhile', async () => {
    const u = await user();
    await api().post('/users/me/delete', { password: PASSWORD }, u.token).expect(202);
    // Forgot the password? A reset link is still sent.
    await api().post('/auth/password-reset/request', { email: u.email }).expect(202);
    const reset = (await inbox(u.email, 3)).find((m) => m.subject.includes('Reset'));
    expect(tokenIn(reset!.text)).not.toBe('');

    const res = await signIn(u.email).expect(200);
    await api()
      .get('/users/me', res.body.accessToken as string)
      .expect(200);
    expect(await prisma.user.findUnique({ where: { id: u.id } })).toMatchObject({
      status: 'active',
      deletionScheduledAt: null,
    });
    const audit = await prisma.auditLog.findFirst({
      where: { userId: u.id, type: 'deletion_cancelled' },
    });
    expect(audit).not.toBeNull();
  });

  it('a deletion an admin started is not cancelled by signing in; an admin restore cancels it', async () => {
    const u = await user();
    await app.get(PrivacyService).schedule(u.id, true);
    await api().get('/users/me', u.token).expect(401);
    const refused = await signIn(u.email).expect(403);
    expect(refused.body.error.code).toBe('ACCOUNT_UNAVAILABLE');
    const detail = await app.get(AdminService).user(u.id);
    expect(detail).toMatchObject({ status: 'pending_deletion', deletionByAdmin: true });
    expect(detail.deletionScheduledAt).toBeInstanceOf(Date);

    await app.get(AdminService).restore(u.id);
    await signIn(u.email).expect(200);
  });

  it('after the grace period: files, account and owned data are gone; others keep theirs', async () => {
    const leaving = await user();
    const friend = await user();
    const own = await commitment(leaving.token, 'Leaving user owns this');
    const theirs = await commitment(friend.token, 'Friend owns this');
    await share(leaving, friend, own);
    await share(friend, leaving, theirs);
    const ownFile = await proof(own.id as string, leaving.id);
    const fileOnTheirs = await proof(theirs.id as string, leaving.id, 'my-proof.png');
    await api()
      .post(`/commitments/${theirs.id}/comments`, { body: 'I will bring it' }, leaving.token)
      .expect(201);

    await api().post('/users/me/delete', { password: PASSWORD }, leaving.token).expect(202);
    const privacy = app.get(PrivacyService);
    await privacy.purgeDue(); // not due yet
    expect(await prisma.user.count({ where: { id: leaving.id } })).toBe(1);

    await prisma.user.update({
      where: { id: leaving.id },
      data: { deletionScheduledAt: new Date(Date.now() - 1000) },
    });
    rcDeleted.length = 0;
    await privacy.purgeDue();

    expect(await prisma.user.count({ where: { id: leaving.id } })).toBe(0);
    expect(await prisma.commitment.count({ where: { id: own.id as string } })).toBe(0);
    const storage = app.get(Storage);
    expect(await storage.size(ownFile.objectKey)).toBeNull();
    expect(await storage.size(fileOnTheirs.objectKey)).toBeNull();
    expect(rcDeleted).toEqual([leaving.id]);
    // The friend loses the leaving user's commitment but keeps their own, with its history.
    await api().get(`/commitments/${own.id}`, friend.token).expect(404);
    await api().get(`/commitments/${theirs.id}`, friend.token).expect(200);
    const comments = (await api().get(`/commitments/${theirs.id}/comments`, friend.token))
      .body as Body;
    expect((comments.items as Body[]).map((x) => x.body)).toContain('I will bring it');
    const audit = await prisma.auditLog.findFirst({
      where: { type: 'account_deleted', userId: null },
      orderBy: { createdAt: 'desc' },
    });
    expect(audit!.metadata).toMatchObject({ userId: leaving.id, files: 2 });
    const mails = await inbox(leaving.email, 3);
    expect(mails.some((m) => m.subject.includes('was deleted'))).toBe(true);
  });
});

describe('data export', () => {
  /** Reads one entry of a ZIP that yazl wrote (stored or deflated). Enough for these tests. */
  function entry(zip: Buffer, name: string): Buffer | null {
    for (let i = 0; i + 30 < zip.length;) {
      if (zip.readUInt32LE(i) !== 0x04034b50) return null;
      const method = zip.readUInt16LE(i + 8);
      const flags = zip.readUInt16LE(i + 6);
      const size = zip.readUInt32LE(i + 18);
      const nameLen = zip.readUInt16LE(i + 26);
      const extraLen = zip.readUInt16LE(i + 28);
      const n = zip.subarray(i + 30, i + 30 + nameLen).toString();
      const start = i + 30 + nameLen + extraLen;
      if (flags & 8) {
        // Streamed entry: size is in the data descriptor; only the requested stored file matters.
        if (n === name) return zip.subarray(start, start + PNG.length);
        const next = zip.indexOf(Buffer.from([0x50, 0x4b, 0x07, 0x08]), start);
        i = next + 16;
        continue;
      }
      const data = zip.subarray(start, start + size);
      if (n === name) return method === 8 ? inflateRawSync(data) : data;
      i = start + size;
    }
    return null;
  }

  it('builds a ZIP of my data and files, without secrets; one per day; expires', async () => {
    const me = await user();
    const other = await user();
    const c = await commitment(me.token, 'Export me');
    const file = await proof(c.id as string, me.id, 'proof.png');
    await api()
      .post(
        '/support/tickets',
        { subject: 'Hello there', category: 'other', message: 'Hi' },
        me.token,
      )
      .expect(201);
    await api()
      .put(
        '/devices',
        { platform: 'ios', pushToken: 'secret-push-token-1-abcdefghijklmnopqrstuvwxyz' },
        me.token,
      )
      .expect(204);

    expect((await api().get('/users/me/export', me.token).expect(200)).body).toEqual({
      export: null,
    });
    const created = (await api().post('/users/me/export', undefined, me.token).expect(202))
      .body as Body;
    expect(created).toMatchObject({ status: 'queued', expiresAt: null });
    const again = await api().post('/users/me/export', undefined, me.token).expect(429);
    expect(again.body.error.code).toBe('EXPORT_LIMIT');

    const privacy = app.get(PrivacyService);
    await privacy.buildExport(created.id as string, true);
    const latest = (await api().get('/users/me/export', me.token).expect(200)).body.export as Body;
    expect(latest).toMatchObject({ id: created.id, status: 'ready' });
    expect(latest.sizeBytes).toBeGreaterThan(0);
    expect(
      await prisma.notification.count({ where: { userId: me.id, type: 'export_ready' } }),
    ).toBe(1);

    // Only the owner gets a link.
    await api().get(`/users/me/export/${created.id}/download`, other.token).expect(404);
    const { url } = (
      await api().get(`/users/me/export/${created.id}/download`, me.token).expect(200)
    ).body as { url: string };
    const zip = Buffer.from(await (await fetch(url)).arrayBuffer());
    expect(zip.length).toBe(latest.sizeBytes);

    const json = entry(zip, 'data.json')!.toString();
    const data = JSON.parse(json) as Body;
    expect(data.email).toBe(me.email);
    expect((data.commitments as Body[]).map((x) => x.title)).toContain('Export me');
    expect((data.supportTickets as Body[])[0]).toMatchObject({ subject: 'Hello there' });
    expect(json).not.toContain('$argon2'); // no password hash
    expect(json).not.toContain('secret-push-token-1');
    expect(json).not.toMatch(/tokenHash|passwordHash|objectKey/);
    expect(entry(zip, `files/${c.id}/${file.id}-proof.png`)).toEqual(PNG);
    expect(entry(zip, 'README.txt')).not.toBeNull();

    // After the download window the file is deleted and the link stops working.
    await prisma.dataExport.update({
      where: { id: created.id as string },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    const key = (await prisma.dataExport.findUnique({ where: { id: created.id as string } }))!
      .objectKey!;
    await privacy.expireExports();
    expect(await app.get(Storage).size(key)).toBeNull();
    await api().get(`/users/me/export/${created.id}/download`, me.token).expect(404);
    expect((await api().get('/users/me/export', me.token)).body.export.status).toBe('expired');
  });
});

describe('retention', () => {
  it('deletes old sessions, capture jobs, notifications and security events, keeps recent ones', async () => {
    const u = await user();
    const old = new Date(Date.now() - 400 * 86_400_000 - 1000);
    const recent = new Date(Date.now() - 86_400_000);
    await prisma.session.updateMany({
      where: { userId: u.id },
      data: { revokedAt: new Date(Date.now() - 31 * 86_400_000) },
    });
    await prisma.notification.createMany({
      data: [
        { userId: u.id, type: 'support_reply', title: 'old', body: 'x', createdAt: old },
        { userId: u.id, type: 'support_reply', title: 'new', body: 'x', createdAt: recent },
      ],
    });
    await prisma.captureJob.create({
      data: { ownerUserId: u.id, status: 'succeeded', source: 'ai_text', finishedAt: old },
    });
    await prisma.auditLog.create({ data: { userId: u.id, type: 'login', createdAt: old } });

    await app.get(PrivacyService).sweepRetention();

    expect(await prisma.session.count({ where: { userId: u.id } })).toBe(0);
    const titles = (await prisma.notification.findMany({ where: { userId: u.id } })).map(
      (n) => n.title,
    );
    expect(titles).toEqual(['new']);
    expect(await prisma.captureJob.count({ where: { ownerUserId: u.id } })).toBe(0);
    const events = await prisma.auditLog.findMany({ where: { userId: u.id } });
    expect(events.length).toBeGreaterThan(0); // register, email_verified, login: recent
    expect(events.every((e) => e.createdAt > old)).toBe(true);
  });
});
