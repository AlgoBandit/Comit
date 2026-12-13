import { randomUUID } from 'node:crypto';
import { Worker } from 'bullmq';
import { queueConnection } from '../src/ai/ai.service.js';
import { loadConfig } from '../src/config.js';
import { EVIDENCE_QUEUE, EvidenceService } from '../src/evidence/evidence.service.js';
import { NotificationsService } from '../src/notifications/notifications.service.js';
import type { PushMessage, PushSender } from '../src/notifications/push.js';
import { PrivacyService } from '../src/privacy/privacy.service.js';
import { tick } from '../src/worker.js';
import {
  api,
  app,
  inbox,
  newEmail,
  prisma,
  registeredAndVerified,
  tokenIn,
  useApp,
} from './harness.js';

type Body = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

/** Test-only stand-in for APNs/FCM (no keys exist here): records what would be sent. */
const pushed: { platform: string; token: string; msg: PushMessage }[] = [];
let pushResult: 'sent' | 'gone' = 'sent';
const recorder: PushSender = {
  send: (platform, token, msg) => {
    pushed.push({ platform, token, msg });
    return Promise.resolve(pushResult);
  },
};
useApp({ pushSender: recorder });

let worker: Worker;
beforeAll(() => {
  const evidence = app.get(EvidenceService);
  worker = new Worker(EVIDENCE_QUEUE, (job) => evidence.scan((job.data as { id: string }).id), {
    connection: queueConnection(loadConfig()),
  });
});
afterAll(() => worker.close());
beforeEach(() => {
  pushed.length = 0;
  pushResult = 'sent';
});

async function user(email = newEmail()) {
  const { tokens } = await registeredAndVerified(email);
  const me = (await api().get('/users/me', tokens.accessToken).expect(200)).body as Body;
  return { token: tokens.accessToken as string, id: me.id as string, email };
}
async function category(token: string) {
  return ((await api().get('/categories', token).expect(200)).body.items as Body[])[0]!
    .id as string;
}
async function person(token: string, name: string, email?: string) {
  return (
    await api()
      .post('/contacts', { displayName: name, ...(email && { email }) }, token)
      .expect(201)
  ).body as Body;
}
async function commitment(token: string, body: Body) {
  return (
    await api()
      .post('/commitments', { categoryId: await category(token), ...body }, token, {
        'Idempotency-Key': randomUUID(),
      })
      .expect(201)
  ).body as Body;
}
const tick_ = () =>
  tick(app.get(NotificationsService), app.get(EvidenceService), app.get(PrivacyService));

