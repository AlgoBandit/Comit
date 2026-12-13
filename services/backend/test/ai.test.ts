import { randomUUID } from 'node:crypto';
import type { Extraction } from '@commit/core';
import { Worker } from 'bullmq';
import type { AiProvider, AssistantTool, ChatMessage } from '../src/ai/ai.provider.js';
import { AiService, CAPTURE_QUEUE, queueConnection } from '../src/ai/ai.service.js';
import { loadConfig } from '../src/config.js';
import { api, app, prisma, registeredAndVerified, useApp } from './harness.js';

type Body = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

/** Test-only stand-in for the AI vendor. Each test scripts what it returns. */
const script: {
  extract: (text: string) => Promise<Extraction>;
  chat: (messages: ChatMessage[], tools: AssistantTool[]) => Promise<string>;
} = { extract: () => Promise.resolve({ suggestions: [] }), chat: () => Promise.resolve('') };
const standIn: AiProvider = {
  extract: (text) => script.extract(text),
  chat: (_system, messages, tools) => script.chat(messages, tools),
};

useApp({ aiProvider: standIn });

let worker: Worker;
beforeAll(() => {
  // The real queue and a real worker, as in production, in this process.
  const ai = app.get(AiService);
  worker = new Worker(CAPTURE_QUEUE, (job) => ai.processCapture((job.data as { id: string }).id), {
    connection: queueConnection(loadConfig()),
  });
});
afterAll(() => worker.close());

async function user() {
  const { tokens } = await registeredAndVerified();
  const me = (await api().get('/users/me', tokens.accessToken).expect(200)).body as Body;
  return { token: tokens.accessToken as string, id: me.id as string };
}
const capture = (token: string, text: string, key: string = randomUUID()) =>
  api().post('/capture', { text, source: 'ai_text' }, token, { 'Idempotency-Key': key });
async function finished(token: string, id: string): Promise<Body> {
  for (let i = 0; i < 100; i++) {
    const job = (await api().get(`/capture/${id}`, token).expect(200)).body as Body;
    if (job.status === 'succeeded' || job.status === 'failed') return job;
    await new Promise((r) => setTimeout(r, 50));
  }
  throw new Error('capture job did not finish');
}
const used = async (token: string) =>
  ((await api().get('/ai/usage', token).expect(200)).body as Body).used as number;

const TEXT =
  'Lunch with Ben. He promised to send me the 120 EUR deposit by 2030-01-15. I need to call mum.';

describe('capture', () => {
  it('queues the text, the worker extracts, ungrounded suggestions are rejected, and the text is deleted', async () => {
    const { token } = await user();
    script.extract = () =>
      Promise.resolve({
        suggestions: [
          {
            title: 'Ben sends the deposit',
            details: null,
            direction: 'they_owe',
            personName: 'Ben',
            deadlineDate: '2030-01-15',
            deadlineTime: null,
            amountMinor: 12000,
            currency: 'EUR',
            categoryKey: 'financial',
            quote: 'He promised to send me the 120 EUR deposit',
          },
          {
            title: 'Ben pays for lunch', // invented: not in the text
            details: null,
            direction: 'they_owe',
            personName: 'Ben',
            deadlineDate: null,
            deadlineTime: null,
            amountMinor: null,
            currency: null,
            categoryKey: 'personal',
            quote: 'Ben will pay for lunch',
          },
        ],
      });
    const queued = (await capture(token, TEXT).expect(202)).body as Body;
    expect(queued).toMatchObject({ status: 'queued', suggestions: [] });
    const job = await finished(token, queued.id);
    expect(job).toMatchObject({
      status: 'succeeded',
      rejected: 1,
      suggestions: [
        {
          title: 'Ben sends the deposit',
          amount: { minor: 12000, currency: 'EUR' },
          deadlineDate: '2030-01-15',
        },
      ],
    });
    const row = await prisma.captureJob.findUniqueOrThrow({ where: { id: queued.id } });
    expect(row.inputText).toBeNull();
    expect(await used(token)).toBe(1);
  });

  it('gives the operation back when the AI fails', async () => {
    const { token } = await user();
    script.extract = () => Promise.reject(new Error('vendor down'));
    const queued = (await capture(token, TEXT).expect(202)).body as Body;
    expect(await finished(token, queued.id)).toMatchObject({
      status: 'failed',
      errorCode: 'AI_FAILED',
      suggestions: [],
    });
    expect(await used(token)).toBe(0);
  });

  it('replays an idempotent retry without charging twice', async () => {
    const { token } = await user();
    script.extract = () => Promise.resolve({ suggestions: [] });
    const key = randomUUID();
    const first = (await capture(token, TEXT, key).expect(202)).body as Body;
    const again = (await capture(token, TEXT, key).expect(202)).body as Body;
    expect(again.id).toBe(first.id);
    await finished(token, first.id);
    expect(await used(token)).toBe(1);
    await api().post('/capture', { text: TEXT, source: 'ai_text' }, token).expect(400);
    await capture(token, 'hi').expect(400);
  });

  it('enforces the monthly limit, also under parallel requests', async () => {
    const { token, id } = await user();
    script.extract = () => Promise.resolve({ suggestions: [] });
    const period = new Date().toISOString().slice(0, 7);
    await prisma.aiUsage.create({ data: { userId: id, period, ops: 18 } });
    const results = await Promise.all([1, 2, 3, 4, 5].map(() => capture(token, TEXT)));
    expect(results.filter((r) => r.status === 202)).toHaveLength(2);
    const refused = results.filter((r) => r.status === 403);
    expect(refused).toHaveLength(3);
    expect(refused[0]!.body.error.code).toBe('PLAN_LIMIT_AI_OPS');
    expect(await used(token)).toBe(20);
  });

  it("never shows one user's capture job to another", async () => {
    const owner = await user();
    const other = await user();
    script.extract = () => Promise.resolve({ suggestions: [] });
    const job = (await capture(owner.token, TEXT).expect(202)).body as Body;
    expect((await api().get(`/capture/${job.id}`, other.token).expect(404)).body.error.code).toBe(
      'NOT_FOUND',
    );
    await api().get('/capture/not-a-uuid', other.token).expect(404);
  });

  it('saves a reviewed suggestion through the normal create path, marked with its source', async () => {
    const { token } = await user();
    const cats = (await api().get('/categories', token).expect(200)).body.items as Body[];
    const res = await api()
      .post(
        '/commitments',
        {
          title: 'Call mum',
          categoryId: cats[0]!.id,
          responsible: [{ self: true }],
          source: 'ai_text',
        },
        token,
        { 'Idempotency-Key': randomUUID() },
      )
      .expect(201);
    expect(res.body.source).toBe('ai_text');
  });
});

