import { describe, expect, it } from 'vitest';
import { clockLabel, sunPosition, sunTimes } from './sun';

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

describe('sunTimes', () => {
  const hours = (t: { sunrise: number | null; sunset: number | null }) => (((t.sunset! - t.sunrise!) % 1440) + 1440) % 1440 / 60;
  it('gives ~15h days at 40°N in June and ~9h in December', () => {
    const june = sunTimes({ lat: 40, lon: -95, date: '2026-06-21' });
    const dec = sunTimes({ lat: 40, lon: -95, date: '2026-12-21' });
    expect(hours(june)).toBeGreaterThan(14.5);
    expect(hours(june)).toBeLessThan(15.5);
    expect(hours(dec)).toBeGreaterThan(8.5);
    expect(hours(dec)).toBeLessThan(9.8);
  });
  it('reports polar day and night', () => {
    expect(sunTimes({ lat: 80, lon: 0, date: '2026-06-21' }).polar).toBe('up');
    expect(sunTimes({ lat: 80, lon: 0, date: '2026-12-21' }).polar).toBe('down');
  });
});
