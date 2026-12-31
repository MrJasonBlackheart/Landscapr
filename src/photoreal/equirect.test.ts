import { describe, expect, it } from 'vitest';
import { bearing, dirAt, faceSample } from './equirect';

describe('equirect', () => {
  it('faces north at the image center and east a quarter turn right', () => {
    const n = dirAt(0.5, 0.5);
    expect(n[2]).toBeCloseTo(-1);
    const e = dirAt(0.75, 0.5);
    expect(e[0]).toBeCloseTo(1);
  });
  it('picks the face the direction points at, centered', () => {
    const f = faceSample([0, 0, -1]);
    expect(f.face).toBe(5);
    expect(f.s).toBeCloseTo(0.5);
    expect(f.t).toBeCloseTo(0.5);
    expect(faceSample([0, 1, 0]).face).toBe(2);
  });
  it('puts east of the viewer to the right on the facing face', () => {
    expect(faceSample([0.3, 0, -1]).s).toBeGreaterThan(0.5);
  });
  it('measures bearings from north, clockwise', () => {
    expect(bearing({ x: 0, y: 0 }, { x: 0, y: -5 })).toBeCloseTo(0);
    expect(bearing({ x: 0, y: 0 }, { x: 5, y: 0 })).toBeCloseTo(Math.PI / 2);
  });
});
