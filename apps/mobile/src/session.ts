import type { AuthTokens } from '@commit/core';
import { QueryClient } from '@tanstack/react-query';
import * as SecureStore from 'expo-secure-store';
import { create } from 'zustand';
import { ApiError, createApiClient } from './api-client';
import { resetPurchases } from './billing';

const REFRESH_KEY = 'commit.refreshToken';
// Keychain/Keystore, readable only while unlocked, never restored to another device from a backup.
const SECURE = { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY };

interface SessionState {
  status: 'loading' | 'signedOut' | 'signedIn';
  accessToken?: string; // memory only
  refreshToken?: string;
}

export const useSession = create<SessionState>(() => ({ status: 'loading' }));
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: (count, err) =>
        count < 2 && err instanceof ApiError && (err.status === 0 || err.status >= 500),
    },
  },
});

async function save(tokens: AuthTokens) {
  await SecureStore.setItemAsync(REFRESH_KEY, tokens.refreshToken, SECURE);
  useSession.setState({
    status: 'signedIn',
    accessToken: tokens.accessToken,
    refreshToken: tokens.refreshToken,
  });
}

async function clear() {
  await SecureStore.deleteItemAsync(REFRESH_KEY, SECURE);
  useSession.setState({ status: 'signedOut', accessToken: undefined, refreshToken: undefined });
  queryClient.clear(); // never show one account's cached data to the next
}

const baseUrl = process.env.EXPO_PUBLIC_API_URL;
if (!baseUrl) throw new Error('EXPO_PUBLIC_API_URL is not set (see apps/mobile/.env.example)');

export const api = createApiClient(baseUrl, {
  access: () => useSession.getState().accessToken,
  refresh: () => useSession.getState().refreshToken,
  save,
  clear,
});

/** Called once at startup. Offline is fine: the stored session is kept and requests retry later. */
export async function restoreSession() {
  const refreshToken = await SecureStore.getItemAsync(REFRESH_KEY, SECURE);
  useSession.setState(
    refreshToken ? { status: 'signedIn', refreshToken } : { status: 'signedOut' },
  );
}

export const signIn = save;

/** An invitation link opened while signed out waits here until the user is in. */
export const usePendingInvite = create<{ token?: string }>(() => ({}));

/** This phone's push token, once registered, so sign-out can stop pushes to it. */
export const pushState: { token?: string } = {};

/** After the server already ended every session (account deletion): just forget this one. */
export async function forgetSession() {
  await resetPurchases();
  await clear();
}

export async function signOut() {
  if (pushState.token) {
    // Best effort: a stale token is also disabled by the server when APNs/FCM reports it gone.
    await api
      .request('/devices', { method: 'DELETE', body: { pushToken: pushState.token } })
      .catch(() => undefined);
  }
  await api.request('/auth/logout', { method: 'POST' }); // throws if offline: caller shows the error
  await resetPurchases();
  await clear();
}
