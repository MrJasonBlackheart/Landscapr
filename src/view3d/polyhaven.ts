import { Box3, Group, Mesh, Vector3 } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

/**
 * On-demand 3D models from Poly Haven (CC0, https://polyhaven.com). A label that no built-in model
 * claims is matched against the Poly Haven catalog; the matching glTF is fetched, cached by the
 * browser, and replaces the shape in 3D. Heavy scans are skipped to keep the walkthrough fast.
 */
const API = 'https://api.polyhaven.com';
const MAX_POLYS = 60000;
const CATALOG_KEY = 'landscapr.polyhaven.catalog.v2';
const LIBRARY_KEY = 'landscapr.library.v2';
const CATALOG_TTL = 7 * 24 * 3600 * 1000;

export interface Asset {
  id: string;
  name: string;
  /** Poly Haven tags and categories, used when the name alone doesn't match. */
  tags?: string[];
}

/** Everyday words people label things with, mapped to what Poly Haven calls them. */
const SYNONYMS: Record<string, string[]> = {
  bbq: ['grill', 'barbecue'],
  barbeque: ['grill', 'barbecue'],
  barbecue: ['grill', 'bbq'],
  grill: ['barbecue', 'bbq'],
  couch: ['sofa'],
  sofa: ['couch'],
  trash: ['garbage', 'bin', 'dustbin'],
  garbage: ['trash', 'bin'],
  bin: ['trash', 'garbage'],
  firepit: ['fire pit'],
  fireplace: ['masonry heater', 'heater'],
  umbrella: ['parasol'],
  lamp: ['light', 'lantern'],
  lantern: ['lamp', 'light'],
  bench: ['seat', 'seating'],
  chair: ['seat', 'seating'],
  planter: ['pot', 'plant pot'],
  pot: ['planter'],
  shed: ['hut', 'cabin'],
  mailbox: ['postbox', 'letterbox'],
  table: ['desk'],
  bike: ['bicycle'],
  car: ['vehicle'],
  hydrant: ['fire hydrant'],
  boulder: ['rock', 'stone'],
  fountain: ['statue'],
  swing: ['seat'],
  barrel: ['drum'],
};

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const stem = (w: string) => (w.length > 3 && w.endsWith('s') ? w.slice(0, -1) : w);
const words = (s: string) => norm(s).split(' ').filter(Boolean).map(stem);

/** Best catalog asset whose name contains every word of the label (or vice versa); null if none. */
export function matchAsset(label: string, catalog: Asset[]): Asset | null {
  const want = words(label);
  if (!want.length) return null;
  let best: { a: Asset; score: number } | null = null;
  for (const a of catalog) {
    const have = words(a.name.replace(/\d+/g, ''));
    if (!have.length) continue;
    const hit = want.filter((w) => have.includes(w)).length;
    if (hit === 0 || (hit < want.length && hit < have.length)) continue;
    // Prefer assets that use all the label's words, then the tightest name.
    const score = (hit / want.length) * 10 - have.length;
    if (!best || score > best.score) best = { a, score };
  }
  if (best) return best.a;
  return matchByTags(want, catalog);
}

/** Like `matchAsset`, but prefers models made of the chosen material (a brick fireplace over a plain one). */
export function matchAssetFor(label: string, material: string, catalog: Asset[]): Asset | null {
  const m = stem(norm(material));
  if (material && material !== 'plain') {
    const made = catalog.filter((a) => [...words(a.name), ...(a.tags ?? []).flatMap(words)].includes(m));
    const hit = matchAsset(label, made);
    if (hit) return hit;
  }
  return matchAsset(label, catalog);
}

/** Looser pass: every label word (or one of its synonyms) must appear in the asset's name or tags; names weigh more. */
function matchByTags(want: string[], catalog: Asset[]): Asset | null {
  let best: { a: Asset; score: number } | null = null;
  for (const a of catalog) {
    const name = new Set(words(a.name.replace(/\d+/g, '')));
    const tags = new Set((a.tags ?? []).flatMap(words));
    let score = 0;
    for (const w of want) {
      const alts = [w, ...(SYNONYMS[w] ?? []).flatMap(words)];
      if (alts.some((x) => name.has(x))) score += 3;
      else if (alts.some((x) => tags.has(x))) score += 1;
      else {
        score = -1;
        break;
      }
    }
    // Tags alone are too weak: at least one label word must appear in the asset's name.
    if (score < 3) continue;
    score -= name.size * 0.1;
    if (!best || score > best.score) best = { a, score };
  }
  return best?.a ?? null;
}