describe('assistant', () => {
  it("answers from the user's own data only, through read-only tools", async () => {
    const owner = await user();
    const other = await user();
    const cats = (await api().get('/categories', owner.token).expect(200)).body.items as Body[];
    const make = (token: string, title: string) =>
      api()
        .post(
          '/commitments',
          { title, categoryId: cats[0]!.id, responsible: [{ self: true }] },
          token,
          {
            'Idempotency-Key': randomUUID(),
          },
        )
        .expect(201);
    await make(owner.token, 'Water the plants');
    const secret = (await make(other.token, 'Secret plan')).body as Body;

    let seenMessages: ChatMessage[] = [];
    script.chat = async (messages, tools) => {
      seenMessages = messages;
      const run = (name: string, args: unknown) => tools.find((t) => t.name === name)!.run(args);
      const listed = await run('list_commitments', {
        status: 'all',
        deadline: null,
        direction: null,
        q: null,
      });
      const stolen = await run('get_commitment', { id: secret.id }).catch(() => 'refused');
      const overview = await run('get_overview', {});
      return JSON.stringify({ listed, stolen, overview });
    };
    const res = await api()
      .post(
        '/assistant',
        { messages: [{ role: 'user', content: 'What do I have to do?' }] },
        owner.token,
      )
      .expect(200);
    const reply = JSON.parse(res.body.reply as string) as Body;
    expect(reply.listed.map((c: Body) => c.title)).toEqual(['Water the plants']);
    expect(reply.stolen).toBe('refused');
    expect(reply.overview.counts.active).toBe(1);
    expect(res.body.reply).not.toContain('Secret plan');
    expect(seenMessages).toEqual([{ role: 'user', content: 'What do I have to do?' }]);
    expect(await used(owner.token)).toBe(1);
  });

  it('offers no tool that can change data', async () => {
    const { token } = await user();
    let names: string[] = [];
    script.chat = (_m, tools) => {
      names = tools.map((t) => t.name);
      return Promise.resolve('ok');
    };
    await api()
      .post('/assistant', { messages: [{ role: 'user', content: 'hi' }] }, token)
      .expect(200);
    expect(names.sort()).toEqual(['get_commitment', 'get_overview', 'list_commitments']);
  });

  it('gives the operation back when the assistant fails, and validates input', async () => {
    const { token } = await user();
    script.chat = () => Promise.reject(new Error('vendor down'));
    const res = await api()
      .post('/assistant', { messages: [{ role: 'user', content: 'hi' }] }, token)
      .expect(502);
    expect(res.body.error.code).toBe('AI_FAILED');
    expect(await used(token)).toBe(0);
    await api()
      .post('/assistant', { messages: [{ role: 'assistant', content: 'hi' }] }, token)
      .expect(400);
    await api().post('/assistant', { messages: [] }, token).expect(400);
  });
});
