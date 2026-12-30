import { describe, expect, it } from 'vitest';
import { wallPieces } from './openings';

describe('wallPieces', () => {
  it('leaves a full-height gap for a door and a lintel above it', () => {
    const p = wallPieces(10, 2.5, [{ t: 5, w: 1, sill: 0, height: 2 }]);
    expect(p).toContainEqual({ t0: 0, t1: 4.5, y0: 0, y1: 2.5 });
    expect(p).toContainEqual({ t0: 5.5, t1: 10, y0: 0, y1: 2.5 });
    expect(p).toContainEqual({ t0: 4.5, t1: 5.5, y0: 2, y1: 2.5 });
    expect(p).toHaveLength(3);
  });

  it('adds a sill piece under a window and clamps it inside the wall', () => {
    const p = wallPieces(4, 2.5, [{ t: 0, w: 1, sill: 0.9, height: 1.2 }]);
    expect(p).toContainEqual({ t0: 0, t1: 1, y0: 0, y1: 0.9 });
    expect(p).toContainEqual({ t0: 0, t1: 1, y0: 2.1, y1: 2.5 });
    expect(p).toContainEqual({ t0: 1, t1: 4, y0: 0, y1: 2.5 });
  });
});
