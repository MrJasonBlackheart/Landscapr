import { describe, expect, it } from 'vitest';
import { gridLevel, screenToWorld, worldToScreen, zoomAt } from './viewport';

describe('viewport', () => {
  const v = { x: 120, y: -40, zoom: 7 };

  it('round-trips world and screen coordinates', () => {
    const s = worldToScreen(v, 3.5, -2);
    const w = screenToWorld(v, s.x, s.y);
    expect(w.x).toBeCloseTo(3.5);
    expect(w.y).toBeCloseTo(-2);
  });

  it('keeps the point under the cursor fixed while zooming', () => {
    const before = screenToWorld(v, 300, 200);
    const z = zoomAt(v, 300, 200, 55);
    const after = screenToWorld(z, 300, 200);
    expect(after.x).toBeCloseTo(before.x);
    expect(after.y).toBeCloseTo(before.y);
  });

  it('clamps zoom to a finite range', () => {
    expect(zoomAt(v, 0, 0, 1e12).zoom).toBeLessThan(1e7);
    expect(zoomAt(v, 0, 0, 0).zoom).toBeGreaterThan(0);
  });
});

describe('gridLevel', () => {
  it('uses the base square size when there is room', () => {
    expect(gridLevel(1, 30)).toMatchObject({ step: 1, minorAlpha: 1 });
  });

  it('coarsens by decades so lines never get denser than the minimum', () => {
    const { step } = gridLevel(1, 0.05);
    expect(step).toBe(1000);
    expect(step * 0.05).toBeGreaterThanOrEqual(10);
  });
});
