import { boundsOf, checkGeofence, circleRing, haversineMeters, isWithin } from '../geofence';
import { at, L, SQ } from './fixtures';

// Sede del contrato (Matriz, Guayaquil).
const site = { latitude: -2.170998, longitude: -79.922359, radius_m: 150 };

/** Desplaza `meters` hacia el norte. */
const north = (meters: number) => site.latitude + meters / 111_195;

describe('haversineMeters', () => {
  it('distancia 0 al mismo punto', () => {
    expect(haversineMeters(site, site)).toBe(0);
  });

  it('1° de latitud ≈ 111.2 km', () => {
    const d = haversineMeters({ latitude: 0, longitude: 0 }, { latitude: 1, longitude: 0 });
    expect(d).toBeGreaterThan(111_100);
    expect(d).toBeLessThan(111_300);
  });

  it('distancia conocida Guayaquil–Quito ≈ 274 km', () => {
    const quito = { latitude: -0.180653, longitude: -78.467834 };
    const d = haversineMeters(site, quito);
    expect(d).toBeGreaterThan(265_000);
    expect(d).toBeLessThan(285_000);
  });

  it('es simétrica', () => {
    const p = { latitude: -2.18, longitude: -79.93 };
    expect(haversineMeters(site, p)).toBeCloseTo(haversineMeters(p, site), 6);
  });
});

describe('isWithin (regla: distance_m > radius_m + min(accuracy_m, 100) → fuera)', () => {
  it('dentro del radio con buena precisión', () => {
    expect(isWithin(site, north(100), site.longitude, 10)).toBe(true);
  });

  it('fuera del radio pero dentro gracias a la precisión', () => {
    // 200 m: radio 150 + precisión 60 = 210 → dentro
    expect(isWithin(site, north(200), site.longitude, 60)).toBe(true);
    // 200 m: radio 150 + precisión 40 = 190 → fuera
    expect(isWithin(site, north(200), site.longitude, 40)).toBe(false);
  });

  it('la tolerancia por precisión tiene tope de 100 m', () => {
    // 240 m con precisión 500 → 150 + 100 = 250 → dentro
    expect(isWithin(site, north(240), site.longitude, 500)).toBe(true);
    // 260 m con precisión 500 → fuera
    expect(isWithin(site, north(260), site.longitude, 500)).toBe(false);
  });

  it('precisión nula/negativa no suma tolerancia', () => {
    expect(isWithin(site, north(160), site.longitude, null)).toBe(false);
    expect(isWithin(site, north(160), site.longitude, -5)).toBe(false);
    expect(isWithin(site, north(140), site.longitude, undefined)).toBe(true);
  });

  it('checkGeofence expone distancia y radio efectivo', () => {
    const r = checkGeofence(site, north(300), site.longitude, 30);
    expect(r.within).toBe(false);
    expect(r.allowed_m).toBe(180);
    expect(r.distance_m).toBeGreaterThan(299);
    expect(r.distance_m).toBeLessThan(301);
  });
});

describe('circleRing', () => {
  it('cierra el anillo y cada punto queda a radius_m del centro', () => {
    const ring = circleRing(site, 150, 32);
    expect(ring).toHaveLength(33);
    expect(ring[32]).toEqual(ring[0]);
    for (const [longitude, latitude] of ring) {
      expect(haversineMeters(site, { latitude, longitude })).toBeCloseTo(150, 3);
    }
  });

  it('radio 0 colapsa en el centro', () => {
    const [lng, lat] = circleRing(site, 0, 8)[3] ?? [Number.NaN, Number.NaN];
    expect(lng).toBeCloseTo(site.longitude, 9);
    expect(lat).toBeCloseTo(site.latitude, 9);
  });
});

describe('boundsOf', () => {
  it('devuelve [oeste, sur, este, norte]', () => {
    expect(
      boundsOf([
        [-79.93, -2.17],
        [-79.92, -2.18],
        [-79.925, -2.16],
      ]),
    ).toEqual([-79.93, -2.18, -79.92, -2.16]);
  });
});

describe('checkGeofence con polígono (mismos vectores que Ruby)', () => {
  const poly = (polygon: [number, number][]) => ({
    latitude: polygon[0]![0],
    longitude: polygon[0]![1],
    radius_m: 999,
    shape: 'polygon' as const,
    polygon,
  });

  it.each([
    ['dentro', SQ, 100, 100, 5, true, 0],
    ['fuera', SQ, 260, 100, 10, false, 60],
    ['fuera, cubierto por el margen', SQ, 260, 100, 70, true, 60],
    ['margen máximo de 100 m', SQ, 350, 100, 1000, false, 150],
    ['hueco de la L', L, 150, 150, 10, false, 50],
    ['hueco de la L, con margen', L, 150, 150, 60, true, 50],
    ['brazo de la L', L, 50, 150, 0, true, 0],
  ] as const)('%s', (_name, shape, x, y, acc, within, outsideBy) => {
    const [lat, lng] = at(x, y);
    const g = checkGeofence(poly([...shape]), lat, lng, acc);
    expect(g.within).toBe(within);
    expect(g.outside_by_m).toBeCloseTo(outsideBy, 0);
  });

  it('sin `shape` (servidor viejo) se trata como círculo', () => {
    const g = checkGeofence(site, site.latitude, site.longitude, 0);
    expect(g.within).toBe(true);
    expect(g.outside_by_m).toBe(0);
  });
});
