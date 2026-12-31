import { describe, expect, it } from 'vitest';
import { fitEdge } from './photos';

describe('fitEdge', () => {
  it('shrinks the longest edge to the limit and never enlarges', () => {
    expect(fitEdge(4000, 3000)).toEqual({ w: 1600, h: 1200 });
    expect(fitEdge(800, 600)).toEqual({ w: 800, h: 600 });
  });
});
