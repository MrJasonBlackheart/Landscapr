import { describe, expect, it } from 'vitest';
import { GROUND_HEIGHT, heightOf, isGround, surfaceOf, type ShapeObject } from './plan';

const shape = (label: string): ShapeObject => ({ id: 'a', type: 'shape', kind: 'rect', x: 0, y: 0, w: 1, h: 1, label, surface: 'plain', locked: false });

describe('ground shapes', () => {
  it('picks the texture from the label', () => {
    expect(surfaceOf(shape('Ground'))).toBe('soil');
    expect(surfaceOf(shape('flagstone ground'))).toBe('flagstone');
    expect(surfaceOf(shape('Brick Ground'))).toBe('brick');
    expect(surfaceOf(shape('rock ground'))).toBe('rock');
    expect(surfaceOf(shape('ground - grass'))).toBe('turf');
  });
  it('lets the Surface dropdown override the label', () => {
    expect(surfaceOf({ ...shape('brick ground'), surface: 'gravel' })).toBe('gravel');
  });
  it('only applies to the word ground and is paper-thin', () => {
    expect(isGround(shape('backgrounds'))).toBe(false);
    expect(surfaceOf(shape('brick wall'))).toBe('plain');
    expect(heightOf(shape('ground'))).toBe(GROUND_HEIGHT);
  });
});
