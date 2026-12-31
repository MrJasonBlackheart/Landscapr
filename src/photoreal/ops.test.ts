import { describe, expect, it } from 'vitest';
import { defaultPlan, type ShapeObject } from '../model/plan';
import { applyOps, parseCommand, validateOps, type Ctx } from './ops';

const patio: ShapeObject = { id: 'p', type: 'shape', kind: 'rect', x: 0, y: 0, w: 4, h: 3, label: 'Patio', surface: 'paving', locked: false };
const plan = { ...defaultPlan(), objects: [patio] };
let n = 0;
const ctx: Ctx = { center: { x: 10, y: 10 }, step: 0.3048, newId: () => `n${n++}` };

describe('plan edit ops', () => {
  it('turns plain English into validated ops and applies them', () => {
    const { ops } = parseCommand('Make the patio brick', plan);
    expect(ops).toEqual([{ op: 'update', id: 'p', set: { surface: 'brick' } }]);
    const { ok, errors } = validateOps(plan, ops);
    expect(errors).toEqual([]);
    expect(applyOps(plan, ok, ctx).plan.objects[0]).toMatchObject({ surface: 'brick' });
  });

  it('converts distances from the plan unit and sets 3D height', () => {
    const { ops } = parseCommand('set the patio to 3 ft tall', plan);
    const out = applyOps(plan, validateOps(plan, ops).ok, ctx).plan.objects[0] as ShapeObject;
    expect(out.height).toBeCloseTo(0.9144);
    expect(out.heightEdited).toBe(true);
  });

  it('moves, adds and removes', () => {
    const moved = parseCommand('move the patio 2 m east', plan).ops;
    expect((applyOps(plan, moved, ctx).plan.objects[0] as ShapeObject).x).toBeCloseTo(2);
    const added = applyOps(plan, parseCommand('add a pergola called Shade', plan).ops, ctx);
    expect(added.plan.objects).toHaveLength(2);
    expect(added.touched).toHaveLength(1);
    expect((added.plan.objects[1] as ShapeObject).label).toBe('Shade');
    const plain = applyOps(plan, parseCommand('add a pergola', plan).ops, ctx).plan.objects[1] as ShapeObject;
    expect(plain.label).toBeDefined();
    expect(applyOps(plan, parseCommand('delete the patio', plan).ops, ctx).plan.objects).toHaveLength(0);
  });

  it('rejects bad or stale ops instead of applying them', () => {
    const bad = validateOps(plan, [
      { op: 'update', id: 'p', set: { surface: 'lava' as never } },
      { op: 'update', id: 'gone', set: { height: 1 } },
      { op: 'update', id: 'p', set: { w: -3 } },
      { op: 'add', preset: 'spaceship' },
    ]);
    expect(bad.ok).toEqual([]);
    expect(bad.errors).toHaveLength(4);
  });

  it('does not guess when a name is missing or ambiguous', () => {
    expect(parseCommand('delete the fountain', plan).ops).toEqual([]);
    const two = { ...plan, objects: [patio, { ...patio, id: 'q' }] };
    expect(parseCommand('delete the patio', two).ops).toEqual([]);
  });
});
