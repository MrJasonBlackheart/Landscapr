import { defaultPlan, type Plan } from '../model/plan';

export interface Shared {
  name: string;
  plan: Plan;
}

const PREFIX = '#share=';

async function pipe(data: Uint8Array, stream: CompressionStream | DecompressionStream): Promise<Uint8Array> {
  const out = new Blob([data as BlobPart]).stream().pipeThrough(stream);
  return new Uint8Array(await new Response(out).arrayBuffer());
}

const toB64Url = (b: Uint8Array) =>
  btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const fromB64Url = (s: string) =>
  Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

/** A self-contained link: the project is compressed into the URL fragment (nothing is uploaded). */
export async function makeShareLink(name: string, plan: Plan): Promise<string> {
  const json = new TextEncoder().encode(JSON.stringify({ v: 1, name, plan: { ...plan, background: null } }));
  const packed = await pipe(json, new CompressionStream('gzip'));
  return `${location.origin}${location.pathname}${PREFIX}${toB64Url(packed)}`;
}

/** Reads a project from the current URL fragment, or null if there is none or it is invalid. */
export async function readShareLink(hash = location.hash): Promise<Shared | null> {
  if (!hash.startsWith(PREFIX)) return null;
  try {
    const raw = await pipe(fromB64Url(hash.slice(PREFIX.length)), new DecompressionStream('gzip'));
    const d = JSON.parse(new TextDecoder().decode(raw));
    if (d.v !== 1 || typeof d.name !== 'string') return null;
    return { name: d.name, plan: { ...defaultPlan(), ...d.plan } };
  } catch {
    return null;
  }
}
