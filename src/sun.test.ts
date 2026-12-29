import { describe, expect, it } from 'vitest';
import { clockLabel, sunPosition } from './sun';

describe('sunPosition', () => {
  it('is overhead at the equator on the equinox at noon', () => {
    expect(sunPosition(new Date(Date.UTC(2026, 2, 20, 12, 0)), 0, 0).altitude).toBeGreaterThan(87);
  });
  it('peaks at 90 - lat + 23.4 due south on the June solstice', () => {
    const p = sunPosition(new Date(Date.UTC(2026, 5, 21, 12, 0)), 40, 0);
    expect(p.altitude).toBeCloseTo(73.4, 0);
    expect(p.azimuth).toBeGreaterThan(175);
    expect(p.azimuth).toBeLessThan(185);
  });
  it('rises in the east and is below the horizon at midnight', () => {
    expect(sunPosition(new Date(Date.UTC(2026, 2, 20, 6, 0)), 0, 0).azimuth).toBeCloseTo(90, -1);
    expect(sunPosition(new Date(Date.UTC(2026, 5, 21, 0, 0)), 40, 0).altitude).toBeLessThan(0);
  });
});

describe('clockLabel', () => {
  it('formats 12-hour time', () => {
    expect(clockLabel(0)).toBe('12:00 AM');
    expect(clockLabel(13 * 60 + 5)).toBe('1:05 PM');
  });
});
