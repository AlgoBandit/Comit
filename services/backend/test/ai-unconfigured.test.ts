import { randomUUID } from 'node:crypto';
import { api, registeredAndVerified, useApp } from './harness.js';

// The default test config has no OpenAI key, like a server where AI is not set up.
useApp();

describe('AI without a configured provider', () => {
  it('says so honestly and charges nothing', async () => {
    const { tokens } = await registeredAndVerified();
    const t = tokens.accessToken as string;
    const capture = await api()
      .post('/capture', { text: 'I will call Ben tomorrow', source: 'ai_text' }, t, {
        'Idempotency-Key': randomUUID(),
      })
      .expect(503);
    expect(capture.body.error.code).toBe('AI_UNAVAILABLE');
    const chat = await api()
      .post('/assistant', { messages: [{ role: 'user', content: 'hi' }] }, t)
      .expect(503);
    expect(chat.body.error.code).toBe('AI_UNAVAILABLE');
    expect((await api().get('/ai/usage', t).expect(200)).body).toMatchObject({
      used: 0,
      limit: 20,
      available: false,
    });
  });
});