let catalogP: Promise<Asset[]> | null = null;
export function catalog(): Promise<Asset[]> {
  catalogP ??= (async () => {
    try {
      const saved = JSON.parse(localStorage.getItem(CATALOG_KEY) ?? 'null') as { at: number; items: Asset[] } | null;
      if (saved && Date.now() - saved.at < CATALOG_TTL) return saved.items;
    } catch {
      /* fall through to the network */
    }
    const res = await fetch(`${API}/assets?t=models`);
    if (!res.ok) throw new Error('catalog');
    const all = (await res.json()) as Record<string, { name: string; polycount?: number; tags?: string[]; categories?: string[] }>;
    const items = Object.entries(all)
      .filter(([, v]) => (v.polycount ?? 0) <= MAX_POLYS)
      .map(([id, v]) => ({ id, name: v.name, tags: [...(v.categories ?? []), ...(v.tags ?? [])] }));
    try {
      localStorage.setItem(CATALOG_KEY, JSON.stringify({ at: Date.now(), items }));
    } catch {
      /* storage full: just skip caching */
    }
    return items;
  })();
  catalogP.catch(() => (catalogP = null));
  return catalogP;
}

const labelKey = (label: string) => words(label).join(' ');

function readLibrary(): Record<string, Asset> {
  try {
    return JSON.parse(localStorage.getItem(LIBRARY_KEY) ?? '{}') as Record<string, Asset>;
  } catch {
    return {};
  }
}

/**
 * The user's object library: labels already matched to a Poly Haven model. Known labels resolve instantly and
 * offline; new ones are matched against the catalog once and remembered.
 */
export async function resolveAsset(label: string, material = 'plain'): Promise<Asset | null> {
  const base = labelKey(label);
  if (!base) return null;
  const key = material === 'plain' ? base : `${base}|${material}`;
  const lib = readLibrary();
  if (lib[key]) return lib[key];
  const hit = matchAssetFor(label, material, await catalog());
  if (hit) {
    try {
      localStorage.setItem(LIBRARY_KEY, JSON.stringify({ ...readLibrary(), [key]: { id: hit.id, name: hit.name } }));
    } catch {
      /* storage full: the match still works this session */
    }
  }
  return hit;
}

interface FileEntry {
  url: string;
  include?: Record<string, { url: string }>;
}

const loaded = new Map<string, Promise<Group>>();

/** The asset's scene at natural size, centered on x/z and standing on y = 0. Cloned per use. */
export function loadAsset(id: string): Promise<Group> {
  let p = loaded.get(id);
  if (!p) {
    p = (async () => {
      const res = await fetch(`${API}/files/${id}`);
      const gltf = ((await res.json()) as { gltf?: Record<string, { gltf?: FileEntry }> }).gltf?.['1k']?.gltf;
      if (!gltf) throw new Error('no glTF');
      // Rewrite relative buffer/image paths to the absolute files listed by the API.
      const json = (await (await fetch(gltf.url)).json()) as { buffers?: { uri?: string }[]; images?: { uri?: string }[] };
      for (const ref of [...(json.buffers ?? []), ...(json.images ?? [])]) {
        const hit = ref.uri && gltf.include?.[ref.uri];
        if (hit) ref.uri = hit.url;
      }
      const scene = (await new GLTFLoader().parseAsync(JSON.stringify(json), '')).scene;
      const box = new Box3().setFromObject(scene);
      const c = box.getCenter(new Vector3());
      const wrap = new Group();
      scene.position.set(-c.x, -box.min.y, -c.z);
      wrap.add(scene);
      wrap.traverse((o) => {
        if (o instanceof Mesh) {
          o.castShadow = true;
          o.receiveShadow = true;
        }
      });
      return wrap;
    })();
    p.catch(() => loaded.delete(id));
    loaded.set(id, p);
  }
  return p.then((g) => g.clone(true));
}

/** Natural width (x), depth (z) and height (y) of a loaded asset. */
export function sizeOf(g: Group): [number, number, number] {
  const s = new Box3().setFromObject(g).getSize(new Vector3());
  return [s.x, s.z, s.y];
}

const STRUCTURAL = /\b(house|home|garage|roof|wall|fence|shed|barn|cabin|deck|patio|pergola|chimney|building)\b/i;
const PLANTING_OR_COVER = new Set(['roof', 'siding', 'water', 'mulch', 'soil', 'turf', 'foliage']);

/** Whether an unmodelled shape may be swapped for a Poly Haven model when one matches: never structures, roofs, siding, water or planting. */
export function canUpgrade(label: string, surface: string): boolean {
  return label.trim() !== '' && !PLANTING_OR_COVER.has(surface) && !STRUCTURAL.test(label);
}
