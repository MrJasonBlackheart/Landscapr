/** Equirect panoramas must wrap: the left and right edges meet behind the viewer. These helpers measure and repair that join. */

/** Mean absolute colour difference (0-255) between the last and first pixel columns. */
export function seamScore(px: Uint8ClampedArray, w: number, h: number): number {
  let sum = 0;
  for (let y = 0; y < h; y++) {
    const a = (y * w) * 4;
    const b = (y * w + w - 1) * 4;
    for (let c = 0; c < 3; c++) sum += Math.abs(px[a + c] - px[b + c]);
  }
  return sum / (h * 3);
}

/** Cross-fades `band` columns on each side toward their shared average so the wrap is continuous. Edits in place. */
export function blendSeam(px: Uint8ClampedArray, w: number, h: number, band = Math.round(w / 32)): void {
  band = Math.max(1, Math.min(band, Math.floor(w / 2)));
  for (let y = 0; y < h; y++) {
    const row = y * w * 4;
    const left = row + 0;
    const right = row + (w - 1) * 4;
    for (let c = 0; c < 3; c++) {
      const mid = (px[left + c] + px[right + c]) / 2;
      const dl = mid - px[left + c];
      const dr = mid - px[right + c];
      for (let i = 0; i < band; i++) {
        const k = 1 - i / band;
        px[left + i * 4 + c] += dl * k;
        px[right - i * 4 + c] += dr * k;
      }
    }
  }
}

/** Re-encodes the panorama with the seam blended when it is visibly off. */
export async function repairSeam(blob: Blob, threshold = 6): Promise<Blob> {
  const bmp = await createImageBitmap(blob);
  const c = document.createElement('canvas');
  c.width = bmp.width;
  c.height = bmp.height;
  const g = c.getContext('2d', { willReadFrequently: true })!;
  g.drawImage(bmp, 0, 0);
  bmp.close();
  const img = g.getImageData(0, 0, c.width, c.height);
  if (seamScore(img.data, c.width, c.height) <= threshold) return blob;
  blendSeam(img.data, c.width, c.height);
  g.putImageData(img, 0, 0);
  return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('encode'))), 'image/jpeg', 0.92));
}
