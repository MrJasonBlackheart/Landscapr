import { describe, expect, it } from 'vitest';
import { computeShade, hoursAt } from './shade';
import type { LineObject } from './model/plan';

const wall: LineObject = { id: 'w', type: 'line', a: { x: 0, y: -5 }, b: { x: 0, y: 5 }, dashed: false, locked: false, chain: 'c', height: 10 };

describe('computeShade', () => {
  it('shades the side of a tall wall away from the sun', () => {
    // Sun due east (azimuth 90) at 30°: the wall shades the west side for ~17 m.
    const m = computeShade([wall], [{ azimuth: 90, altitude: 30 }], 60)!;
    expect(hoursAt(m, -1.5, 0)).toBe(0);
    expect(hoursAt(m, 1.5, 0)).toBe(1);
  });
  it('follows north rotation: sun from plan-top shades below the wall', () => {
    const e: LineObject = { ...wall, a: { x: -5, y: 0 }, b: { x: 5, y: 0 } };
    const m = computeShade([e], [{ azimuth: 0, altitude: 30 }], 60)!;
    expect(hoursAt(m, 0, 1.5)).toBe(0);
    expect(hoursAt(m, 0, -1.5)).toBe(1);
  });
  it('does not map ground far from every object', () => {
    const far: LineObject = { ...wall, id: 'f', a: { x: 100, y: -5 }, b: { x: 100, y: 5 } };
    const m = computeShade([wall, far], [{ azimuth: 90, altitude: 30 }], 60)!;
    expect(hoursAt(m, 50, 0)).toBeNull();
    expect(hoursAt(m, 1, 0)).not.toBeNull();
  });
});