describe('sharing between two real accounts', () => {
  it('invite by email → preview → accept confirms; both see it; access levels hold', async () => {
    const owner = await user();
    const anna = await user();
    const contact = await person(owner.token, 'Anna', anna.email);
    const c = await commitment(owner.token, {
      title: 'Anna pays back the concert ticket',
      responsible: [{ contactId: contact.id }],
      beneficiaries: [{ self: true }],
      amount: { minor: 4550, currency: 'EUR' },
      deadline: { kind: 'date', date: '2030-01-15', tz: 'Europe/Berlin' },
      agreed: false,
    });
    expect(c).toMatchObject({ agreementState: 'draft', access: 'owner', shared: false });

    const inv = (
      await api()
        .post(
          `/commitments/${c.id}/invitations`,
          { contactId: contact.id, access: 'comment' },
          owner.token,
        )
        .expect(201)
    ).body as Body;
    expect(inv).toMatchObject({
      email: anna.email,
      contactName: 'Anna',
      status: 'pending',
      access: 'comment',
    });
    const [mail] = await inbox(anna.email, 2); // verification + invitation
    const invitationMail = (await inbox(anna.email, 2)).find((m) => m.subject.includes('shared'))!;
    expect(mail).toBeDefined();
    const token = tokenIn(invitationMail.text);
    expect(inv.link).toContain(token);
    expect((await api().get(`/commitments/${c.id}`, owner.token).expect(200)).body).toMatchObject({
      agreementState: 'awaiting_confirmation',
      shared: true,
    });

    // Not a member yet: the commitment itself stays hidden.
    await api().get(`/commitments/${c.id}`, anna.token).expect(404);
    const preview = (await api().get(`/invitations/${token}`, anna.token).expect(200)).body as Body;
    expect(preview).toMatchObject({
      status: 'pending',
      title: 'Anna pays back the concert ticket',
      direction: 'i_owe', // Anna is responsible: from her side she owes
      deadline: '2030-01-15',
      amount: { minor: 4550, currency: 'EUR' },
      commitmentId: null,
    });

    const accepted = (
      await api().post(`/invitations/${token}/accept`, undefined, anna.token).expect(200)
    ).body as Body;
    expect(accepted.commitmentId).toBe(c.id);
    // Single use.
    expect(
      (await api().post(`/invitations/${token}/accept`, undefined, anna.token).expect(410)).body
        .error.code,
    ).toBe('INVITATION_CLOSED');

    const seen = (await api().get(`/commitments/${c.id}`, anna.token).expect(200)).body as Body;
    expect(seen).toMatchObject({
      agreementState: 'confirmed',
      access: 'comment',
      sharedBy: 'Test User',
    });
    const shared = (await api().get('/shared-commitments', anna.token).expect(200)).body
      .items as Body[];
    expect(shared.map((s) => s.id)).toEqual([c.id]);

    // comment access: may comment, may not edit or do the work, may not touch owner-only things.
    await api()
      .post(`/commitments/${c.id}/comments`, { body: 'Paying Friday' }, anna.token)
      .expect(201);
    await api()
      .patch(`/commitments/${c.id}`, { version: seen.version, title: 'x' }, anna.token)
      .expect(403);
    await api()
      .post(
        `/commitments/${c.id}/transitions`,
        { action: 'complete', version: seen.version },
        anna.token,
      )
      .expect(403);
    await api().get(`/commitments/${c.id}/sharing`, anna.token).expect(403);
    await api().del(`/commitments/${c.id}`, anna.token).expect(403);

    // The owner was told, in the inbox.
    const ownerInbox = (await api().get('/notifications', owner.token).expect(200)).body as Body;
    expect(ownerInbox.items.map((n: Body) => n.body)).toEqual([
      'Test User commented: Paying Friday',
      'Test User accepted and confirmed it',
    ]);
    expect(ownerInbox.unread).toBe(2);

    // Owner upgrades Anna to edit by re-inviting is not a thing; edit is tested with a new member below.
    const sharing = (await api().get(`/commitments/${c.id}/sharing`, owner.token).expect(200))
      .body as Body;
    expect(sharing.members).toMatchObject([{ userId: anna.id, access: 'comment' }]);
    expect(sharing.invitations).toEqual([]);

    // Anna leaves; access is gone.
    await api().del(`/commitments/${c.id}/members/${anna.id}`, anna.token).expect(204);
    await api().get(`/commitments/${c.id}`, anna.token).expect(404);
  });

  it('editors can do the work but not change who is involved; owner can remove them', async () => {
    const owner = await user();
    const ben = await user();
    const contact = await person(owner.token, 'Ben');
    const c = await commitment(owner.token, {
      title: 'Ben delivers the chairs',
      responsible: [{ contactId: contact.id }],
      beneficiaries: [{ self: true }],
    });
    const inv = (
      await api()
        .post(`/commitments/${c.id}/invitations`, { access: 'edit' }, owner.token)
        .expect(201)
    ).body as Body;
    expect(inv.email).toBeNull(); // link only, shared through the app
    await api()
      .post(`/invitations/${tokenIn(inv.link)}/accept`, undefined, ben.token)
      .expect(200);

    const v = (await api().get(`/commitments/${c.id}`, ben.token).expect(200)).body
      .version as number;
    const started = (
      await api()
        .post(`/commitments/${c.id}/transitions`, { action: 'start', version: v }, ben.token)
        .expect(200)
    ).body as Body;
    const edited = (
      await api()
        .patch(
          `/commitments/${c.id}`,
          { version: started.version, title: 'Ben delivers 40 chairs' },
          ben.token,
        )
        .expect(200)
    ).body as Body;
    expect(edited.title).toBe('Ben delivers 40 chairs');
    // Sending the same parties and category is fine; changing them is the owner's.
    await api()
      .patch(
        `/commitments/${c.id}`,
        { version: edited.version, responsible: [{ self: true }], beneficiaries: [] },
        ben.token,
      )
      .expect(403);
    await api()
      .post(
        `/commitments/${c.id}/transitions`,
        { action: 'cancel', version: edited.version },
        ben.token,
      )
      .expect(403);
    const events = (await api().get(`/commitments/${c.id}/events`, owner.token).expect(200)).body
      .items as Body[];
    expect(events.map((e) => e.type)).toContain('invitation_accepted');

    await api().del(`/commitments/${c.id}/members/${ben.id}`, owner.token).expect(204);
    await api().get(`/commitments/${c.id}`, ben.token).expect(404);
  });

  it('rejects, revokes, own invitations, outsiders and the Free shared limit', async () => {
    const owner = await user();
    const other = await user();
    const outsider = await user();
    const c = await commitment(owner.token, {
      title: 'Shared thing',
      responsible: [{ self: true }],
    });
    const make = async (id = c.id) =>
      (await api().post(`/commitments/${id}/invitations`, {}, owner.token).expect(201))
        .body as Body;

    const own = await make();
    expect(
      (
        await api()
          .post(`/invitations/${tokenIn(own.link)}/accept`, undefined, owner.token)
          .expect(409)
      ).body.error.code,
    ).toBe('OWN_INVITATION');

    const declined = await make();
    await api()
      .post(`/invitations/${tokenIn(declined.link)}/reject`, undefined, other.token)
      .expect(204);
    expect(
      (
        await api()
          .get(`/invitations/${tokenIn(declined.link)}`, other.token)
          .expect(200)
      ).body.status,
    ).toBe('rejected');

    const revoked = await make();
    await api().del(`/commitments/${c.id}/invitations/${revoked.id}`, owner.token).expect(204);
    await api()
      .post(`/invitations/${tokenIn(revoked.link)}/accept`, undefined, other.token)
      .expect(410);
    await api()
      .get(`/invitations/${'A'.repeat(43)}`, other.token)
      .expect(404);
    await api().get('/invitations/short', other.token).expect(400);

    // Outsiders cannot invite, list sharing, or remove members on someone else's commitment.
    await api().post(`/commitments/${c.id}/invitations`, {}, outsider.token).expect(404);
    await api().get(`/commitments/${c.id}/sharing`, outsider.token).expect(404);
    await api().del(`/commitments/${c.id}/members/${other.id}`, outsider.token).expect(404);
    await api()
      .post(`/commitments/${c.id}/invitations`, { contactId: randomUUID() }, owner.token)
      .expect(400);

    // Free: 5 active shared commitments. `c` is one (a pending invitation counts).
    for (let i = 0; i < 4; i++) {
      const more = await commitment(owner.token, {
        title: `Shared ${i}`,
        responsible: [{ self: true }],
      });
      await make(more.id);
    }
    const sixth = await commitment(owner.token, {
      title: 'One too many',
      responsible: [{ self: true }],
    });
    expect(
      (await api().post(`/commitments/${sixth.id}/invitations`, {}, owner.token).expect(403)).body
        .error.code,
    ).toBe('PLAN_LIMIT_SHARED');
    await make(); // inviting again on an already shared commitment is fine
  });
});

