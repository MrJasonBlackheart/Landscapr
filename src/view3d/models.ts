import {
  BoxGeometry,
  ConeGeometry,
  CylinderGeometry,
  Group,
  IcosahedronGeometry,
  Mesh,
  MeshStandardMaterial,
  SphereGeometry,
  type BufferGeometry,
  type Material,
} from 'three';
import { surfaceTexture } from './textures';

/**
 * Label → 3D model library. Models are built from primitives at their natural size (meters,
 * centered on x/z, standing on y = 0). To add one: write a builder, add an entry to MODELS with
 * its keywords. A builder could equally return a loaded glTF scene.
 */
export interface ModelDef {
  id: string;
  /** Lowercase words/phrases; the first model with a keyword inside the label wins. */
  keywords: string[];
  /** Natural width (x), depth (z), height (y) in meters. */
  size: [number, number, number];
  /** Trees and shrubs reuse the generated-plant builder. */
  plant?: boolean;
  build?: () => Group;
}

const mat = (color: string, roughness = 0.8, metalness = 0) => new MeshStandardMaterial({ color, roughness, metalness });
const glass = () => new MeshStandardMaterial({ color: '#cfe8f0', roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.35 });
const woodMat = () => new MeshStandardMaterial({ map: surfaceTexture('wood', 1, 1), color: '#c9a37a', roughness: 0.85 });

function part(g: Group, geo: BufferGeometry, m: Material, x: number, y: number, z: number): Mesh {
  const mesh = new Mesh(geo, m);
  mesh.position.set(x, y, z);
  g.add(mesh);
  return mesh;
}
const box = (g: Group, w: number, h: number, d: number, m: Material, x: number, y: number, z: number) =>
  part(g, new BoxGeometry(w, h, d), m, x, y + h / 2, z);
const cyl = (g: Group, r: number, h: number, m: Material, x: number, y: number, z: number, seg = 16) =>
  part(g, new CylinderGeometry(r, r, h, seg), m, x, y + h / 2, z);

function bench(): Group {
  const g = new Group();
  const w = woodMat();
  const metal = mat('#2e3338', 0.5, 0.6);
  for (const x of [-0.7, 0.7]) {
    box(g, 0.06, 0.45, 0.5, metal, x, 0, 0);
    box(g, 0.06, 0.45, 0.06, metal, x, 0.45, -0.22);
  }
  for (let i = 0; i < 4; i++) box(g, 1.7, 0.04, 0.1, w, 0, 0.43, -0.2 + i * 0.13);
  for (let i = 0; i < 3; i++) box(g, 1.7, 0.1, 0.03, w, 0, 0.6 + i * 0.14, -0.25);
  return g;
}

function table(): Group {
  const g = new Group();
  const w = woodMat();
  box(g, 1.8, 0.05, 0.9, w, 0, 0.72, 0);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(g, 0.07, 0.72, 0.07, w, sx * 0.8, 0, sz * 0.38);
  for (const sz of [-1, 1]) {
    box(g, 1.8, 0.04, 0.25, w, 0, 0.42, sz * 0.62);
    box(g, 0.06, 0.4, 0.06, w, -0.7, 0, sz * 0.62);
    box(g, 0.06, 0.4, 0.06, w, 0.7, 0, sz * 0.62);
  }
  return g;
}

function grill(): Group {
  const g = new Group();
  const dark = mat('#1d1f22', 0.4, 0.5);
  const steel = mat('#9aa0a6', 0.3, 0.8);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) cyl(g, 0.02, 0.8, steel, sx * 0.55, 0, sz * 0.25, 8);
  box(g, 1.3, 0.35, 0.6, dark, 0, 0.8, 0);
  part(g, new CylinderGeometry(0.3, 0.3, 1.3, 16, 1, false, 0, Math.PI), dark, 0, 1.15, 0).rotation.set(0, 0, Math.PI / 2);
  box(g, 1.3, 0.03, 0.12, steel, 0, 1.0, 0.36);
  return g;
}

