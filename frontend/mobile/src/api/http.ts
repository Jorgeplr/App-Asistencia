import { tokenStore } from '@/auth/tokens';
import { API_URL } from '@/config';
import { getDeviceId } from '@/device/deviceId';

import { createApiClient } from './client';

let sessionExpiredHandler: (() => void) | null = null;

/** El store de auth registra aquí qué hacer cuando el refresh falla (cerrar sesión local). */
export function setSessionExpiredHandler(handler: () => void): void {
  sessionExpiredHandler = handler;
}

export const api = createApiClient({
  baseUrl: API_URL,
  fetch: (input, init) => fetch(input, init),
  getDeviceId,
  tokens: tokenStore,
  onSessionExpired: () => sessionExpiredHandler?.(),
});
