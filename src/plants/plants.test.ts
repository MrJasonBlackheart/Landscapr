import { describe, expect, it } from 'vitest';
import { PLANTS } from './data';
import { climateFromDaily, regionFromLatLon, regionOfState, zoneFromMinF, zoneLabel } from './climate';
import { isNative, matchPlants, seasonHours, sunFit } from './match';

describe('plant matching', () => {
  it('rates sun fit with an hour of tolerance', () => {
    const hosta = PLANTS.find((p) => p.id === 'hosta')!;
    expect(sunFit(hosta, 2)).toBe(1);
    expect(sunFit(hosta, 4.5)).toBe(0.5);
    expect(sunFit(hosta, 8)).toBe(0);
  });

  it('keeps only plants for the spot\'s sun and zone, natives first', () => {
    const r = matchPlants(PLANTS, { sunHours: 8, zone: 5, region: 'midwest' });
    expect(r.length).toBeGreaterThan(5);
    for (const m of r) {
      expect(sunFit(m.plant, 8)).toBeGreaterThan(0);
      expect(m.plant.zones[0]).toBeLessThanOrEqual(5);
      expect(m.plant.zones[1]).toBeGreaterThanOrEqual(5);
    }
    expect(r[0].native).toBe(true);
    expect(r.find((m) => m.plant.id === 'hosta')).toBeUndefined();
    expect(r.find((m) => m.plant.id === 'lavender')).toBeDefined();
  });

  it('applies type, native-only, edible, bloom and text filters', () => {
    expect(matchPlants(PLANTS, { type: 'herb' }).every((m) => m.plant.type === 'herb')).toBe(true);
    const nat = matchPlants(PLANTS, { nativeOnly: true, region: 'pacific' });
    expect(nat.length).toBeGreaterThan(0);
    expect(nat.every((m) => isNative(m.plant, 'pacific'))).toBe(true);
    expect(matchPlants(PLANTS, { nativeOnly: true, region: null })).toHaveLength(0);
    expect(matchPlants(PLANTS, { edible: true }).every((m) => m.plant.edible)).toBe(true);
    expect(matchPlants(PLANTS, { bloomMonth: 10 }).every((m) => m.plant.bloom && m.plant.bloom[0] <= 10 && m.plant.bloom[1] >= 10)).toBe(true);
    expect(matchPlants(PLANTS, { text: 'tomato' })[0].plant.id).toBe('tomato');
  });

  it('averages the growing season by hemisphere', () => {
    const months = [1, 1, 1, 5, 5, 5, 5, 5, 5, 9, 9, 9];
    expect(seasonHours(months, 40)).toBe(5);
    expect(seasonHours(months, -33)).toBe((9 * 3 + 1 * 3) / 6);
  });
});

describe('climate', () => {
  it('maps coldest temperature to a half-zone', () => {
    expect(zoneLabel(zoneFromMinF(3))).toBe('7a');
    expect(zoneLabel(zoneFromMinF(-12))).toBe('5b');
    expect(zoneLabel(zoneFromMinF(-3))).toBe('6b');
  });

  it('derives zone and frost dates from daily lows', () => {
    const dates: string[] = [];
    const mins: number[] = [];
    for (const y of [2021, 2022]) {
      for (const [d, t] of [[`${y}-01-15`, -16], [`${y}-04-10`, -1], [`${y}-04-20`, 5], [`${y}-10-20`, -1], [`${y}-07-01`, 15]] as const) {
        dates.push(d);
        mins.push(t);
      }
    }
    const c = climateFromDaily(dates, mins);
    expect(zoneLabel(c.zone!)).toBe('7a');
    expect(c.lastFrost).toBe('Apr 10');
    expect(c.firstFrost).toBe('Oct 20');
  });

  it('finds regions from state names and coordinates', () => {
    expect(regionOfState('Oregon')).toBe('northwest');
    expect(regionOfState('Mars')).toBeNull();
    expect(regionFromLatLon(40.7, -74)).toBe('northeast');
    expect(regionFromLatLon(51.5, -0.1)).toBeNull();
  });
});
