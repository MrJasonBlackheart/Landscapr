import { delFile, getFile, putFile } from './image';

/** Reference photos are stored on this device only (IndexedDB), downscaled so uploads to the AI stay small. */
const MAX_EDGE = 1600;
const key = (id: string) => `photo:${id}`;

/** Scales so the longest edge is at most `max`, never enlarging. */
export function fitEdge(w: number, h: number, max = MAX_EDGE): { w: number; h: number } {
  const k = Math.min(1, max / Math.max(w, h));
  return { w: Math.max(1, Math.round(w * k)), h: Math.max(1, Math.round(h * k)) };
}

export async function savePhoto(id: string, file: Blob): Promise<void> {
  const bmp = await createImageBitmap(file);
  const { w, h } = fitEdge(bmp.width, bmp.height);
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  c.getContext('2d')!.drawImage(bmp, 0, 0, w, h);
  bmp.close();
  const blob = await new Promise<Blob>((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('encode'))), 'image/jpeg', 0.85));
  await putFile(key(id), blob);
}

export const loadPhoto = (id: string) => getFile(key(id));
export const deletePhoto = (id: string) => delFile(key(id));
