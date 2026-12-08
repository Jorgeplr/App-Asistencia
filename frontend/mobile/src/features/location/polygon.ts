// Geometría de geocercas poligonales sobre un plano local equirectangular en metros.
// Misma lógica que backend/api/app/services/geo_polygon.rb: si cambias una, cambia la otra.

/** Punto en el orden de la API: `[latitud, longitud]`. */
export type LatLngPair = [number, number];

const EARTH_RADIUS_M = 6_371_008.8;
const M_PER_DEG = (EARTH_RADIUS_M * Math.PI) / 180;

function toXY([lat, lng]: LatLngPair, origin: LatLngPair): [number, number] {
  return [(lng - origin[1]) * M_PER_DEG * Math.cos((origin[0] * Math.PI) / 180), (lat - origin[0]) * M_PER_DEG];
}

/** Ray casting con el punto en el origen del plano. */
export function pointInPolygon(polygon: readonly LatLngPair[], lat: number, lng: number): boolean {
  const xy = polygon.map((p) => toXY(p, [lat, lng]));
  let inside = false;
  for (let i = 0, j = xy.length - 1; i < xy.length; j = i++) {
    const [xi, yi] = xy[i]!;
    const [xj, yj] = xy[j]!;
    if (yi > 0 !== yj > 0 && xi + ((0 - yi) * (xj - xi)) / (yj - yi) > 0) inside = !inside;
  }
  return inside;
}

function distanceFromOriginToSegment(a: [number, number], b: [number, number]): number {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const len2 = dx * dx + dy * dy;
  const t = len2 === 0 ? 0 : Math.min(1, Math.max(0, -(a[0] * dx + a[1] * dy) / len2));
  return Math.hypot(a[0] + t * dx, a[1] + t * dy);
}

/** Distancia en metros del punto al borde más cercano del polígono. */
export function distanceToPolygonEdgeM(polygon: readonly LatLngPair[], lat: number, lng: number): number {
  const xy = polygon.map((p) => toXY(p, [lat, lng]));
  let min = Infinity;
  for (let i = 0, j = xy.length - 1; i < xy.length; j = i++) {
    min = Math.min(min, distanceFromOriginToSegment(xy[j]!, xy[i]!));
  }
  return min;
}
