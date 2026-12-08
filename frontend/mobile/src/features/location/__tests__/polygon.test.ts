import { distanceToPolygonEdgeM, pointInPolygon } from '../polygon';
import { at, L, SQ } from './fixtures';

describe('pointInPolygon', () => {
  it('dentro de los brazos de la L y fuera de su hueco', () => {
    expect(pointInPolygon(L, ...at(50, 150))).toBe(true);
    expect(pointInPolygon(L, ...at(150, 50))).toBe(true);
    expect(pointInPolygon(L, ...at(150, 150))).toBe(false);
    expect(pointInPolygon(SQ, ...at(260, 100))).toBe(false);
  });
});

describe('distanceToPolygonEdgeM', () => {
  it('distancia al lado más cercano', () => {
    expect(distanceToPolygonEdgeM(SQ, ...at(260, 100))).toBeCloseTo(60, 0);
    expect(distanceToPolygonEdgeM(L, ...at(150, 150))).toBeCloseTo(50, 0);
  });

  it('fuera de una esquina mide al vértice', () => {
    expect(distanceToPolygonEdgeM(SQ, ...at(230, 240))).toBeCloseTo(50, 0);
  });
});
