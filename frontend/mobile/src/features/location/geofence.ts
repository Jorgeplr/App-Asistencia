// Geocerca: misma regla que el servidor (contrato §2, AttendanceVerifier paso 3).
// El servidor decide; el cliente solo advierte y deja que la persona confirme el envío.

import { distanceToPolygonEdgeM, pointInPolygon, type LatLngPair } from './polygon';

export interface GeoPoint {
  latitude: number;
  longitude: number;
}

export interface GeofenceSite extends GeoPoint {
  radius_m: number;
  /** Ausente en servidores viejos: se trata como círculo. */
  shape?: 'circle' | 'polygon';
  polygon?: LatLngPair[] | null;
}

/** `true` si la sede usa un polígono válido (3+ puntos) como geocerca. */
export function isPolygonSite(
  site: GeofenceSite,
): site is GeofenceSite & { shape: 'polygon'; polygon: LatLngPair[] } {
  return site.shape === 'polygon' && Array.isArray(site.polygon) && site.polygon.length >= 3;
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
  /** Distancia al centro guardado de la sede (centroide si es polígono). */
  distance_m: number;
  /** Círculo: `radius_m + min(accuracy_m, 100)`. Polígono: solo el margen por precisión GPS. */
  allowed_m: number;
  /** Metros fuera del área, sin contar el margen; 0 si está dentro. */
  outside_by_m: number;
}

export function checkGeofence(
  site: GeofenceSite,
  lat: number,
  lng: number,
  accuracy: number | null | undefined,
): GeofenceCheck {
  const distance_m = haversineMeters(site, { latitude: lat, longitude: lng });
  const acc = accuracy !== null && accuracy !== undefined && Number.isFinite(accuracy) ? accuracy : 0;
  const tolerance = Math.min(Math.max(acc, 0), MAX_ACCURACY_TOLERANCE_M);
  if (isPolygonSite(site)) {
    const outside_by_m = pointInPolygon(site.polygon, lat, lng) ? 0 : distanceToPolygonEdgeM(site.polygon, lat, lng);
    return { within: outside_by_m <= tolerance, distance_m, allowed_m: tolerance, outside_by_m };
  }
  const allowed_m = site.radius_m + tolerance;
  return { within: distance_m <= allowed_m, distance_m, allowed_m, outside_by_m: Math.max(distance_m - site.radius_m, 0) };
}

/** Coordenada en orden GeoJSON: `[longitud, latitud]`. */
export type LngLatPair = [number, number];

/**
 * Anillo cerrado (primer punto = último) que aproxima un círculo de `radiusM` metros
 * alrededor de `center`. Sirve para dibujar la geocerca en el mapa como polígono.
 */
export function circleRing(center: GeoPoint, radiusM: number, steps = 64): LngLatPair[] {
  const angular = Math.max(radiusM, 0) / EARTH_RADIUS_M;
  const lat1 = toRad(center.latitude);
  const lng1 = toRad(center.longitude);
  const ring: LngLatPair[] = [];
  for (let i = 0; i < steps; i++) {
    const bearing = (2 * Math.PI * i) / steps;
    const lat2 = Math.asin(
      Math.sin(lat1) * Math.cos(angular) + Math.cos(lat1) * Math.sin(angular) * Math.cos(bearing),
    );
    const lng2 =
      lng1 +
      Math.atan2(
        Math.sin(bearing) * Math.sin(angular) * Math.cos(lat1),
        Math.cos(angular) - Math.sin(lat1) * Math.sin(lat2),
      );
    ring.push([(lng2 * 180) / Math.PI, (lat2 * 180) / Math.PI]);
  }
  const first = ring[0];
  if (first) ring.push([first[0], first[1]]);
  return ring;
}

/** Encuadre `[oeste, sur, este, norte]` que contiene todos los puntos. */
export function boundsOf(points: LngLatPair[]): [number, number, number, number] {
  let west = Infinity;
  let south = Infinity;
  let east = -Infinity;
  let north = -Infinity;
  for (const [lng, lat] of points) {
    west = Math.min(west, lng);
    east = Math.max(east, lng);
    south = Math.min(south, lat);
    north = Math.max(north, lat);
  }
  return [west, south, east, north];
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