function firePit(): Group {
  const g = new Group();
  const stone = mat('#7d7770', 1);
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    const s = part(g, new IcosahedronGeometry(0.17, 0), stone, Math.cos(a) * 0.55, 0.15, Math.sin(a) * 0.55);
    s.scale.set(1.1, 0.8, 1);
    s.rotation.y = i;
    part(g, new IcosahedronGeometry(0.15, 0), stone, Math.cos(a) * 0.55, 0.38, Math.sin(a) * 0.55).rotation.y = i * 2;
  }
  cyl(g, 0.45, 0.1, mat('#1b1512', 1), 0, 0, 0, 20);
  const log = mat('#4a3322', 1);
  for (let i = 0; i < 4; i++) cyl(g, 0.05, 0.5, log, 0, 0.12, 0, 8).rotation.set(Math.PI / 2, 0, i * 0.8);
  part(g, new ConeGeometry(0.17, 0.4, 8), new MeshStandardMaterial({ color: '#ff8a2b', emissive: '#ff5a00', emissiveIntensity: 1.4 }), 0, 0.4, 0);
  return g;
}

function shed(): Group {
  const g = new Group();
  const [w, d, h] = [2.4, 2, 2.2];
  const wall = new MeshStandardMaterial({ map: surfaceTexture('siding', 1, 1), color: '#b4533f', roughness: 0.9 });
  box(g, w, h, d, wall, 0, 0, 0);
  const roof = box(g, w + 0.3, 0.08, d + 0.35, mat('#3a3d42', 0.7), 0, h + 0.2, 0);
  roof.rotation.x = -0.12;
  box(g, 0.8, 1.7, 0.05, mat('#e8e4da'), 0, 0, d / 2 + 0.01);
  box(g, 0.05, 0.1, 0.05, mat('#222'), 0.28, 0.85, d / 2 + 0.05);
  box(g, 0.5, 0.4, 0.05, glass(), -0.85, 1.1, d / 2 + 0.01);
  return g;
}

function pergola(): Group {
  const g = new Group();
  const w = mat('#e9e4d8', 0.7);
  const [W, D, H] = [3.5, 3.5, 2.6];
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(g, 0.18, H, 0.18, w, sx * (W / 2 - 0.1), 0, sz * (D / 2 - 0.1));
  for (const sz of [-1, 1]) box(g, W, 0.18, 0.12, w, 0, H - 0.18, sz * (D / 2 - 0.1));
  for (let i = 0; i < 9; i++) box(g, 0.08, 0.1, D + 0.4, w, -W / 2 + 0.2 + (i * (W - 0.4)) / 8, H, 0);
  return g;
}

function greenhouse(): Group {
  const g = new Group();
  const [W, D, H, R] = [3, 4, 1.8, 2.8];
  const frame = mat('#e6ebe8', 0.5, 0.4);
  const gl = glass();
  box(g, W, 0.3, D, mat('#8a857c', 1), 0, 0, 0);
  box(g, W, H - 0.3, D, gl, 0, 0.3, 0);
  // Pitched roof: two glass panes plus a ridge, with frame posts.
  const pitch = Math.atan2(R - H, W / 2);
  const len = Math.hypot(W / 2, R - H) + 0.05;
  for (const s of [-1, 1]) {
    const p = box(g, len, 0.03, D, gl, s * (W / 4), H + (R - H) / 2 - 0.015, 0);
    p.rotation.z = s * pitch;
  }
  box(g, 0.08, 0.08, D, frame, 0, R - 0.02, 0);
  for (const sx of [-1, 1]) for (let i = 0; i <= 4; i++) box(g, 0.05, H, 0.05, frame, sx * W / 2, 0.3, -D / 2 + (i * D) / 4);
  for (let i = 0; i <= 4; i++) {
    const z = -D / 2 + (i * D) / 4;
    for (const s of [-1, 1]) box(g, len, 0.04, 0.04, frame, s * (W / 4), H + (R - H) / 2, z).rotation.z = s * pitch;
  }
  box(g, 0.9, 1.5, 0.04, frame, 0, 0.3, D / 2 + 0.01).material = new MeshStandardMaterial({ color: '#dfe9e5', transparent: true, opacity: 0.45 });
  box(g, W - 0.5, 0.05, 0.5, woodMat(), 0, 0.9, -D / 2 + 0.4);
  const pot = mat('#b0643f', 0.9);
  for (let i = 0; i < 4; i++) {
    const x = -W / 2 + 0.6 + i * 0.6;
    cyl(g, 0.1, 0.16, pot, x, 0.95, -D / 2 + 0.4, 10);
    part(g, new SphereGeometry(0.15, 8, 6), mat('#3d8a3a', 1), x, 1.2, -D / 2 + 0.4);
  }
  return g;
}

