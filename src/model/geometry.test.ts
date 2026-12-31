import { describe, expect, it } from 'vitest';
import { angleToward, closedShapes, calibrateBackground, formatArea, formatLength, handlePos, moveVertex, nearestHost, openingFrame, pointInShape, resizeShape, segmentTouchesRect, snap } from './geometry';
import { boundsOf, type LineObject, type OpeningObject, type ShapeObject } from './plan';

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

  it('resizes from a handle without flipping, down to sub-grid sizes', () => {
    const s: ShapeObject = { id: 's', type: 'shape', kind: 'rect', x: 0, y: 0, w: 4, h: 2, label: '', surface: 'plain', locked: false };
    expect(resizeShape(s, 'se', { x: 6, y: 5 }, 1)).toMatchObject({ x: 0, y: 0, w: 6, h: 5 });
    expect(resizeShape(s, 'w', { x: 9, y: 0 }, 1).w).toBeCloseTo(0.001, 6);
    expect(resizeShape(s, 'e', { x: 0.5, y: 0 }, 1)).toMatchObject({ x: 0, w: 0.5 });
  });

  it('hit-tests ellipses by their curve, not their box', () => {
    const s: ShapeObject = { id: 's', type: 'shape', kind: 'ellipse', x: 0, y: 0, w: 10, h: 10, label: '', surface: 'plain', locked: false };
    expect(pointInShape({ x: 5, y: 5 }, s)).toBe(true);
    expect(pointInShape({ x: 0.5, y: 0.5 }, s)).toBe(false);
  });

  it('calibrates the photo scale about the first point', () => {
    const bg = { x: 10, y: 10, width: 20, aspect: 0.5, opacity: 1 };
    const r = calibrateBackground(bg, { x: 10, y: 10 }, { x: 14, y: 10 }, 8);
    expect(r).toMatchObject({ x: 10, y: 10, width: 40 });
  });

  it('keeps a rotated photo consistent when calibrating', () => {
    const bg = { x: 0, y: 0, width: 10, aspect: 1, opacity: 1, rot: 30 };
    const p0 = { x: 2, y: 3 };
    const r = calibrateBackground(bg, p0, { x: 5, y: 7 }, 10);
    expect(r.rot).toBe(30);
    expect(r.width).toBe(20);
    expect(r.x + r.width / 2).toBeCloseTo(p0.x + (5 - p0.x) * 2);
    expect(r.y + (r.width * r.aspect) / 2).toBeCloseTo(p0.y + (5 - p0.y) * 2);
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

describe('rotated shapes', () => {
  const box = { id: 'a', type: 'shape', kind: 'rect', x: 0, y: 0, w: 4, h: 2, label: '', surface: 'plain', locked: false, rot: 90 } as const;

  it('hit-tests, bounds and handles follow the rotation', () => {
    expect(pointInShape({ x: 2, y: 1.9 }, box)).toBe(true);
    expect(pointInShape({ x: 3.5, y: 1 }, box)).toBe(false);
    const b = boundsOf(box);
    expect([b.x0, b.y0, b.x1, b.y1].map((v) => Math.round(v * 100) / 100)).toEqual([1, -1, 3, 3]);
    const e = handlePos(box, 'e');
    expect([Math.round(e.x * 100) / 100, Math.round(e.y * 100) / 100]).toEqual([2, 3]);
  });

  it('resizing keeps the opposite edge fixed and derives the angle from the pointer', () => {
    const r = resizeShape(box, 'e', { x: 2, y: 4 }, 0.5);
    const w = handlePos(r, 'w');
    expect([Math.round(w.x * 100) / 100, Math.round(w.y * 100) / 100]).toEqual([2, -1]);
    expect(r.w).toBe(5);
    expect(Math.round(angleToward({ ...box, rot: 0 }, { x: 5, y: 1 }))).toBe(90);
  });
});

describe('openings', () => {
  const house: ShapeObject = { id: 'h', type: 'shape', kind: 'rect', x: 0, y: 0, w: 10, h: 6, label: '', surface: 'siding', locked: false };
  const door = (over: Partial<OpeningObject> = {}): OpeningObject => ({
    id: 'd', type: 'opening', kind: 'door', host: 'h', edge: 2, t: 2, w: 1, height: 2, sill: 0, swing: 'in', hinge: 'left', locked: false, ...over,
  });

  it('runs clockwise along the host edge and stays inside it', () => {
    const f = openingFrame(door({ t: 0 }), [house])!;
    // bottom edge runs se -> sw, so t counts leftward from x = 10
    expect(f.c.x).toBeCloseTo(9.5);
    expect(f.c.y).toBeCloseTo(6);
    expect(f.n.y).toBeCloseTo(1);
  });

  it('follows a rotated host and is dropped when the host is gone', () => {
    const f = openingFrame(door({ edge: 0, t: 5 }), [{ ...house, rot: 90 }])!;
    expect(f.c.x).toBeCloseTo(8);
    expect(f.c.y).toBeCloseTo(3);
    expect(openingFrame(door(), [])).toBeNull();
  });

  it('finds the nearest host edge to place on', () => {
    expect(nearestHost({ x: 3, y: 5.8 }, [house], 0.5)).toMatchObject({ host: 'h', edge: 2 });
    expect(nearestHost({ x: 5, y: 3 }, [house], 0.5)).toBeNull();
  });
});
