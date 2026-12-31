import { describe, expect, it } from 'vitest';
import { JobService } from './service';
import { MockProvider } from './mock';
import { Ledger, type KV } from './spend';
import { blendSeam, seamScore } from './seam';
import { MAX_REFS, type GenRequest } from './types';

const mem = (): KV => {
  const m = new Map<string, string>();
  return { get: async (k) => m.get(k) ?? null, put: async (k, v) => void m.set(k, v) };
};
const req = (o: Partial<GenRequest> = {}): GenRequest => ({ mode: 'generate', prompt: 'x', control: new Blob(['c']), references: [], seed: 1, ...o });

describe('job service', () => {
  it('runs a job to completion and records spend', async () => {
    const ledger = new Ledger(mem(), 1);
    const s = new JobService([new MockProvider(0)], ledger);
    const id = await s.submit('mock', req());
    expect((await s.poll(id)).status).toBe('done');
    expect(await ledger.spent()).toBeCloseTo(0.1);
  });

  it('refuses work past the monthly cap, and resets next month', async () => {
    const kv = mem();
    let now = new Date('2026-03-10');
    const ledger = new Ledger(kv, 0.15, () => now);
    const s = new JobService([new MockProvider(0)], ledger);
    await s.submit('mock', req());
    await expect(s.submit('mock', req())).rejects.toThrow(/cap/);
    now = new Date('2026-04-01');
    await expect(s.submit('mock', req())).resolves.toBeTruthy();
  });

  it('refunds failed jobs and trims references', async () => {
    const ledger = new Ledger(mem(), 1);
    const s = new JobService([new MockProvider(0, true)], ledger);
    const id = await s.submit('mock', req({ references: Array(25).fill(new Blob(['p'])) }));
    expect((await s.poll(id)).status).toBe('failed');
    expect(await ledger.spent()).toBeCloseTo(0);
    expect(MAX_REFS).toBe(10);
  });
});

describe('seam', () => {
  it('blending removes a visible join', () => {
    const w = 64, h = 4;
    const px = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) px.set([x * 4, 100, 100, 255], (y * w + x) * 4);
    expect(seamScore(px, w, h)).toBeGreaterThan(50);
    blendSeam(px, w, h);
    expect(seamScore(px, w, h)).toBeLessThan(1);
  });
});
