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

import { matchAsset } from './polyhaven';

describe('matchAsset', () => {
  const cat = [
    { id: 'painted_wooden_chair_01', name: 'Painted Wooden Chair 01' },
    { id: 'ceramic_pot', name: 'Ceramic Pot' },
    { id: 'wooden_crate_02', name: 'Wooden Crate 02' },
  ];
  it('matches labels to catalog names, ignoring plurals and numbers', () => {
    expect(matchAsset('Chairs', cat)?.id).toBe('painted_wooden_chair_01');
    expect(matchAsset('ceramic pot', cat)?.id).toBe('ceramic_pot');
    expect(matchAsset('Patio', cat)).toBeNull();
  });
});
