import { climateFromDaily, estimateZone, regionFromLatLon, regionOfState, type Site } from './climate';

const key = (lat: number, lon: number) => `landscapr:site:${lat.toFixed(1)},${lon.toFixed(1)}`;
const mem = new Map<string, Site>();

const estimate = (lat: number, lon: number): Site => ({
  zone: estimateZone(lat), lastFrost: null, firstFrost: null, state: null, region: regionFromLatLon(lat, lon), source: 'estimate',
});

/** Zone, frost dates and US region for a location. Cached per ~10 km; falls back to a latitude estimate when offline. */
export async function loadSite(lat: number, lon: number): Promise<Site> {
  const k = key(lat, lon);
  const hit = mem.get(k);
  if (hit) return hit;
  try {
    const saved = localStorage.getItem(k);
    if (saved) {
      const s: Site = JSON.parse(saved);
      mem.set(k, s);
      return s;
    }
  } catch {
    /* ignore */
  }
  const site = estimate(lat, lon);
  try {
    const t = await fetch(
      `https://archive-api.open-meteo.com/v1/archive?latitude=${lat}&longitude=${lon}&start_date=2014-01-01&end_date=2023-12-31&daily=temperature_2m_min&timezone=auto`,
    ).then((r) => r.json());
    Object.assign(site, climateFromDaily(t.daily.time, t.daily.temperature_2m_min, lat >= 0), { source: 'measured' });
  } catch {
    /* keep the estimate */
  }
  try {
    const p = await fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=5&lat=${lat}&lon=${lon}`).then((r) => r.json());
    if (p.address?.country_code === 'us') {
      site.state = p.address.state ?? null;
      site.region = regionOfState(p.address.state) ?? site.region;
    } else if (p.address?.country_code) {
      site.region = null;
    }
  } catch {
    /* keep the coarse region */
  }
  mem.set(k, site);
  // Only a complete lookup is kept across visits.
  if (site.source === 'measured') {
    try {
      localStorage.setItem(k, JSON.stringify(site));
    } catch {
      /* not cached */
    }
  }
  return site;
}
