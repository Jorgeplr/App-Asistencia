import * as Crypto from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';

const KEY = 'device_uuid';

let cached: string | null = null;
let pending: Promise<string> | null = null;

/**
 * UUID v4 del dispositivo: se genera una sola vez y se guarda en SecureStore.
 * Se pierde al desinstalar la app → el servidor responderá `device_mismatch` y RRHH debe resetear.
 */
export function getDeviceId(): Promise<string> {
  if (cached) return Promise.resolve(cached);
  if (!pending) {
    pending = (async () => {
      let id = await SecureStore.getItemAsync(KEY);
      if (!id) {
        id = Crypto.randomUUID();
        await SecureStore.setItemAsync(KEY, id);
      }
      cached = id;
      return id;
    })().finally(() => {
      pending = null;
    });
  }
  return pending;
}

/** Valor ya cargado (o `null` si aún no se llamó a `getDeviceId`). */
export function getCachedDeviceId(): string | null {
  return cached;
}
