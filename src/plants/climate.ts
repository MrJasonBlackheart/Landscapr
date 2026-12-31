import type { Region } from './data';

export interface Site {
  /** USDA hardiness zone as a number with halves: 7 = 7a, 7.5 = 7b. */
  zone: number | null;
  /** Average last spring and first fall frost as "Apr 12"; null when frost is rare or the hemisphere isn't covered. */
  lastFrost: string | null;
  firstFrost: string | null;
  state: string | null;
  region: Region | null;
  /** 'measured' comes from 10 years of daily temperatures; 'estimate' is a latitude guess used offline. */
  source: 'measured' | 'estimate';
}

export const zoneFromMinF = (minF: number): number => {
  const z = (minF + 60) / 5;
  return Math.max(1, Math.min(13.5, 1 + Math.floor(z) / 2));
};
export const zoneLabel = (z: number): string => `${Math.floor(z)}${z % 1 ? 'b' : 'a'}`;

/** Rough zone from latitude alone, for when the temperature lookup is unavailable. */
export const estimateZone = (lat: number): number => Math.max(1, Math.min(13, Math.round((17.75 - 0.29 * Math.abs(lat)) * 2) / 2));

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const dayOfYear = (d: string) => Math.floor((Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10)) - Date.UTC(+d.slice(0, 4), 0, 0)) / 864e5);
function doyLabel(doy: number): string {
  const d = new Date(Date.UTC(2001, 0, doy));
  return `${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}`;
}

/** Hardiness zone and frost dates from daily minimum temperatures (°C). The zone uses the average yearly coldest day. */
export function climateFromDaily(dates: string[], minsC: (number | null)[], north = true): Pick<Site, 'zone' | 'lastFrost' | 'firstFrost'> {
  const years = new Map<string, { min: number; last?: number; first?: number }>();
  dates.forEach((d, i) => {
    const t = minsC[i];
    if (t === null || t === undefined) return;
    const y = d.slice(0, 4);
    const e = years.get(y) ?? { min: Infinity };
    e.min = Math.min(e.min, t);
    if (t <= 0) {
      const doy = dayOfYear(d);
      if (doy < 196) e.last = doy;
      else e.first ??= doy;
    }
    years.set(y, e);
  });
  const full = [...years.values()].filter((e) => isFinite(e.min));
  if (!full.length) return { zone: null, lastFrost: null, firstFrost: null };
  const avgMinF = (full.reduce((a, e) => a + e.min, 0) / full.length) * 1.8 + 32;
  const mean = (xs: number[]) => (xs.length >= full.length / 2 ? doyLabel(Math.round(xs.reduce((a, b) => a + b, 0) / xs.length)) : null);
  return {
    zone: zoneFromMinF(avgMinF),
    lastFrost: north ? mean(full.flatMap((e) => (e.last ? [e.last] : []))) : null,
    firstFrost: north ? mean(full.flatMap((e) => (e.first ? [e.first] : []))) : null,
  };
}

const REGION_STATES: Record<Region, string[]> = {
  northeast: ['Maine', 'New Hampshire', 'Vermont', 'Massachusetts', 'Rhode Island', 'Connecticut', 'New York', 'New Jersey', 'Pennsylvania', 'Delaware', 'Maryland', 'District of Columbia'],
  southeast: ['Virginia', 'West Virginia', 'North Carolina', 'South Carolina', 'Georgia', 'Florida', 'Alabama', 'Mississippi', 'Louisiana', 'Tennessee', 'Kentucky', 'Arkansas'],
  midwest: ['Ohio', 'Indiana', 'Illinois', 'Michigan', 'Wisconsin', 'Minnesota', 'Iowa', 'Missouri'],
  plains: ['North Dakota', 'South Dakota', 'Nebraska', 'Kansas', 'Oklahoma'],
  southwest: ['Texas', 'New Mexico', 'Arizona', 'Nevada'],
  mountain: ['Colorado', 'Utah', 'Wyoming', 'Montana', 'Idaho'],
  northwest: ['Washington', 'Oregon'],
  pacific: ['California'],
};
export const regionOfState = (state: string): Region | null =>
  (Object.keys(REGION_STATES) as Region[]).find((r) => REGION_STATES[r].includes(state)) ?? null;

/** Coarse region from coordinates, used only when the place-name lookup fails. Contiguous US only. */
export function regionFromLatLon(lat: number, lon: number): Region | null {
  if (lat < 24 || lat > 49.5 || lon < -125 || lon > -66.5) return null;
  if (lon < -120) return lat > 42 ? 'northwest' : 'pacific';
  if (lon < -104) return lat < 37 ? 'southwest' : 'mountain';
  if (lon < -94) return lat < 31 ? 'southwest' : 'plains';
  if (lon < -80 && lat > 37) return 'midwest';
  return lat > 39.5 ? 'northeast' : 'southeast';
}
