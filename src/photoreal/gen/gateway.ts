import { JobService } from './service';
import { MockProvider } from './mock';
import { Ledger, type KV } from './spend';
import type { Gateway, GenRequest, Job, ProviderId } from './types';

const lsKV: KV = {
  get: async (k) => localStorage.getItem(`landscapr:${k}`),
  put: async (k, v) => void localStorage.setItem(`landscapr:${k}`, v),
};

/** In-browser gateway using the mock provider: no network, no cost. Used until the Worker is configured. */
export function localGateway(capUsd = 5): Gateway {
  const svc = new JobService([new MockProvider()], new Ledger(lsKV, capUsd));
  return {
    providers: async () => [{ id: 'mock', label: 'Preview (mock)' }],
    quote: (p, r) => svc.quote(p, r),
    submit: (p, r) => svc.submit(p, r),
    poll: (id) => svc.poll(id),
  };
}

function body(provider: ProviderId, req: GenRequest): FormData {
  const f = new FormData();
  const { control, references, styleRef, base, ...meta } = req;
  f.set('meta', JSON.stringify({ provider, ...meta }));
  f.set('control', control);
  references.forEach((r, i) => f.append('reference', r, `ref${i}`));
  if (styleRef) f.set('styleRef', styleRef);
  if (base) f.set('base', base);
  return f;
}

/** Talks to the Cloudflare Worker: POST /quote, POST /jobs, GET /jobs/:id, GET /jobs/:id/result. */
export function httpGateway(url: string): Gateway {
  const root = url.replace(/\/$/, '');
  const ok = async (r: Response) => {
    if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error ?? `Request failed (${r.status})`);
    return r;
  };
  return {
    providers: async () => (await ok(await fetch(`${root}/providers`))).json(),
    quote: async (p, r) => (await ok(await fetch(`${root}/quote`, { method: 'POST', body: body(p, r) }))).json(),
    submit: async (p, r) => (await (await ok(await fetch(`${root}/jobs`, { method: 'POST', body: body(p, r) }))).json()).id,
    poll: async (id): Promise<Job> => {
      const j: Job = await (await ok(await fetch(`${root}/jobs/${id}`))).json();
      if (j.status === 'done') j.result = await (await ok(await fetch(`${root}/jobs/${id}/result`))).blob();
      return j;
    },
  };
}

const WORKER_URL = (import.meta.env.VITE_WORKER_URL as string | undefined) || '';
export const gateway: Gateway = WORKER_URL ? httpGateway(WORKER_URL) : localGateway();
