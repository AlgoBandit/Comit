import { createHash } from 'node:crypto';
import type { Redis } from 'ioredis';
import { ApiError } from './http.js';

const KEY = /^[A-Za-z0-9_-]{8,100}$/;
const DAY = 24 * 3600;

interface Entry {
  hash: string;
  state: 'pending' | 'done';
  body?: unknown;
}

/**
 * Runs `create` at most once per (user, Idempotency-Key) for 24h; a retry gets the first response.
 * The same key with a different body is refused, so a client bug cannot silently drop a record.
 */
export async function idempotent<T>(
  redis: Redis,
  userId: string,
  key: string | undefined,
  body: unknown,
  create: () => Promise<T>,
): Promise<T> {
  if (!key || !KEY.test(key)) {
    throw new ApiError(
      400,
      'IDEMPOTENCY_KEY_REQUIRED',
      'Send an Idempotency-Key header (8–100 URL-safe characters)',
    );
  }
  const redisKey = `idem:${userId}:${key}`;
  const hash = createHash('sha256').update(JSON.stringify(body)).digest('hex');

  const claimed = await redis.set(
    redisKey,
    JSON.stringify({ hash, state: 'pending' } satisfies Entry),
    'EX',
    60,
    'NX',
  );
  if (!claimed) {
    const raw = await redis.get(redisKey);
    const entry = raw ? (JSON.parse(raw) as Entry) : null;
    if (entry && entry.hash !== hash) {
      throw new ApiError(
        422,
        'IDEMPOTENCY_KEY_REUSED',
        'This Idempotency-Key was used for a different request',
      );
    }
    if (entry?.state === 'done') return entry.body as T;
    throw new ApiError(409, 'IDEMPOTENCY_IN_PROGRESS', 'The same request is still being processed');
  }
  try {
    const result = await create();
    await redis.set(
      redisKey,
      JSON.stringify({ hash, state: 'done', body: result } satisfies Entry),
      'EX',
      DAY,
    );
    return result;
  } catch (err) {
    await redis.del(redisKey); // a failed attempt may be retried with the same key
    throw err;
  }
}
