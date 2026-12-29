import { Box3, Group, Mesh, Vector3 } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

/**
 * On-demand 3D models from Poly Haven (CC0, https://polyhaven.com). A label that no built-in model
 * claims is matched against the Poly Haven catalog; the matching glTF is fetched, cached by the
 * browser, and replaces the shape in 3D. Heavy scans are skipped to keep the walkthrough fast.
 */
const API = 'https://api.polyhaven.com';
const MAX_POLYS = 60000;
const CATALOG_KEY = 'landscapr.polyhaven.catalog.v1';
const CATALOG_TTL = 7 * 24 * 3600 * 1000;

export interface Asset {
  id: string;
  name: string;
}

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
    const all = (await res.json()) as Record<string, { name: string; polycount?: number }>;
    const items = Object.entries(all)
      .filter(([, v]) => (v.polycount ?? 0) <= MAX_POLYS)
      .map(([id, v]) => ({ id, name: v.name }));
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
