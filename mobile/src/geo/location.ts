import * as Location from 'expo-location';

export type PermissionResult = 'granted' | 'denied' | 'blocked';

export async function ensureLocationPermission(): Promise<PermissionResult> {
  const current = await Location.getForegroundPermissionsAsync();
  if (current.granted) return 'granted';
  if (!current.canAskAgain) return 'blocked';
  const req = await Location.requestForegroundPermissionsAsync();
  if (req.granted) return 'granted';
  return req.canAskAgain ? 'denied' : 'blocked';
}

export interface GpsFix {
  latitude: number;
  longitude: number;
  accuracy_m: number;
  /** `true` si el SO reporta proveedor simulado (Android: `isFromMockProvider`). */
  mocked: boolean;
  timestamp: number;
}

export class LocationError extends Error {
  constructor(
    readonly code: 'services_disabled' | 'timeout' | 'unavailable',
    message: string,
  ) {
    super(message);
    this.name = 'LocationError';
  }
}

/** Obtiene una posición nueva con alta precisión (máx. `timeoutMs`). */
export async function getGpsFix(timeoutMs = 20_000): Promise<GpsFix> {
  if (!(await Location.hasServicesEnabledAsync())) {
    throw new LocationError(
      'services_disabled',
      'La ubicación del teléfono está desactivada. Actívala para marcar.',
    );
  }
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(
      () =>
        reject(
          new LocationError(
            'timeout',
            'No se pudo obtener tu ubicación a tiempo. Sal a un lugar abierto e inténtalo de nuevo.',
          ),
        ),
      timeoutMs,
    );
  });
  try {
    const loc = await Promise.race([
      Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High }),
      timeout,
    ]);
    return {
      latitude: loc.coords.latitude,
      longitude: loc.coords.longitude,
      accuracy_m: loc.coords.accuracy ?? 9999,
      mocked: loc.mocked === true,
      timestamp: loc.timestamp,
    };
  } catch (e) {
    if (e instanceof LocationError) throw e;
    throw new LocationError('unavailable', 'No se pudo obtener tu ubicación. Inténtalo de nuevo.');
  } finally {
    if (timer) clearTimeout(timer);
  }
}
