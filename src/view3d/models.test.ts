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

import { canUpgrade, matchAssetFor, matchAsset } from './polyhaven';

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
  it('falls back to synonyms and tags', () => {
    const c = [
      { id: 'stone_fire_pit', name: 'Stone Fire Pit', tags: ['outdoor'] },
      { id: 'kettle_grill', name: 'Kettle Grill', tags: ['barbecue', 'outdoor'] },
      { id: 'sofa_01', name: 'Sofa 01', tags: ['furniture', 'couch'] },
    ];
    expect(matchAsset('BBQ', c)?.id).toBe('kettle_grill');
    expect(matchAsset('couch', c)?.id).toBe('sofa_01');
    expect(matchAsset('spaceship', c)).toBeNull();
  });
});

describe('Poly Haven guards', () => {
  const cat = [
    { id: 'wooden_barrel', name: 'Wooden Barrel', tags: ['garage', 'roof', 'rock'] },
    { id: 'masonry_heater', name: 'Scandinavian Masonry Heater', tags: ['fireplace'] },
    { id: 'stone_fire_pit', name: 'Stone Fire Pit', tags: ['fireplace'] },
  ] as never;
  it('does not match on tags alone', () => {
    expect(matchAsset('Garage', cat)).toBeNull();
    expect(matchAsset('Roof', cat)).toBeNull();
  });
  it('finds a fireplace as a masonry heater, not a fire pit', () => {
    expect(matchAsset('Fireplace', cat)?.id).toBe('masonry_heater');
  });
  it('prefers a model made of the chosen material', () => {
    const c = [
      { id: 'fireplace_plain', name: 'Fireplace Plain', tags: ['stone'] },
      { id: 'fireplace_brick', name: 'Brick Fireplace', tags: [] },
    ];
    expect(matchAssetFor('Fireplace', 'brick', c)?.id).toBe('fireplace_brick');
    expect(matchAssetFor('Fireplace', 'wood', c)?.id).not.toBeUndefined();
  });
  it('keeps structures and chosen surfaces on built-ins', () => {
    expect(canUpgrade('Garage', 'plain')).toBe(false);
    expect(canUpgrade('Roof', 'roof')).toBe(false);
    expect(canUpgrade('Fireplace', 'brick')).toBe(true);
    expect(canUpgrade('Wall', 'brick')).toBe(false);
    expect(canUpgrade('Chair', 'plain')).toBe(true);
  });
});
