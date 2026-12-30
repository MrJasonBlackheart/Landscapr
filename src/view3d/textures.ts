import type { Surface } from '../model/plan';
import { CanvasTexture, RepeatWrapping, SRGBColorSpace, TextureSource } from 'three';
import rockUrl from '../assets/textures/rock.jpg';
import brickUrl from '../assets/textures/brick.jpg';
import flagstoneUrl from '../assets/textures/flagstone.jpg';
import turfUrl from '../assets/textures/turf.jpg';

/** Poly Haven (CC0) photo textures, downscaled. The procedural texture shows until the photo loads. */
const PHOTOS: Partial<Record<TextureKind, string>> = { rock: rockUrl, brick: brickUrl, flagstone: flagstoneUrl, turf: turfUrl };

/** Meters covered by one texture tile. */
export const TILE = 1.5;
const SIZE = 256;

export type TextureKind = Surface | 'ground' | 'leaf' | 'bark' | 'bush' | 'ivy';

// Deterministic noise so textures look the same on every visit.
function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

const pick = <T,>(r: () => number, a: T[]) => a[Math.floor(r() * a.length)];

function paint(kind: TextureKind): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = SIZE;
  const g = c.getContext('2d')!;
  const r = rng(kind.length * 7919 + kind.charCodeAt(0));
  const fill = (color: string) => {
    g.fillStyle = color;
    g.fillRect(0, 0, SIZE, SIZE);
  };
  // Draw each element 3x3 so the tile wraps seamlessly.
  const wrap = (x: number, y: number, draw: (x: number, y: number) => void) => {
    for (const dx of [-SIZE, 0, SIZE]) for (const dy of [-SIZE, 0, SIZE]) draw(x + dx, y + dy);
  };

  if (kind === 'turf' || kind === 'ground') {
    fill(kind === 'turf' ? '#5f9a4c' : '#6a9a52');
    const greens = ['#4d8a3e', '#6fae57', '#7cbc61', '#548f44', '#8cc46c', '#3f7a35'];
    for (let i = 0; i < 9000; i++) {
      const x = r() * SIZE;
      const y = r() * SIZE;
      const a = (r() - 0.5) * 0.9 - Math.PI / 2;
      const len = 4 + r() * 7;
      g.strokeStyle = pick(r, greens);
      g.lineWidth = 1;
      wrap(x, y, (px, py) => {
        g.beginPath();
        g.moveTo(px, py);
        g.lineTo(px + Math.cos(a) * len, py + Math.sin(a) * len);
        g.stroke();
      });
    }
    if (kind === 'ground') {
      for (let i = 0; i < 40; i++) {
        g.fillStyle = 'rgba(130,105,70,0.10)';
        g.beginPath();
        g.arc(r() * SIZE, r() * SIZE, 6 + r() * 14, 0, 7);
        g.fill();
      }
    }
  } else if (kind === 'mulch' || kind === 'soil') {
    fill(kind === 'mulch' ? '#6e4630' : '#5d4331');
    const tones = kind === 'mulch' ? ['#8a5a3c', '#5a3624', '#7d4f33', '#9a6842', '#4a2c1c'] : ['#6f523d', '#4b3626', '#7b5d45', '#3f2d20'];
    for (let i = 0; i < (kind === 'mulch' ? 1800 : 3500); i++) {
      const x = r() * SIZE;
      const y = r() * SIZE;
      const a = r() * Math.PI;
      const l = kind === 'mulch' ? 5 + r() * 9 : 1 + r() * 3;
      g.strokeStyle = pick(r, tones);
      g.lineWidth = kind === 'mulch' ? 2 + r() * 2 : 1.5;
      g.lineCap = 'round';
      wrap(x, y, (px, py) => {
        g.beginPath();
        g.moveTo(px, py);
        g.lineTo(px + Math.cos(a) * l, py + Math.sin(a) * l);
        g.stroke();
      });
    }
  } else if (kind === 'gravel') {
    fill('#9d9a92');
    const tones = ['#c9c5bb', '#b3afa5', '#8f8c84', '#d8d3c7', '#a8a49a', '#7f7c75'];
    for (let i = 0; i < 1400; i++) {
      const x = r() * SIZE;
      const y = r() * SIZE;
      const rad = 1.5 + r() * 3.5;
      const tone = pick(r, tones);
      wrap(x, y, (px, py) => {
        g.fillStyle = 'rgba(40,38,34,0.35)';
        g.beginPath();
        g.arc(px + 0.8, py + 0.8, rad, 0, 7);
        g.fill();
        g.fillStyle = tone;
        g.beginPath();
        g.arc(px, py, rad, 0, 7);
        g.fill();
      });
    }
  } else if (kind === 'cement') {
    fill('#b4b4b0');
    for (let i = 0; i < 6000; i++) {
      const v = 150 + Math.floor(r() * 60);
      g.fillStyle = `rgba(${v},${v},${v - 4},0.35)`;
      g.fillRect(r() * SIZE, r() * SIZE, 1 + r() * 2, 1 + r() * 2);
    }
    g.strokeStyle = 'rgba(70,70,68,0.45)';
    g.lineWidth = 2;
    g.strokeRect(1, 1, SIZE - 2, SIZE - 2);
  } else if (kind === 'paving') {
    fill('#a9abaf');
    const n = 4;
    const t = SIZE / n;
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        const v = 168 + Math.floor(r() * 26);
        g.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
        g.fillRect(i * t + 2, j * t + 2, t - 4, t - 4);
      }
    }
    for (let i = 0; i < 2500; i++) {
      g.fillStyle = `rgba(${r() < 0.5 ? '255,255,255' : '60,60,64'},0.08)`;
      g.fillRect(r() * SIZE, r() * SIZE, 2, 2);
    }
  } else if (kind === 'wood') {
    const n = 8;
    const t = SIZE / n;
    for (let j = 0; j < n; j++) {
      const base = 150 + Math.floor(r() * 40);
      g.fillStyle = `rgb(${base + 25},${base - 10},${base - 55})`;
      g.fillRect(0, j * t, SIZE, t);
      for (let k = 0; k < 14; k++) {
        g.strokeStyle = `rgba(80,45,20,${0.08 + r() * 0.12})`;
        g.lineWidth = 1;
        const y = j * t + 2 + r() * (t - 4);
        g.beginPath();
        g.moveTo(0, y);
        g.bezierCurveTo(SIZE * 0.3, y + (r() - 0.5) * 3, SIZE * 0.7, y + (r() - 0.5) * 3, SIZE, y);
        g.stroke();
      }
      g.fillStyle = 'rgba(40,25,10,0.55)';
      g.fillRect(0, j * t, SIZE, 1.5);
    }
  } else if (kind === 'siding') {
    const n = 8;
    const t = SIZE / n;
    for (let j = 0; j < n; j++) {
      g.fillStyle = '#e6e0d3';
      g.fillRect(0, j * t, SIZE, t);
      const grad = g.createLinearGradient(0, j * t, 0, (j + 1) * t);
      grad.addColorStop(0, 'rgba(0,0,0,0)');
      grad.addColorStop(1, 'rgba(0,0,0,0.12)');
      g.fillStyle = grad;
      g.fillRect(0, j * t, SIZE, t);
    }
  } else if (kind === 'rock') {
    fill('#55534f');
    const tones = ['#8c8982', '#74716b', '#a19d94', '#686560', '#b1ada3', '#7f7b73'];
    for (let i = 0; i < 160; i++) {
      const x = r() * SIZE;
      const y = r() * SIZE;
      const rx = 8 + r() * 14;
      const ry = rx * (0.6 + r() * 0.4);
      const a = r() * Math.PI;
      const tone = pick(r, tones);
      wrap(x, y, (px, py) => {
        g.fillStyle = 'rgba(20,18,16,0.45)';
        g.beginPath();
        g.ellipse(px + 2, py + 2, rx, ry, a, 0, 7);
        g.fill();
        const grad = g.createRadialGradient(px - rx * 0.3, py - ry * 0.3, 1, px, py, rx);
        grad.addColorStop(0, '#ffffff55');
        grad.addColorStop(1, '#00000033');
        g.fillStyle = tone;
        g.beginPath();
        g.ellipse(px, py, rx, ry, a, 0, 7);
        g.fill();
        g.fillStyle = grad;
        g.fill();
      });
    }
  } else if (kind === 'brick') {
    fill('#b9b2a5');
    const rows = 8;
    const cols = 4;
    const bh = SIZE / rows;
    const bw = SIZE / cols;
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) {
        const x = i * bw + (j % 2 ? bw / 2 : 0);
        const red = 150 + Math.floor(r() * 40);
        g.fillStyle = `rgb(${red},${Math.floor(red * 0.42)},${Math.floor(red * 0.32)})`;
        for (const dx of [-SIZE, 0]) g.fillRect(x + dx + 1.5, j * bh + 1.5, bw - 3, bh - 3);
      }
    }
    for (let i = 0; i < 2500; i++) {
      g.fillStyle = `rgba(${r() < 0.5 ? '255,220,200' : '60,25,15'},0.08)`;
      g.fillRect(r() * SIZE, r() * SIZE, 2, 2);
    }
  } else if (kind === 'flagstone') {
    const seeds = Array.from({ length: 14 }, () => ({ x: r() * SIZE, y: r() * SIZE, v: 150 + Math.floor(r() * 45), w: r() }));
    const img = g.createImageData(SIZE, SIZE);
    for (let y = 0; y < SIZE; y++) {
      for (let x = 0; x < SIZE; x++) {
        let d1 = Infinity;
        let d2 = Infinity;
        let near = seeds[0];
        for (const s of seeds)
          for (const dx of [-SIZE, 0, SIZE])
            for (const dy of [-SIZE, 0, SIZE]) {
              const d = Math.hypot(x - s.x - dx, y - s.y - dy);
              if (d < d1) {
                d2 = d1;
                d1 = d;
                near = s;
              } else if (d < d2) d2 = d;
            }
        const gap = d2 - d1 < 3;
        const n = (Math.sin(x * 0.9) * Math.cos(y * 1.3) + 1) * 4;
        const v = gap ? 90 : near.v + n;
        const k = (y * SIZE + x) * 4;
        img.data[k] = v + 8 * near.w;
        img.data[k + 1] = v;
        img.data[k + 2] = v - 14 + 10 * near.w;
        img.data[k + 3] = 255;
      }
    }
    g.putImageData(img, 0, 0);
  } else if (kind === 'leaf' || kind === 'foliage') {
    fill('#3f7f3c');
    const greens = ['#2f6b2f', '#4f9447', '#5fa352', '#377a37', '#6bb25c', '#2a5e2c'];
    for (let i = 0; i < 1600; i++) {
      const x = r() * SIZE;
      const y = r() * SIZE;
      const a = r() * Math.PI * 2;
      g.fillStyle = pick(r, greens);
      wrap(x, y, (px, py) => {
        g.save();
        g.translate(px, py);
        g.rotate(a);
        g.beginPath();
        g.ellipse(0, 0, 5, 2.2, 0, 0, 7);
        g.fill();
        g.restore();
      });
    }
  } else if (kind === 'bush') {
    fill('#2f6a31');
    const greens = ['#25552a', '#3a7d3a', '#2c6330', '#4a8f43', '#1f4a25', '#57a04c'];
    for (let i = 0; i < 2600; i++) {
      const x = r() * SIZE;
      const y = r() * SIZE;
      const a = r() * Math.PI * 2;
      g.fillStyle = pick(r, greens);
      wrap(x, y, (px, py) => {
        g.save();
        g.translate(px, py);
        g.rotate(a);
        g.beginPath();
        g.ellipse(0, 0, 7, 3.4, 0, 0, 7);
        g.fill();
        g.restore();
      });
    }
  } else if (kind === 'ivy') {
    fill('#33582f');
    const greens = ['#3f7a3a', '#5a9a4a', '#2f6a35', '#70b05a', '#274f2b'];
    for (let i = 0; i < 700; i++) {
      const x = r() * SIZE;
      const y = r() * SIZE;
      const a = r() * Math.PI * 2;
      const s = 6 + r() * 5;
      g.fillStyle = pick(r, greens);
      wrap(x, y, (px, py) => {
        g.save();
        g.translate(px, py);
        g.rotate(a);
        g.beginPath(); // heart-shaped leaf
        g.moveTo(0, s);
        g.bezierCurveTo(-s * 1.3, s * 0.2, -s * 0.8, -s, 0, -s * 0.3);
        g.bezierCurveTo(s * 0.8, -s, s * 1.3, s * 0.2, 0, s);
        g.fill();
        g.restore();
      });
    }
  } else if (kind === 'bark') {
    fill('#5b4331');
    for (let i = 0; i < 70; i++) {
      g.strokeStyle = r() < 0.5 ? 'rgba(30,20,12,0.5)' : 'rgba(150,120,90,0.35)';
      g.lineWidth = 1 + r() * 2;
      const x = r() * SIZE;
      g.beginPath();
      g.moveTo(x, 0);
      g.bezierCurveTo(x + (r() - 0.5) * 12, SIZE * 0.3, x + (r() - 0.5) * 12, SIZE * 0.7, x, SIZE);
      g.stroke();
    }
  } else {
    fill('#d3d7cf');
    for (let i = 0; i < 3000; i++) {
      g.fillStyle = `rgba(${r() < 0.5 ? '255,255,255' : '90,95,85'},0.07)`;
      g.fillRect(r() * SIZE, r() * SIZE, 2, 2);
    }
  }
  return c;
}

