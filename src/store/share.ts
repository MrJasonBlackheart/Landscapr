import { defaultPlan, type Plan } from '../model/plan';

export interface Shared {
  name: string;
  plan: Plan;
}

async function pipe(data: Uint8Array, stream: CompressionStream | DecompressionStream): Promise<Uint8Array> {
  const out = new Blob([data as BlobPart]).stream().pipeThrough(stream);
  return new Uint8Array(await new Response(out).arrayBuffer());
}

const toB64Url = (b: Uint8Array) =>
  btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const fromB64Url = (s: string) =>
  Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

const PREFIXES = { edit: '#share=', view: '#view=' } as const;
export type LinkKind = keyof typeof PREFIXES;

const payload = (name: string, plan: Plan) => JSON.stringify({ v: 1, name, plan: { ...plan, background: null, photos: undefined } });

function parse(text: string): Shared | null {
  try {
    const d = JSON.parse(text);
    if (d.v !== 1 || typeof d.name !== 'string' || !Array.isArray(d.plan?.objects)) return null;
    return { name: d.name, plan: { ...defaultPlan(), ...d.plan } };
  } catch {
    return null;
  }
}

/** A self-contained link: the project is compressed into the URL fragment (nothing is uploaded). A `view` link opens read-only in 3D. */
export async function makeShareLink(name: string, plan: Plan, kind: LinkKind = 'edit'): Promise<string> {
  const packed = await pipe(new TextEncoder().encode(payload(name, plan)), new CompressionStream('gzip'));
  return `${location.origin}${location.pathname}${PREFIXES[kind]}${toB64Url(packed)}`;
}

/** Reads a project from the current URL fragment, or null if there is none or it is invalid. */
export async function readShareLink(hash = location.hash): Promise<(Shared & { kind: LinkKind }) | null> {
  const kind = (Object.keys(PREFIXES) as LinkKind[]).find((k) => hash.startsWith(PREFIXES[k]));
  if (!kind) return null;
  try {
    const raw = await pipe(fromB64Url(hash.slice(PREFIXES[kind].length)), new DecompressionStream('gzip'));
    const shared = parse(new TextDecoder().decode(raw));
    return shared && { ...shared, kind };
  } catch {
    return null;
  }
}

/** The plan as a file's text, and back. */
export const toFileText = (name: string, plan: Plan): string => payload(name, plan);
export const fromFileText = parse;
