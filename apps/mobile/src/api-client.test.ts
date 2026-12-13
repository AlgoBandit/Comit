import type { AuthTokens } from '@commit/core';
import { describe, expect, it } from 'vitest';
import { ApiError, createApiClient, type TokenStore } from './api-client';

function memoryTokens(initial: Partial<AuthTokens> = {}) {
  let access = initial.accessToken;
  let refresh = initial.refreshToken;
  const store: TokenStore & { cleared: number } = {
    cleared: 0,
    access: () => access,
    refresh: () => refresh,
    save: async (t) => {
      access = t.accessToken;
      refresh = t.refreshToken;
    },
    clear: async () => {
      access = refresh = undefined;
      store.cleared++;
    },
  };
  return store;
}

const json = (status: number, body?: unknown) =>
  new Response(body === undefined ? null : JSON.stringify(body), { status });

describe('api client', () => {
  it('shares one refresh between concurrent 401s and retries each request', async () => {
    const tokens = memoryTokens({ accessToken: 'old', refreshToken: 'r1' });
    const calls: string[] = [];
    const fetchFn = (async (url: string, init: RequestInit) => {
      const path = url.replace('http://api', '');
      calls.push(path);
      if (path === '/auth/refresh') {
        await new Promise((r) => setTimeout(r, 10));
        return json(200, { accessToken: 'new', accessTokenExpiresIn: 900, refreshToken: 'r2' });
      }
      const auth = (init.headers as Record<string, string>).Authorization;
      return auth === 'Bearer new'
        ? json(200, { ok: path })
        : json(401, { error: { code: 'UNAUTHENTICATED', message: 'x' } });
    }) as typeof fetch;

    const api = createApiClient('http://api', tokens, fetchFn);
    const results = await Promise.all([api.request('/a'), api.request('/b'), api.request('/c')]);
    expect(results).toEqual([{ ok: '/a' }, { ok: '/b' }, { ok: '/c' }]);
    expect(calls.filter((c) => c === '/auth/refresh')).toHaveLength(1);
    expect(tokens.refresh()).toBe('r2');
  });

  it('clears the session only when the server rejects the refresh token', async () => {
    const tokens = memoryTokens({ refreshToken: 'r1' });
    const api = createApiClient('http://api', tokens, (async () =>
      json(401, { error: { code: 'INVALID_REFRESH_TOKEN', message: 'x' } })) as typeof fetch);
    await expect(api.request('/users/me')).rejects.toMatchObject({ code: 'INVALID_REFRESH_TOKEN' });
    expect(tokens.cleared).toBe(1);
  });

  it('keeps the session when offline and reports a network error', async () => {
    const tokens = memoryTokens({ refreshToken: 'r1' });
    const api = createApiClient('http://api', tokens, (async () => {
      throw new TypeError('Network request failed');
    }) as typeof fetch);
    await expect(api.request('/users/me')).rejects.toMatchObject({
      code: 'NETWORK_ERROR',
      status: 0,
    });
    expect(tokens.cleared).toBe(0);
    expect(tokens.refresh()).toBe('r1');
  });

  it('maps API errors to code, message and request id', async () => {
    const api = createApiClient('http://api', memoryTokens(), (async () =>
      json(401, {
        error: {
          code: 'INVALID_CREDENTIALS',
          message: 'Email or password is incorrect',
          requestId: 'req-1',
        },
      })) as typeof fetch);
    const err = await api
      .request('/auth/login', { method: 'POST', body: {}, auth: false })
      .catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect(err).toMatchObject({ status: 401, code: 'INVALID_CREDENTIALS', requestId: 'req-1' });
  });
});