const cache = new Map<TextureKind, CanvasTexture>();
const photos = new Map<TextureKind, Promise<HTMLImageElement>>();

function photo(kind: TextureKind): Promise<HTMLImageElement> | null {
  const url = PHOTOS[kind];
  if (!url) return null;
  let p = photos.get(kind);
  if (!p) {
    p = new Promise((res, rej) => {
      const img = new Image();
      img.onload = () => res(img);
      img.onerror = rej;
      img.src = url;
    });
    photos.set(kind, p);
  }
  return p;
}

/** A tiling texture for `kind`; `repeat` is how many tiles span the mapped UV range. */
export function surfaceTexture(kind: TextureKind, repeatX: number, repeatY: number): CanvasTexture {
  let base = cache.get(kind);
  if (!base) {
    base = new CanvasTexture(paint(kind));
    cache.set(kind, base);
  }
  const t = base.clone();
  t.wrapS = t.wrapT = RepeatWrapping;
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 8;
  t.repeat.set(repeatX, repeatY);
  t.needsUpdate = true;
  // Swap in the photo once it loads; the procedural texture shows until then.
  photo(kind)?.then((img) => {
    t.dispose(); // the GPU texture was sized for the procedural canvas
    t.source = new TextureSource(img) as unknown as typeof t.source;
    t.needsUpdate = true;
  }, () => undefined);
  return t;
}

export function disposeTextures(): void {
  cache.forEach((t) => t.dispose());
  cache.clear();
  photos.clear();
}
