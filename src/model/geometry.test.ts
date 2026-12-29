import { describe, expect, it } from 'vitest';
import { closedShapes, formatArea, formatLength, moveVertex, segmentTouchesRect, snap } from './geometry';
import type { LineObject } from './plan';

const line = (id: string, a: [number, number], b: [number, number], chain = 'c', locked = false): LineObject => ({
  id,
  type: 'line',
  a: { x: a[0], y: a[1] },
  b: { x: b[0], y: b[1] },
  dashed: false,
  locked,
  chain,
});

const square = () => [line('1', [0, 0], [2, 0]), line('2', [2, 0], [2, 3]), line('3', [2, 3], [0, 0])];

describe('geometry', () => {
  it('snaps to the grid step', () => {
    expect(snap(2.6, 1)).toBe(3);
    expect(snap(-0.4, 0.5)).toBe(-0.5);
  });

  it('detects segments touching a selection box', () => {
    const o = { x: 0, y: 0 };
    const q = { x: 10, y: 10 };
    expect(segmentTouchesRect({ x: 2, y: 2 }, { x: 3, y: 3 }, o, q)).toBe(true);
    expect(segmentTouchesRect({ x: -5, y: 5 }, { x: 15, y: 5 }, q, o)).toBe(true);
    expect(segmentTouchesRect({ x: -5, y: -5 }, { x: -1, y: 20 }, o, q)).toBe(false);
  });

  it('formats lengths and areas in the chosen unit', () => {
    expect(formatLength(0.3048 * 12.5, 'ft')).toBe('12.5 ft');
    expect(formatArea(4, 'm')).toBe('4 m²');
  });

  it('finds closed shapes and their area; open chains have none', () => {
    const [s] = closedShapes(square());
    expect(s.area).toBeCloseTo(3);
    expect(closedShapes(square().slice(0, 2))).toHaveLength(0);
  });

  it('moves a shared vertex on all lines, unless one is locked', () => {
    const moved = moveVertex(square(), { x: 2, y: 0 }, { x: 4, y: 0 })!;
    expect(moved[0].b).toEqual({ x: 4, y: 0 });
    expect(moved[1].a).toEqual({ x: 4, y: 0 });
    expect(closedShapes(moved)).toHaveLength(1);
    const locked = [...square().slice(0, 2), line('3', [2, 3], [0, 0], 'c', true)];
    expect(moveVertex(locked, { x: 0, y: 0 }, { x: 1, y: 1 })).toBeNull();
  });
});
