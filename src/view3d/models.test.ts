import { describe, expect, it } from 'vitest';
import { modelFor } from './models';

describe('modelFor', () => {
  it('matches keywords case-insensitively', () => {
    expect(modelFor('My Greenhouse')?.id).toBe('greenhouse');
    expect(modelFor('Weber BBQ')?.id).toBe('grill');
    expect(modelFor('Japanese Maple')?.id).toBe('tree');
  });
  it('prefers the more specific model and ignores unknown labels', () => {
    expect(modelFor('fire pit')?.id).toBe('fire pit');
    expect(modelFor('picnic table')?.id).toBe('picnic table');
    expect(modelFor('Back lawn')).toBeNull();
    expect(modelFor('')).toBeNull();
  });
});
