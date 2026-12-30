import { describe, expect, it } from 'vitest';
import { defaultPlan } from '../model/plan';
import { fromFileText, toFileText } from './share';

describe('plan files', () => {
  it('round-trips a plan and drops the background photo', () => {
    const plan = { ...defaultPlan(), background: { id: 'x' } as never };
    const back = fromFileText(toFileText('Back yard', plan))!;
    expect(back.name).toBe('Back yard');
    expect(back.plan.objects).toEqual(plan.objects);
    expect(back.plan.background).toBeNull();
  });
  it('rejects files that are not plans', () => {
    expect(fromFileText('not json')).toBeNull();
    expect(fromFileText('{"v":1,"name":"x","plan":{}}')).toBeNull();
    expect(fromFileText('{"hello":1}')).toBeNull();
  });
});
