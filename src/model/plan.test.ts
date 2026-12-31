import { describe, expect, it } from 'vitest';
import { GROUND_HEIGHT, isPlainLabel, shownLabel, basesOf, drawOrder, heightOf, isGround, surfaceOf, nextViewpointName, withoutViewpoint, defaultPlan, type ShapeObject } from './plan';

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

describe('layers and raised shapes', () => {
  const at = (id: string, over: Partial<ShapeObject>): ShapeObject => ({ ...shape(''), id, w: 4, h: 4, ...over });
  it('stacks a higher layer on top of what it overlaps', () => {
    const gravel = at('g', { surface: 'gravel', height: 0.1 });
    const brick = at('b', { surface: 'brick', height: 0.05, layer: 1 });
    expect(basesOf([brick, gravel]).get('b')).toBeCloseTo(0.1);
    expect(basesOf([brick, { ...gravel, x: 10 }]).get('b')).toBe(0);
  });
  it('uses raised over stacking and defaults roofs to 8 ft', () => {
    expect(basesOf([at('r', { surface: 'roof' })]).get('r')).toBeCloseTo(2.44);
    expect(basesOf([at('p', { raised: 3, layer: 1 })]).get('p')).toBe(3);
  });
  it('paints raised shapes above lower ones regardless of creation order', () => {
    const order = drawOrder([at('overhang', { raised: 2.4 }), at('cement', { surface: 'cement' })]).map((s) => s.id);
    expect(order).toEqual(['cement', 'overhang']);
  });
  it('paints by layer, ground first within a layer', () => {
    const order = drawOrder([at('a', { layer: 1 }), at('b', { label: 'ground' }), at('c', {})]).map((s) => s.id);
    expect(order).toEqual(['b', 'c', 'a']);
  });
});

describe('_0 label suffix', () => {
  it('opts out of models and is hidden from the shown label', () => {
    expect(isPlainLabel('Fireplace_0')).toBe(true);
    expect(isPlainLabel('Fireplace')).toBe(false);
    expect(shownLabel('Fireplace_0')).toBe('Fireplace');
    expect(isGround(shape('ground_0'))).toBe(true);
  });
});

describe('roof elevation', () => {
  const at = (id: string, p: Partial<ShapeObject>): ShapeObject => ({ ...shape('x'), id, ...p });
  it('rests an unraised roof on top of the building under it', () => {
    const house = at('house', { w: 4, h: 4, height: 3.5 });
    const roof = at('roof', { w: 4, h: 4, surface: 'roof' });
    expect(basesOf([house, roof]).get('roof')).toBe(3.5);
    expect(basesOf([roof, { ...house, height: 5 }]).get('roof')).toBe(5);
  });
  it('keeps the default height with nothing underneath and honours an explicit elevation', () => {
    expect(basesOf([at('roof', { surface: 'roof' })]).get('roof')).toBe(2.44);
    expect(basesOf([at('house', { height: 3.5 }), at('roof', { surface: 'roof', raised: 4 })]).get('roof')).toBe(4);
  });
});

describe('viewpoints', () => {
  it('names new viewpoints without clashing', () => {
    const vp = (n: number) => ({ id: `v${n}`, name: `Viewpoint ${n}`, x: 0, y: 0, eye: 1.6 });
    expect(nextViewpointName([])).toBe('Viewpoint 1');
    expect(nextViewpointName([vp(2)])).toBe('Viewpoint 3');
  });
  it('unlinks photos when a viewpoint is removed', () => {
    const plan = { ...defaultPlan(), viewpoints: [{ id: 'a', name: 'A', x: 0, y: 0, eye: 1.6 }], photos: [{ id: 'p', kind: 'space' as const, name: 'p', viewpointId: 'a' }] };
    const out = withoutViewpoint(plan, 'a');
    expect(out.viewpoints).toEqual([]);
    expect(out.photos?.[0].viewpointId).toBeUndefined();
  });
});
