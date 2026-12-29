export interface SunSettings {
  lat: number;
  lon: number;
  /** Local calendar date, YYYY-MM-DD. */
  date: string;
}

export interface SunPos {
  /** Degrees clockwise from north. */
  azimuth: number;
  /** Degrees above the horizon (no refraction). */
  altitude: number;
}

const RAD = Math.PI / 180;
const mod = (a: number, n: number) => ((a % n) + n) % n;

/** Sun position for a UTC instant at a place (low-precision solar coordinates, good to ~0.1°). */
export function sunPosition(date: Date, lat: number, lon: number): SunPos {
  const n = date.getTime() / 86400000 + 2440587.5 - 2451545.0;
  const L = mod(280.46 + 0.9856474 * n, 360);
  const g = mod(357.528 + 0.9856003 * n, 360) * RAD;
  const lambda = (L + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * RAD;
  const eps = (23.439 - 4e-7 * n) * RAD;
  const ra = Math.atan2(Math.cos(eps) * Math.sin(lambda), Math.cos(lambda));
  const dec = Math.asin(Math.sin(eps) * Math.sin(lambda));
  const gmst = mod(280.46061837 + 360.98564736629 * n, 360);
  const H = (gmst + lon) * RAD - ra;
  const phi = lat * RAD;
  const alt = Math.asin(Math.sin(phi) * Math.sin(dec) + Math.cos(phi) * Math.cos(dec) * Math.cos(H));
  const az = Math.atan2(Math.sin(H), Math.cos(H) * Math.sin(phi) - Math.tan(dec) * Math.cos(phi)) + Math.PI;
  return { azimuth: mod(az / RAD, 360), altitude: alt / RAD };
}

/** The instant `minutes` after local midnight on `date` (uses this device's time zone, DST included). */
export function atLocalMinutes(date: string, minutes: number): Date {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(y, m - 1, d, 0, Math.round(minutes));
}

export const sunAt = (s: SunSettings, minutes: number): SunPos => sunPosition(atLocalMinutes(s.date, minutes), s.lat, s.lon);

export function todayISO(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export const defaultSun = (): SunSettings => ({ lat: 40, lon: -95, date: todayISO() });

export function clockLabel(minutes: number): string {
  const m = Math.round(minutes) % 1440;
  const h = Math.floor(m / 60);
  return `${h % 12 || 12}:${String(m % 60).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
}

export interface SunTimes {
  /** Minutes after local midnight, or null when the sun doesn't cross the horizon that day. */
  sunrise: number | null;
  sunset: number | null;
  /** Set when there's no sunrise/sunset: the sun stays up or never rises. */
  polar: 'up' | 'down' | null;
}

/** Sunrise and sunset as the sun's center crossing -0.833° (standard, includes refraction and the sun's radius). */
export function sunTimes(s: SunSettings): SunTimes {
  const H = -0.833;
  let sunrise: number | null = null;
  let sunset: number | null = null;
  let prev = sunAt(s, 0).altitude;
  const start = prev;
  for (let m = 1; m <= 1439; m++) {
    const alt = sunAt(s, m).altitude;
    if (prev < H && alt >= H && sunrise === null) sunrise = m;
    if (prev >= H && alt < H && sunset === null) sunset = m;
    prev = alt;
  }
  const polar = sunrise === null && sunset === null ? (start >= H ? 'up' : 'down') : null;
  return { sunrise, sunset, polar };
}