describe('reminders and notifications', () => {
  it('schedules for owner and members, fires once, respects state and preferences, pushes and emails', async () => {
    const owner = await user();
    const member = await user();
    const c = await commitment(owner.token, {
      title: 'Pay rent',
      responsible: [{ self: true }],
      deadline: { kind: 'date', date: '2030-03-31', tz: 'Europe/Berlin' }, // Berlin is on summer time from 03-31
    });
    const inv = (
      await api()
        .post(`/commitments/${c.id}/invitations`, { access: 'view' }, owner.token)
        .expect(201)
    ).body as Body;
    await api()
      .post(`/invitations/${tokenIn(inv.link)}/accept`, undefined, member.token)
      .expect(200);

    const rows = await prisma.reminder.findMany({
      where: { commitmentId: c.id },
      orderBy: [{ userId: 'asc' }, { fireAt: 'asc' }],
    });
    expect(
      rows
        .map((r) => [r.userId === owner.id ? 'owner' : 'member', r.kind, r.fireAt.toISOString()])
        .sort(),
    ).toEqual(
      [
        ['member', 'heads_up', '2030-03-31T07:00:00.000Z'], // 09:00 CEST
        ['member', 'overdue', '2030-04-01T07:00:00.000Z'],
        ['owner', 'heads_up', '2030-03-31T07:00:00.000Z'],
        ['owner', 'overdue', '2030-04-01T07:00:00.000Z'],
      ].sort(),
    );

    // Owner: push on a registered phone and email on. Member: reminders off.
    await api()
      .put('/devices', { platform: 'ios', pushToken: 'a'.repeat(64) }, owner.token)
      .expect(204);
    await api().patch('/notifications/preferences', { email: true }, owner.token).expect(200);
    expect(
      (
        await api()
          .patch('/notifications/preferences', { reminders: false }, member.token)
          .expect(200)
      ).body,
    ).toEqual({
      reminders: false,
      changes: true,
      push: true,
      email: false,
    });

    const notifications = app.get(NotificationsService);
    await notifications.fireReminders(new Date('2030-03-31T07:00:01Z'));
    await notifications.fireReminders(new Date('2030-03-31T07:00:02Z')); // nothing twice
    await tick_();
    const ownerInbox = (await api().get('/notifications', owner.token).expect(200)).body
      .items as Body[];
    expect(ownerInbox.filter((n) => n.type === 'reminder_heads_up')).toMatchObject([
      { title: 'Pay rent', body: 'Due soon' },
    ]);
    const memberInbox = (await api().get('/notifications', member.token).expect(200)).body
      .items as Body[];
    expect(memberInbox.filter((n) => n.type.startsWith('reminder'))).toEqual([]);
    expect(pushed.filter((p) => p.msg.body === 'Due soon')).toMatchObject([
      { platform: 'ios', token: 'a'.repeat(64), msg: { title: 'Pay rent', commitmentId: c.id } },
    ]);
    expect((await inbox(owner.email, 2)).some((m) => m.subject === 'COMMIT: Pay rent')).toBe(true);

    // Done before the overdue time: nothing fires, and the schedule is gone.
    const v = (await api().get(`/commitments/${c.id}`, owner.token).expect(200)).body
      .version as number;
    await api()
      .post(`/commitments/${c.id}/transitions`, { action: 'complete', version: v }, owner.token)
      .expect(200);
    expect(await prisma.reminder.count({ where: { commitmentId: c.id, sentAt: null } })).toBe(0);

    // Reading.
    await api().post('/notifications/read', undefined, owner.token).expect(204);
    expect((await api().get('/notifications', owner.token).expect(200)).body.unread).toBe(0);
    await api().post(`/notifications/${randomUUID()}/read`, undefined, owner.token).expect(404);
  });

  it('a dead push token disables the device; tokens move to the newest account', async () => {
    const a = await user();
    const b = await user();
    const token = 'b'.repeat(64);
    await api().put('/devices', { platform: 'ios', pushToken: token }, a.token).expect(204);
    await api().put('/devices', { platform: 'ios', pushToken: token }, b.token).expect(204);
    expect(
      (await prisma.notificationDevice.findUniqueOrThrow({ where: { pushToken: token } })).userId,
    ).toBe(b.id);
    await prisma.notification.create({
      data: { userId: b.id, type: 'commitment_changed', title: 't', body: 'b' },
    });
    pushResult = 'gone';
    await tick_();
    expect(
      (await prisma.notificationDevice.findUniqueOrThrow({ where: { pushToken: token } }))
        .disabledAt,
    ).not.toBeNull();
    await api().put('/devices', { platform: 'ios', pushToken: 'bad token!' }, b.token).expect(400);
  });
});

