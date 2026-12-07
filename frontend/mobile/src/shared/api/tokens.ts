import * as SecureStore from 'expo-secure-store';

import type { TokenStore } from '@/shared/api/client';
import type { AuthResponse } from '@/shared/api/types';

const ACCESS_KEY = 'access_token';
const REFRESH_KEY = 'refresh_token';

let accessToken: string | null = null;
let refreshToken: string | null = null;

type Listener = (auth: AuthResponse) => void;
const refreshedListeners = new Set<Listener>();

/** Notifica cuando el cliente HTTP rota tokens (trae `employee` actualizado). */
export function onTokensSaved(listener: Listener): () => void {
  refreshedListeners.add(listener);
  return () => refreshedListeners.delete(listener);
}

export async function loadTokens(): Promise<{ access: string | null; refresh: string | null }> {
  const [a, r] = await Promise.all([
    SecureStore.getItemAsync(ACCESS_KEY),
    SecureStore.getItemAsync(REFRESH_KEY),
  ]);
  accessToken = a;
  refreshToken = r;
  return { access: a, refresh: r };
}

export const tokenStore: TokenStore = {
  getAccessToken: () => accessToken,
  getRefreshToken: () => refreshToken,
  async saveTokens(auth) {
    accessToken = auth.access_token;
    refreshToken = auth.refresh_token;
    await Promise.all([
      SecureStore.setItemAsync(ACCESS_KEY, auth.access_token),
      SecureStore.setItemAsync(REFRESH_KEY, auth.refresh_token),
    ]);
    refreshedListeners.forEach((l) => l(auth));
  },
  async clear() {
    accessToken = null;
    refreshToken = null;
    await Promise.all([
      SecureStore.deleteItemAsync(ACCESS_KEY),
      SecureStore.deleteItemAsync(REFRESH_KEY),
    ]);
  },
};
