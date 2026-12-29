import { describe, expect, it } from 'vitest';
import { computeShade, hoursAt } from './shade';
import type { LineObject } from './model/plan';

const wall: LineObject = { id: 'w', type: 'line', a: { x: 0, y: -5 }, b: { x: 0, y: 5 }, dashed: false, locked: false, chain: 'c', height: 10 };

describe('computeShade', () => {
  it('shades the side of a tall wall away from the sun', () => {
    // Sun due east (azimuth 90) at 30°: the wall shades the west side for ~17 m.
    const m = computeShade([wall], [{ azimuth: 90, altitude: 30 }], 60)!;
    expect(hoursAt(m, -2, 0)).toBe(0);
    expect(hoursAt(m, 2, 0)).toBe(1);
  });
  it('follows north rotation: sun from plan-top shades below the wall', () => {
    const e: LineObject = { ...wall, a: { x: -5, y: 0 }, b: { x: 5, y: 0 } };
    const m = computeShade([e], [{ azimuth: 0, altitude: 30 }], 60)!;
    expect(hoursAt(m, 0, 2)).toBe(0);
    expect(hoursAt(m, 0, -2)).toBe(1);
  });
});