// EICAR is the industry-standard harmless test string every scanner reports as malware.
const EICAR = 'X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*';
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
  'base64',
);

describe('evidence uploads (real S3 storage and ClamAV)', () => {
  async function upload(
    token: string,
    id: string,
    data: Buffer,
    mimeType: string,
    fileName = 'proof',
  ) {
    const created = (
      await api()
        .post(`/commitments/${id}/evidence`, { fileName, mimeType, sizeBytes: data.length }, token)
        .expect(201)
    ).body as Body;
    const put = await fetch(created.uploadUrl as string, {
      method: 'PUT',
      body: new Uint8Array(data),
      headers: { 'content-type': mimeType },
    });
    expect(put.ok).toBe(true);
    await api()
      .post(`/commitments/${id}/evidence/${created.id}/complete`, undefined, token)
      .expect(200);
    for (let i = 0; i < 100; i++) {
      const items = (await api().get(`/commitments/${id}/evidence`, token).expect(200)).body
        .items as Body[];
      const e = items.find((x) => x.id === created.id)!;
      if (e.status !== 'scanning') return e;
      await new Promise((r) => setTimeout(r, 100));
    }
    throw new Error('scan did not finish');
  }

  it('clean files can be opened; malware and disguised files are deleted; members follow access', async () => {
    const owner = await user();
    const viewer = await user();
    const c = await commitment(owner.token, {
      title: 'Proof needed',
      responsible: [{ self: true }],
    });

    const clean = await upload(owner.token, c.id, PNG, 'image/png', 'receipt.png');
    expect(clean).toMatchObject({
      status: 'clean',
      fileName: 'receipt.png',
      sizeBytes: PNG.length,
    });
    const { url } = (
      await api().get(`/commitments/${c.id}/evidence/${clean.id}/url`, owner.token).expect(200)
    ).body as Body;
    const got = await fetch(url as string);
    expect(Buffer.from(await got.arrayBuffer()).equals(PNG)).toBe(true);

    const virus = await upload(
      owner.token,
      c.id,
      Buffer.from(EICAR),
      'application/pdf',
      'invoice.pdf',
    );
    expect(virus.status).toBe('rejected');
    const disguised = await upload(owner.token, c.id, PNG, 'application/pdf', 'not-a.pdf');
    expect(disguised.status).toBe('rejected');
    const rejected = await prisma.commitmentEvidence.findMany({
      where: { commitmentId: c.id, status: 'rejected' },
      orderBy: { createdAt: 'asc' },
    });
    expect(rejected.map((r) => r.rejectReason)).toEqual(['malware', 'type_mismatch']);
    await api().get(`/commitments/${c.id}/evidence/${disguised.id}/url`, owner.token).expect(409);
    const ownerInbox = (await api().get('/notifications', owner.token).expect(200)).body
      .items as Body[];
    expect(ownerInbox.find((n) => n.title === 'invoice.pdf')?.body).toContain('malware');

    // A view-only member can see and open clean files but not upload or delete.
    const inv = (
      await api()
        .post(`/commitments/${c.id}/invitations`, { access: 'view' }, owner.token)
        .expect(201)
    ).body as Body;
    await api()
      .post(`/invitations/${tokenIn(inv.link)}/accept`, undefined, viewer.token)
      .expect(200);
    await api().get(`/commitments/${c.id}/evidence/${clean.id}/url`, viewer.token).expect(200);
    await api()
      .post(
        `/commitments/${c.id}/evidence`,
        { fileName: 'x', mimeType: 'image/png', sizeBytes: 10 },
        viewer.token,
      )
      .expect(403);
    await api().del(`/commitments/${c.id}/evidence/${clean.id}`, viewer.token).expect(403);

    // Deleting the commitment removes its files from storage.
    const key = (await prisma.commitmentEvidence.findUniqueOrThrow({ where: { id: clean.id } }))
      .objectKey;
    await api().del(`/commitments/${c.id}`, owner.token).expect(204);
    expect(await prisma.commitmentEvidence.count({ where: { objectKey: key } })).toBe(0);
    expect((await fetch(url as string)).status).toBe(404);
  });

  it('checks size, type, missing uploads, storage limit and outsiders', async () => {
    const owner = await user();
    const outsider = await user();
    const c = await commitment(owner.token, { title: 'Files', responsible: [{ self: true }] });
    const base = `/commitments/${c.id}/evidence`;
    await api()
      .post(
        base,
        { fileName: 'a.exe', mimeType: 'application/x-msdownload', sizeBytes: 10 },
        owner.token,
      )
      .expect(400);
    await api()
      .post(
        base,
        { fileName: 'big.pdf', mimeType: 'application/pdf', sizeBytes: 10 * 1024 ** 2 + 1 },
        owner.token,
      )
      .expect(400);
    const pending = (
      await api()
        .post(
          base,
          { fileName: 'p.png', mimeType: 'image/png', sizeBytes: PNG.length },
          owner.token,
        )
        .expect(201)
    ).body as Body;
    expect(
      (await api().post(`${base}/${pending.id}/complete`, undefined, owner.token).expect(409)).body
        .error.code,
    ).toBe('UPLOAD_MISSING');
    await api().get(base, outsider.token).expect(404);
    await api()
      .post(base, { fileName: 'p.png', mimeType: 'image/png', sizeBytes: 5 }, outsider.token)
      .expect(404);

    // A declared size that doesn't match the upload is rejected.
    const short = await upload(owner.token, c.id, PNG, 'image/png').catch(() => null);
    expect(short?.status).toBe('clean');
    const lying = (
      await api()
        .post(
          base,
          { fileName: 'l.png', mimeType: 'image/png', sizeBytes: PNG.length + 5 },
          owner.token,
        )
        .expect(201)
    ).body as Body;
    await fetch(lying.uploadUrl as string, {
      method: 'PUT',
      body: new Uint8Array(PNG),
      headers: { 'content-type': 'image/png' },
    });
    await api().post(`${base}/${lying.id}/complete`, undefined, owner.token).expect(200);
    for (
      let i = 0;
      i < 100 &&
      (await prisma.commitmentEvidence.findUniqueOrThrow({ where: { id: lying.id } })).status ===
        'scanning';
      i++
    )
      await new Promise((r) => setTimeout(r, 100));
    expect(
      (await prisma.commitmentEvidence.findUniqueOrThrow({ where: { id: lying.id } })).rejectReason,
    ).toBe('size_mismatch');

    // Free storage: 100 MB across the owner's commitments.
    await prisma.commitmentEvidence.create({
      data: {
        commitmentId: c.id,
        uploadedBy: owner.id,
        objectKey: `test/${randomUUID()}`,
        fileName: 'f',
        mimeType: 'image/png',
        sizeBytes: 10_000_000,
        status: 'clean',
      },
    });
    await prisma.$executeRaw`UPDATE commitment_evidence SET size_bytes = 10485760 WHERE commitment_id = ${c.id}::uuid AND file_name = 'f'`;
    for (let i = 0; i < 9; i++)
      await prisma.commitmentEvidence.create({
        data: {
          commitmentId: c.id,
          uploadedBy: owner.id,
          objectKey: `test/${randomUUID()}`,
          fileName: 'g',
          mimeType: 'image/png',
          sizeBytes: 10_485_760,
          status: 'clean',
        },
      });
    expect(
      (
        await api()
          .post(
            base,
            { fileName: 'x.png', mimeType: 'image/png', sizeBytes: 1_000_000 },
            owner.token,
          )
          .expect(403)
      ).body.error.code,
    ).toBe('PLAN_LIMIT_STORAGE');

    // Abandoned uploads are swept after an hour.
    await prisma.commitmentEvidence.update({
      where: { id: pending.id },
      data: { createdAt: new Date(Date.now() - 2 * 3_600_000) },
    });
    await tick_();
    expect(await prisma.commitmentEvidence.count({ where: { id: pending.id } })).toBe(0);
  });
});
