/** Cube-face to equirectangular math. Plan north is -z, east is +x, so the image center faces north. */
export type V3 = [number, number, number];

/** Camera look direction and up vector of each cube face. */
export const FACES: { forward: V3; up: V3 }[] = [
  { forward: [1, 0, 0], up: [0, 1, 0] },
  { forward: [-1, 0, 0], up: [0, 1, 0] },
  { forward: [0, 1, 0], up: [0, 0, 1] },
  { forward: [0, -1, 0], up: [0, 0, -1] },
  { forward: [0, 0, 1], up: [0, 1, 0] },
  { forward: [0, 0, -1], up: [0, 1, 0] },
];

const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/** The viewing direction for a point (u, v in 0..1) on the panorama. */
export function dirAt(u: number, v: number): V3 {
  const lon = (u - 0.5) * 2 * Math.PI;
  const lat = (0.5 - v) * Math.PI;
  return [Math.sin(lon) * Math.cos(lat), Math.sin(lat), -Math.cos(lon) * Math.cos(lat)];
}

/** Which face sees direction `d`, and where on it (s, t in 0..1, origin top-left). */
export function faceSample(d: V3): { face: number; s: number; t: number } {
  const a = d.map(Math.abs);
  const axis = a[0] >= a[1] && a[0] >= a[2] ? 0 : a[1] >= a[2] ? 1 : 2;
  const face = axis * 2 + (d[axis] >= 0 ? 0 : 1);
  const { forward, up } = FACES[face];
  const right = cross(forward, up);
  const f = dot(d, forward);
  return { face, s: (dot(d, right) / f + 1) / 2, t: (1 - dot(d, up) / f) / 2 };
}

/** Compass bearing (0 = north, clockwise) from one plan point to another, for placing jump markers. */
export const bearing = (from: { x: number; y: number }, to: { x: number; y: number }): number => Math.atan2(to.x - from.x, -(to.y - from.y));

/** Resamples six square face images (RGBA, `size` px) into a 2:1 equirectangular RGBA image. */
export function toEquirect(faces: Uint8ClampedArray[], size: number, width: number): ImageData {
  const height = width / 2;
  const out = new ImageData(width, height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const { face, s, t } = faceSample(dirAt((x + 0.5) / width, (y + 0.5) / height));
      const px = Math.min(size - 1, Math.max(0, Math.floor(s * size)));
      const py = Math.min(size - 1, Math.max(0, Math.floor(t * size)));
      const i = (py * size + px) * 4;
      const o = (y * width + x) * 4;
      const src = faces[face];
      out.data[o] = src[i];
      out.data[o + 1] = src[i + 1];
      out.data[o + 2] = src[i + 2];
      out.data[o + 3] = 255;
    }
  }
  return out;
}
