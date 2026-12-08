// Vectores de prueba compartidos con backend/api/test (mismo origen y mismos polígonos).
// No es un test: jest solo ejecuta `*.test.ts`.
import type { LatLngPair } from '../polygon';

const O: LatLngPair = [-2.170998, -79.922359];
const M = (6_371_008.8 * Math.PI) / 180;

/** [lat, lng] a `x` m al este y `y` m al norte del origen (mismo helper que los tests de Ruby). */
export const at = (x: number, y: number): LatLngPair => [
  O[0] + y / M,
  O[1] + x / (M * Math.cos((O[0] * Math.PI) / 180)),
];

const fromMeters = (pts: readonly (readonly [number, number])[]): LatLngPair[] => pts.map(([x, y]) => at(x, y));

export const SQ = fromMeters([
  [0, 0],
  [200, 0],
  [200, 200],
  [0, 200],
]);
export const L = fromMeters([
  [0, 0],
  [200, 0],
  [200, 100],
  [100, 100],
  [100, 200],
  [0, 200],
]);
