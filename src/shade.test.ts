import { describe, expect, it } from 'vitest';
import { computeShade, hoursAt, litMask, monthlySun, monthlyFraction } from './shade';
import type { LineObject, ShapeObject } from './model/plan';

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

describe('litMask', () => {
  const at = (m: NonNullable<ReturnType<typeof computeShade>>, lit: Uint8Array, x: number, y: number) =>
    lit[Math.floor((y - m.y0) / m.cell) * m.nx + Math.floor((x - m.x0) / m.cell)];
  it('moves the shadow with the sun and lights nothing at night', () => {
    const m = computeShade([wall], [{ azimuth: 90, altitude: 30 }], 60)!;
    const lit = new Uint8Array(m.hours.length);
    litMask(m, { azimuth: 90, altitude: 30 }, lit);
    expect([at(m, lit, -1.5, 0), at(m, lit, 1.5, 0)]).toEqual([0, 1]);
    litMask(m, { azimuth: 270, altitude: 30 }, lit);
    expect([at(m, lit, -1.5, 0), at(m, lit, 1.5, 0)]).toEqual([1, 0]);
    litMask(m, { azimuth: 270, altitude: -5 }, lit);
    expect(lit.every((v) => v === 0)).toBe(true);
  });
});

describe('monthlySun', () => {
  it('gives long summer days and short winter days at 40N, and null off the map', () => {
    const m = computeShade([{ id: 's', type: 'shape', kind: 'rect', x: 0, y: 0, w: 4, h: 4, label: '', surface: 'plain', height: 0.2, locked: false } as never], [])!;
    const mo = monthlySun(m, 2, 2, { lat: 40, lon: -95, date: '2026-06-21' }, 0)!;
    expect(mo[5]).toBeGreaterThan(mo[11] + 3);
    expect(monthlySun(m, 500, 500, { lat: 40, lon: -95, date: '2026-06-21' }, 0)).toBeNull();
  });
});

describe('roofs', () => {
  const roof: ShapeObject = { id: 'r', type: 'shape', kind: 'rect', x: 0, y: 0, w: 4, h: 4, label: '', surface: 'roof', locked: false };
  it('shades the ground beneath a floating roof', () => {
    const m = computeShade([roof], [{ azimuth: 180, altitude: 70 }], 60)!;
    expect(hoursAt(m, 2, 2)).toBe(0);
    expect(hoursAt(m, 2, 5.5)).toBeGreaterThan(0.9);
  });
});

describe('monthly popup scale', () => {
  it('maps equal hours to equal positions regardless of the chart, clamped to 0..1', () => {
    expect(monthlyFraction(6, 12)).toBe(0.5);
    expect(monthlyFraction(6, 12)).toBe(monthlyFraction(6, 12));
    expect(monthlyFraction(3, 12)).toBeLessThan(monthlyFraction(6, 12));
    expect(monthlyFraction(20, 12)).toBe(1);
    expect(monthlyFraction(-1, 12)).toBe(0);
  });
});
