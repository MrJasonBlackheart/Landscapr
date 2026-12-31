import type { Plant, PlantType, Region, Water } from './data';

export interface Query {
  text?: string;
  type?: PlantType | null;
  /** Direct-sun hours per day at the spot; plants that can't take it are left out. */
  sunHours?: number | null;
  water?: Water | null;
  height?: 'short' | 'medium' | 'tall' | null;
  bloomMonth?: number | null;
  edible?: boolean;
  nativeOnly?: boolean;
  /** Hardiness zone (7 = 7a, 7.5 = 7b); plants outside their range are left out. */
  zone?: number | null;
  region?: Region | null;
}

/** 1 = inside the plant's sun range, 0.5 = within an hour of it, 0 = no. */
export function sunFit(p: Pick<Plant, 'sun'>, hours: number): 0 | 0.5 | 1 {
  const [lo, hi] = p.sun;
  if (hours >= lo && hours <= hi) return 1;
  return hours >= lo - 1 && hours <= hi + 1 ? 0.5 : 0;
}

export const zoneFits = (p: Pick<Plant, 'zones'>, zone: number): boolean => Math.floor(zone) >= p.zones[0] && Math.floor(zone) <= p.zones[1];
export const isNative = (p: Pick<Plant, 'native'>, region: Region | null | undefined): boolean => !!region && p.native.includes(region);

const heightBand = (m: number) => (m < 0.5 ? 'short' : m <= 1.5 ? 'medium' : 'tall');
const inBloom = (p: Plant, m: number) => !!p.bloom && (p.bloom[0] <= p.bloom[1] ? m >= p.bloom[0] && m <= p.bloom[1] : m >= p.bloom[0] || m <= p.bloom[1]);

export interface Match {
  plant: Plant;
  native: boolean;
  score: number;
}

/** Plants that satisfy every filter, best fit first: sun fit, then natives, then name. */
export function matchPlants(plants: Plant[], q: Query): Match[] {
  const text = q.text?.trim().toLowerCase();
  const out: Match[] = [];
  for (const p of plants) {
    if (text && !`${p.name} ${p.latin}`.toLowerCase().includes(text)) continue;
    if (q.type && p.type !== q.type) continue;
    if (q.water && p.water !== q.water) continue;
    if (q.height && heightBand(p.height) !== q.height) continue;
    if (q.bloomMonth && !inBloom(p, q.bloomMonth)) continue;
    if (q.edible && !p.edible) continue;
    const native = isNative(p, q.region);
    if (q.nativeOnly && !native) continue;
    if (q.zone != null && !zoneFits(p, q.zone)) continue;
    let fit = 1;
    if (q.sunHours != null) {
      fit = sunFit(p, q.sunHours);
      if (!fit) continue;
    }
    out.push({ plant: p, native, score: fit * 2 + (native ? 0.5 : 0) });
  }
  return out.sort((a, b) => b.score - a.score || a.plant.name.localeCompare(b.plant.name));
}

/** Average daily sun over the growing season (Apr-Sep, or Oct-Mar south of the equator) from 12 monthly values. */
export function seasonHours(months: number[], lat: number): number {
  const idx = lat >= 0 ? [3, 4, 5, 6, 7, 8] : [9, 10, 11, 0, 1, 2];
  return idx.reduce((a, i) => a + months[i], 0) / idx.length;
}
