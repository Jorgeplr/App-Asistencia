// Geocerca: misma regla que el servidor (contrato §2, AttendanceVerifier paso 3).
// El servidor decide; el cliente solo advierte y deja que la persona confirme el envío.

export interface GeoPoint {
  latitude: number;
  longitude: number;
}

export interface GeofenceSite extends GeoPoint {
  radius_m: number;
}

const EARTH_RADIUS_M = 6_371_000;
/** Tope de tolerancia por precisión del GPS (contrato: `min(accuracy_m, 100)`). */
export const MAX_ACCURACY_TOLERANCE_M = 100;

const toRad = (deg: number): number => (deg * Math.PI) / 180;

/** Distancia en metros entre dos puntos (fórmula de haversine). */
export function haversineMeters(a: GeoPoint, b: GeoPoint): number {
  const dLat = toRad(b.latitude - a.latitude);
  const dLng = toRad(b.longitude - a.longitude);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.latitude)) * Math.cos(toRad(b.latitude)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

export interface GeofenceCheck {
  within: boolean;
  distance_m: number;
  /** Radio efectivo usado: `radius_m + min(accuracy_m, 100)`. */
  allowed_m: number;
}

export function checkGeofence(
  site: GeofenceSite,
  lat: number,
  lng: number,
  accuracy: number | null | undefined,
): GeofenceCheck {
  const distance_m = haversineMeters(site, { latitude: lat, longitude: lng });
  const acc = accuracy !== null && accuracy !== undefined && Number.isFinite(accuracy) ? accuracy : 0;
  const allowed_m = site.radius_m + Math.min(Math.max(acc, 0), MAX_ACCURACY_TOLERANCE_M);
  return { within: distance_m <= allowed_m, distance_m, allowed_m };
}

/** `true` si está dentro de la geocerca según la regla del contrato. */
export function isWithin(
  site: GeofenceSite,
  lat: number,
  lng: number,
  accuracy: number | null | undefined,
): boolean {
  return checkGeofence(site, lat, lng, accuracy).within;
}
