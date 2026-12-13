import type { ApiErrorBody, AuthTokens } from '@commit/core';

// Pure module (no React Native imports) so it can be unit-tested in Node.

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly requestId?: string,
  ) {
    super(message);
  }
}

export interface TokenStore {
  access(): string | undefined;
  refresh(): string | undefined;
  save(tokens: AuthTokens): Promise<void>;
  /** The server rejected the session: forget it. */
  clear(): Promise<void>;
}

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  body?: unknown;
  auth?: boolean;
  headers?: Record<string, string>;
}

export function createApiClient(
  baseUrl: string,
  tokens: TokenStore,
  fetchFn: typeof fetch = fetch,
) {
  let refreshing: Promise<boolean> | null = null;

  async function send(path: string, opts: RequestOptions, accessToken?: string): Promise<Response> {
    const headers: Record<string, string> = { Accept: 'application/json', ...opts.headers };
    if (opts.body !== undefined) headers['Content-Type'] = 'application/json';
    if (accessToken) headers.Authorization = `Bearer ${accessToken}`;
    try {
      return await fetchFn(`${baseUrl}${path}`, {
        method: opts.method ?? 'GET',
        headers,
        body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
      });
    } catch {
      throw new ApiError(0, 'NETWORK_ERROR', 'Network request failed');
    }
  }

  async function parse<T>(res: Response): Promise<T> {
    if (res.status === 204) return undefined as T;
    const body: unknown = await res.json().catch(() => null);
    if (res.ok) return body as T;
    const err = (body as ApiErrorBody | null)?.error;
    throw new ApiError(
      res.status,
      err?.code ?? 'unknown',
      err?.message ?? `HTTP ${res.status}`,
      err?.requestId,
    );
  }

  /**
   * One refresh at a time: the server treats a second use of the same refresh token as theft
   * and revokes the session, so concurrent 401s must share a single refresh call.
   */
  function refreshOnce(): Promise<boolean> {
    refreshing ??= (async () => {
      const refreshToken = tokens.refresh();
      if (!refreshToken) return false;
      const res = await send('/auth/refresh', { method: 'POST', body: { refreshToken } });
      if (res.status === 401) {
        await tokens.clear();
        return false;
      }
      await tokens.save(await parse<AuthTokens>(res)); // network/5xx errors propagate; session is kept
      return true;
    })().finally(() => {
      refreshing = null;
    });
    return refreshing;
  }

  async function request<T>(path: string, opts: RequestOptions = {}): Promise<T> {
    const auth = opts.auth ?? true;
    if (!auth) return parse<T>(await send(path, opts));

    if (!tokens.access() && !(await refreshOnce())) {
      throw new ApiError(401, 'INVALID_REFRESH_TOKEN', 'Signed out');
    }
    let res = await send(path, opts, tokens.access());
    if (res.status === 401) {
      if (!(await refreshOnce())) throw new ApiError(401, 'INVALID_REFRESH_TOKEN', 'Signed out');
      res = await send(path, opts, tokens.access());
    }
    return parse<T>(res);
  }

  return { request, refreshOnce };
}