function planter(): Group {
  const g = new Group();
  const w = woodMat();
  box(g, 1.2, 0.5, 0.5, w, 0, 0, 0);
  box(g, 1.1, 0.04, 0.4, mat('#3b2a1e', 1), 0, 0.5, 0);
  const leaf = mat('#4f9a3f', 1);
  for (let i = 0; i < 5; i++) part(g, new IcosahedronGeometry(0.17, 1), leaf, -0.45 + i * 0.22, 0.65, (i % 2 ? 0.07 : -0.07));
  return g;
}

function lamp(): Group {
  const g = new Group();
  const m = mat('#2b2f33', 0.4, 0.6);
  cyl(g, 0.07, 0.05, m, 0, 0, 0, 12);
  cyl(g, 0.025, 1.0, m, 0, 0.05, 0, 8);
  part(g, new ConeGeometry(0.14, 0.12, 12), m, 0, 1.12, 0);
  part(g, new SphereGeometry(0.07, 10, 8), new MeshStandardMaterial({ color: '#fff3c9', emissive: '#ffd98a', emissiveIntensity: 1.2 }), 0, 1.02, 0);
  return g;
}

function pool(): Group {
  const g = new Group();
  const [W, D] = [4, 8];
  const coping = mat('#cfcac0', 0.9);
  for (const s of [-1, 1]) {
    box(g, 0.35, 0.12, D + 0.7, coping, s * (W / 2 + 0.175), 0, 0);
    box(g, W, 0.12, 0.35, coping, 0, 0, s * (D / 2 + 0.175));
  }
  box(g, W, 0.02, D, new MeshStandardMaterial({ color: '#2f9fcc', roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.85 }), 0, 0.06, 0);
  return g;
}

function flowers(): Group {
  const g = new Group();
  const stem = mat('#3f7d34', 1);
  const colors = ['#e84a7f', '#f2c14e', '#9b6bd6', '#f4f0e6', '#e8743b'];
  let s = 7;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 36; i++) {
    const x = (rnd() - 0.5) * 0.9;
    const z = (rnd() - 0.5) * 0.9;
    const h = 0.25 + rnd() * 0.2;
    cyl(g, 0.008, h, stem, x, 0, z, 4);
    part(g, new SphereGeometry(0.045, 6, 5), mat(colors[i % colors.length], 0.7), x, h + 0.02, z);
  }
  part(g, new SphereGeometry(0.5, 10, 6), mat('#4d8a3c', 1), 0, 0.05, 0).scale.set(1, 0.4, 1);
  return g;
}

function conifer(): Group {
  const g = new Group();
  cyl(g, 0.12, 0.6, mat('#4a3626', 1), 0, 0, 0, 8);
  const needle = new MeshStandardMaterial({ map: surfaceTexture('foliage', 2, 2), color: '#5f8f66', roughness: 1 });
  for (let i = 0; i < 5; i++) {
    const r = 1.5 - i * 0.28;
    part(g, new ConeGeometry(r, 1.9, 14), needle, 0, 1.1 + i * 1.25, 0);
  }
  return g;
}

function palm(): Group {
  const g = new Group();
  const trunk = mat('#8a6d4d', 1);
  for (let i = 0; i < 8; i++) cyl(g, 0.15 - i * 0.008, 0.6, trunk, i * 0.03, i * 0.6, 0, 8);
  const frond = mat('#3f8f3a', 0.9);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const f = box(g, 2.0, 0.03, 0.35, frond, Math.cos(a) * 0.9 + 0.2, 4.7, Math.sin(a) * 0.9);
    f.rotation.set(0, -a, -0.45);
  }
  return g;
}

function umbrella(): Group {
  const g = new Group();
  cyl(g, 0.025, 2.3, mat('#d9d4c8', 0.6), 0, 0, 0, 8);
  part(g, new ConeGeometry(1.4, 0.4, 16), mat('#e9e2cf', 0.9), 0, 2.3, 0);
  return g;
}

export const MODELS: ModelDef[] = [
  { id: 'greenhouse', keywords: ['greenhouse', 'green house', 'glasshouse', 'hothouse'], size: [3, 4, 2.8], build: greenhouse },
  { id: 'shed', keywords: ['shed', 'workshop', 'storage'], size: [2.6, 2.3, 2.6], build: shed },
  { id: 'pergola', keywords: ['pergola', 'arbor', 'arbour', 'gazebo', 'pavilion'], size: [3.5, 3.5, 2.7], build: pergola },
  { id: 'fire pit', keywords: ['fire pit', 'firepit', 'fireplace', 'fire bowl'], size: [1.3, 1.3, 0.7], build: firePit },
  { id: 'grill', keywords: ['grill', 'bbq', 'barbecue', 'barbeque', 'smoker'], size: [1.3, 0.6, 1.4], build: grill },
  { id: 'picnic table', keywords: ['picnic', 'table', 'dining'], size: [1.8, 1.5, 0.8], build: table },
  { id: 'bench', keywords: ['bench', 'seat', 'swing'], size: [1.8, 0.55, 0.95], build: bench },
  { id: 'umbrella', keywords: ['umbrella', 'parasol'], size: [2.8, 2.8, 2.7], build: umbrella },
  { id: 'planter', keywords: ['planter', 'raised bed', 'window box'], size: [1.2, 0.5, 0.8], build: planter },
  { id: 'lamp', keywords: ['lamp', 'light', 'lantern'], size: [0.3, 0.3, 1.2], build: lamp },
  { id: 'pool', keywords: ['pool', 'swimming', 'hot tub', 'spa'], size: [4.7, 8.7, 0.15], build: pool },
  { id: 'flowers', keywords: ['flower', 'rose', 'tulip', 'daisy', 'lavender', 'perennial', 'garden bed'], size: [1, 1, 0.5], build: flowers },
  { id: 'palm', keywords: ['palm'], size: [3.5, 3.5, 5], build: palm },
  { id: 'conifer', keywords: ['pine', 'spruce', 'fir', 'cedar', 'conifer', 'evergreen', 'cypress', 'juniper', 'arborvitae'], size: [3, 3, 7], build: conifer },
  { id: 'tree', keywords: ['tree', 'oak', 'maple', 'birch', 'elm', 'willow', 'cherry', 'apple', 'magnolia', 'ash', 'beech'], size: [4, 4, 8], plant: true },
  { id: 'shrub', keywords: ['shrub', 'bush', 'hedge', 'boxwood', 'hydrangea', 'azalea', 'holly', 'rhododendron'], size: [1.5, 1.5, 1.2], plant: true },
];

/** Finds the model whose keyword appears in `label`, or null. */
export function modelFor(label: string): ModelDef | null {
  const text = ` ${label.toLowerCase().replace(/[^a-z ]+/g, ' ')} `;
  if (text.trim() === '') return null;
  for (const m of MODELS) {
    for (const k of m.keywords) if (text.includes(k.length <= 3 ? ` ${k} ` : k)) return m;
  }
  return null;
}
