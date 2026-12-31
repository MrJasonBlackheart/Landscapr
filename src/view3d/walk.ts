import {
  AmbientLight,
  BackSide,
  BoxGeometry,
  CircleGeometry,
  Color,
  CylinderGeometry,
  PlaneGeometry,
  DirectionalLight,
  Float32BufferAttribute,
  Fog,
  Group,
  HemisphereLight,
  IcosahedronGeometry,
  Material,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  PCFSoftShadowMap,
  PerspectiveCamera,
  Scene,
  Shape,
  ShapeGeometry,
  SphereGeometry,
  ACESFilmicToneMapping,
  Texture,
  WebGLRenderer,
  Path,
  Vector2,
  Vector3,
  Line,
  LineBasicMaterial,
  BufferGeometry,
} from 'three';
import { openingFrame, rotateAbout, shapeEdge } from '../model/geometry';
import { openingSize, wallPieces } from './openings';
import { FACES, toEquirect } from '../photoreal/equirect';

const num = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
import { basesOf, heightOf, isGround, isPlainLabel, isPergola, surfaceOf, type LineObject, type OpeningObject, type Plan, type Pt, type ShapeObject } from '../model/plan';
import { defaultSun, sunAt, type SunSettings } from '../sun';
import { modelFor, type ModelDef } from './models';
import { plantKit } from './plants';
import { canUpgrade, loadAsset, resolveAsset, sizeOf } from './polyhaven';
import { TILE, disposeTextures, surfaceTexture, type TextureKind } from './textures';

const EYE = 1.7;
const WALK = 2.5;
const RUN = 6;
const SKY_TOP = new Color('#7fb4e8');
const SKY_HORIZON = new Color('#dcecf7');

export interface WalkPose {
  x: number;
  y: number;
  yaw: number;
  pitch: number;
}

export interface Walk {
  /** Ends the walkthrough and returns where the camera was (plan meters). */
  stop(): WalkPose;
  /** Moves the sun to `minutes` after local midnight on the configured day. */
  setSun(cfg: SunSettings, minutes: number, north: number): void;
  /** Renders a 2:1 equirectangular JPEG panorama from `at` (plan meters) at `eye` height, once models have loaded. */
  capture(at: Pt, eye: number, width: number): Promise<Blob>;
}

const hash = (s: string) => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
};
const seeded = (seed: number) => {
  let s = seed || 1;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
};

/** Meters per texture tile; rock and brick are drawn at half size. */
const tileOf = (surface: string) => (surface === 'rock' || surface === 'brick' ? TILE / 2 : TILE);

function surfaceMaterial(kind: TextureKind, rx: number, ry: number, color = '#ffffff', bump = 0.4): MeshStandardMaterial {
  const map = surfaceTexture(kind, rx, ry);
  return new MeshStandardMaterial({ map, bumpMap: map, bumpScale: bump, color, roughness: 0.95, metalness: 0 });
}

const flat = (color: string, roughness = 0.9) => new MeshStandardMaterial({ color, roughness, metalness: 0 });

function ellipsePoints(cx: number, cz: number, rx: number, rz: number, n = 48): Pt[] {
  return Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2;
    return { x: cx + Math.cos(a) * rx, y: cz + Math.sin(a) * rz };
  });
}

function skyDome() {
  const geo = new SphereGeometry(400, 24, 16);
  const pos = geo.attributes.position;
  const colorAttr = new Float32BufferAttribute(new Float32Array(pos.count * 3), 3);
  geo.setAttribute('color', colorAttr);
  const c = new Color();
  const update = (top: Color, horizon: Color) => {
    for (let i = 0; i < pos.count; i++) {
      const t = Math.max(0, Math.min(1, pos.getY(i) / 300));
      c.copy(horizon).lerp(top, Math.pow(t, 0.6));
      colorAttr.setXYZ(i, c.r, c.g, c.b);
    }
    colorAttr.needsUpdate = true;
  };
  const mesh = new Mesh(geo, new MeshBasicMaterial({ vertexColors: true, side: BackSide, fog: false, depthWrite: false }));
  return { mesh, update };
}

function buildGround(ponds: ShapeObject[]): Mesh {
  const R = 300;
  const shape = new Shape([new Vector2(-R, -R), new Vector2(R, -R), new Vector2(R, R), new Vector2(-R, R)]);
  for (const p of ponds) {
    // Shape space is (x, -z) after the rotation below.
    const c = { x: p.x + p.w / 2, y: p.y + p.h / 2 };
    const pts = ellipsePoints(c.x, c.y, p.w / 2, p.h / 2).map((q) => rotateAbout(q, c, ((p.rot ?? 0) * Math.PI) / 180));
    shape.holes.push(new Path(pts.map((q) => new Vector2(q.x, -q.y))));
  }
  const geo = new ShapeGeometry(shape);
  geo.rotateX(-Math.PI / 2);
  const mat = surfaceMaterial('ground', 1 / TILE, 1 / TILE, '#ffffff', 0.6);
  const mesh = new Mesh(geo, mat);
  mesh.receiveShadow = true;
  return mesh;
}

function buildBox(s: ShapeObject): Mesh {
  const hgt = heightOf(s);
  const roof = s.surface === 'roof';
  const top = roof ? flat('#8a5a4c', 0.85) : s.surface === 'siding' ? flat('#6c6f74', 0.8) : surfaceMaterial(s.surface as TextureKind, s.w / tileOf(s.surface), s.h / tileOf(s.surface));
  const side =
    roof
      ? flat('#6e4639', 0.9)
      : s.surface === 'siding'
      ? surfaceMaterial('siding', s.w / 4, hgt / 1, '#ffffff', 0.15)
      : flat(s.surface === 'wood' ? '#8f6a47' : s.surface === 'paving' || s.surface === 'cement' ? '#8d9094' : '#6b6558');
  const mesh = new Mesh(new BoxGeometry(s.w, hgt, s.h), [side, side, top, side, side, side]);
  mesh.position.set(s.x + s.w / 2, hgt / 2, s.y + s.h / 2);
  mesh.castShadow = s.surface === 'siding' || roof || hgt > 0.8;
  mesh.receiveShadow = true;
  return mesh;
}

/** A pergola: four posts, two beams and cross rafters, using the shape's footprint and height. */
function buildPergola(s: ShapeObject): Group {
  const g = new Group();
  const h = Math.max(1.2, heightOf(s));
  const wood = surfaceMaterial('wood', 1, 1, '#c9a27a', 0.3);
  const post = 0.14;
  const piece = (w: number, hh: number, d: number, x: number, y: number, z: number) => {
    const m = new Mesh(new BoxGeometry(w, hh, d), wood);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    g.add(m);
  };
  const cx = s.x + s.w / 2;
  const cz = s.y + s.h / 2;
  const ix = s.w / 2 - post / 2;
  const iz = s.h / 2 - post / 2;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) piece(post, h, post, cx + sx * ix, h / 2, cz + sz * iz);
  for (const sz of [-1, 1]) piece(s.w, 0.2, 0.12, cx, h - 0.1, cz + sz * iz);
  const n = Math.max(2, Math.round(s.w / 0.45));
  for (let i = 0; i <= n; i++) piece(0.07, 0.1, s.h + 0.3, s.x + (i / n) * s.w, h + 0.05, cz);
  return g;
}

/** Ground is a single textured face (no sides), so nothing dark shows when the camera starts on top of it. */
function buildGroundSheet(s: ShapeObject): Mesh {
  const geo = s.kind === 'rect' ? new PlaneGeometry(s.w, s.h) : new CircleGeometry(1, 48);
  const mesh = new Mesh(geo, surfaceMaterial(s.surface as TextureKind, s.w / tileOf(s.surface), s.h / tileOf(s.surface)));
  mesh.rotation.x = -Math.PI / 2;
  if (s.kind !== 'rect') mesh.scale.set(s.w / 2, s.h / 2, 1);
  mesh.position.set(s.x + s.w / 2, heightOf(s), s.y + s.h / 2);
  mesh.receiveShadow = true;
  return mesh;
}

function buildDisc(s: ShapeObject): Mesh {
  const hgt = heightOf(s);
  const top = surfaceMaterial(s.surface as TextureKind, s.w / tileOf(s.surface), s.h / tileOf(s.surface));
  const side = flat('#6b6558');
  const geo = new CylinderGeometry(1, 1, hgt, 48);
  const mesh = new Mesh(geo, [side, top, side]);
  mesh.scale.set(s.w / 2, 1, s.h / 2);
  mesh.position.set(s.x + s.w / 2, hgt / 2, s.y + s.h / 2);
  mesh.receiveShadow = true;
  mesh.castShadow = hgt > 0.8;
  return mesh;
}

function buildPond(s: ShapeObject): Group {
  const depth = Math.max(0.2, heightOf(s));
  const g = new Group();
  const cx = s.x + s.w / 2;
  const cz = s.y + s.h / 2;
  const wall = new Mesh(new CylinderGeometry(1, 1, depth, 48, 1, true), new MeshStandardMaterial({ color: '#4a3b2c', roughness: 1, side: BackSide }));
  wall.scale.set(s.w / 2, 1, s.h / 2);
  wall.position.set(cx, -depth / 2, cz);
  const floor = new Mesh(new CircleGeometry(1, 48), flat('#3a3128', 1));
  floor.rotation.x = -Math.PI / 2;
  floor.scale.set(s.w / 2, s.h / 2, 1);
  floor.position.set(cx, -depth, cz);
  const water = new Mesh(
    new CircleGeometry(1, 48),
    new MeshStandardMaterial({ color: '#3f86ad', roughness: 0.08, metalness: 0.1, transparent: true, opacity: 0.78 }),
  );
  water.rotation.x = -Math.PI / 2;
  water.scale.set(s.w / 2, s.h / 2, 1);
  water.position.set(cx, -Math.min(0.12, depth * 0.4), cz);
  water.receiveShadow = true;
  g.add(wall, floor, water);
  return g;
}

function buildPlant(s: ShapeObject): Group {
  const g = new Group();
  const total = heightOf(s);
  const cx = s.x + s.w / 2;
  const cz = s.y + s.h / 2;
  const canopyH = Math.min(total, Math.max(s.w, s.h) * 0.9);
  const trunkH = Math.max(0, total - canopyH);
  const rnd = seeded(hash(s.id));
  if (trunkH > 0.2) {
    const r = Math.min(0.35, Math.max(0.07, Math.min(s.w, s.h) * 0.035));
    const trunk = new Mesh(new CylinderGeometry(r * 0.7, r, trunkH + canopyH * 0.15, 10), surfaceMaterial('bark', 1, Math.max(1, trunkH / TILE), '#ffffff', 0.5));
    trunk.position.set(cx, (trunkH + canopyH * 0.15) / 2, cz);
    trunk.castShadow = true;
    g.add(trunk);
  }
  const blobs = trunkH > 0.2 ? 11 : 6;
  const tones = ['#ffffff', '#e4f2d8', '#c9e2bb'];
  for (let i = 0; i < blobs; i++) {
    const a = rnd() * Math.PI * 2;
    const d = Math.sqrt(rnd());
    const bx = cx + Math.cos(a) * d * (s.w / 2) * 0.55;
    const bz = cz + Math.sin(a) * d * (s.h / 2) * 0.55;
    const by = trunkH + canopyH * (0.3 + rnd() * 0.45);
    const mat = surfaceMaterial('leaf', 2, 2, tones[i % tones.length], 0.8);
    const blob = new Mesh(new IcosahedronGeometry(1, 2), mat);
    blob.scale.set(s.w * (0.28 + rnd() * 0.1), canopyH * (0.3 + rnd() * 0.08), s.h * (0.28 + rnd() * 0.1));
    blob.position.set(bx, Math.max(by, blob.scale.y * 0.8), bz);
    blob.rotation.set(rnd() * 3, rnd() * 3, rnd() * 3);
    blob.castShadow = true;
    blob.receiveShadow = true;
    g.add(blob);
  }
  return g;
}

/** Places a label-matched model over the shape's footprint, replacing the generated shape. */
/** Surfaces the user can apply to a model; plain keeps the model's own materials. */
const RETEXTURE = new Set(['mulch', 'soil', 'gravel', 'paving', 'wood', 'turf', 'rock', 'brick', 'flagstone', 'cement']);

/** Replaces every material under `root` with the shape's surface texture so the user's material always wins. */
function applySurface(root: Object3D, s: ShapeObject): void {
  if (!RETEXTURE.has(s.surface)) return;
  const tile = tileOf(s.surface);
  const rep = Math.max(1, Math.max(s.w, s.h) / tile);
  root.traverse((o) => {
    if (o instanceof Mesh) o.material = surfaceMaterial(s.surface as TextureKind, rep, rep, '#ffffff', 0.3);
  });
}

function buildModel(s: ShapeObject, def: ModelDef): Group {
  const [nw, nd, nh] = def.size;
  const sx = s.w / nw;
  const sz = s.h / nd;
  const sy = s.heightEdited ? heightOf(s) / nh : Math.min(sx, sz);
  if (def.plant) return buildPlant({ ...s, height: nh * sy });
  const g = new Group();
  const inner = def.build!();
  inner.scale.set(sx, sy, sz);
  inner.position.set(s.x + s.w / 2, 0, s.y + s.h / 2);
  inner.traverse((o) => {
    if (o instanceof Mesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  applySurface(inner, s);
  g.add(inner);
  return g;
}

/** Surfaces that are ground cover or planting, never furniture, so labels there skip catalog lookup. */
const PLANTER_ID = 'planter_box_01';
const PLANTER_LABEL = /planter|raised bed|garden (bed|box)|window box/i;
const isBed = (s: ShapeObject) => s.surface === 'mulch' && !(s.w < 0.3 || s.h < 0.3);

/** A garden bed: the box at the user's height, filled with rows of vegetables that grow above it. */
function buildVeggieBed(s: ShapeObject): Group {
  const g = new Group();
  const base = heightOf(s);
  const soil = { ...s, surface: 'soil' as const };
  g.add(s.kind === 'rect' ? buildBox(soil) : buildDisc(soil));

  const rnd = seeded(hash(s.id));
  const kit = plantKit();

  const inset = 0.2;
  const spacing = Math.max(0.42, Math.sqrt((s.w * s.h) / 260));
  const alongX = s.w >= s.h;
  const rows = Math.max(1, Math.floor(((alongX ? s.h : s.w) - inset * 2) / spacing) + 1);
  const cols = Math.max(1, Math.floor(((alongX ? s.w : s.h) - inset * 2) / spacing) + 1);
  const types = ['lettuce', 'tomato', 'kale', 'pepper', 'cabbage'] as const;
  const cx = s.x + s.w / 2;
  const cz = s.y + s.h / 2;

  for (let r = 0; r < rows; r++) {
    const type = types[(r + Math.floor(rnd() * 2)) % types.length];
    for (let c = 0; c < cols; c++) {
      const a = rows === 1 ? 0 : -((alongX ? s.h : s.w) / 2 - inset) + (r * ((alongX ? s.h : s.w) - inset * 2)) / (rows - 1);
      const b = cols === 1 ? 0 : -((alongX ? s.w : s.h) / 2 - inset) + (c * ((alongX ? s.w : s.h) - inset * 2)) / (cols - 1);
      const lx = (alongX ? b : a) + (rnd() - 0.5) * 0.06;
      const lz = (alongX ? a : b) + (rnd() - 0.5) * 0.06;
      if (s.kind === 'ellipse' && (lx / (s.w / 2 - inset * 0.5)) ** 2 + (lz / (s.h / 2 - inset * 0.5)) ** 2 > 1) continue;
      const p = kit.make(type, rnd);
      p.position.set(cx + lx, base, cz + lz);
      p.rotation.y = rnd() * 6.28;
      g.add(p);
    }
  }
  return g;
}

function buildLine(l: LineObject): Group {
  const g = new Group();
  const dx = l.b.x - l.a.x;
  const dz = l.b.y - l.a.y;
  const len = Math.hypot(dx, dz);
  if (len < 1e-6) return g;
  const tex = l.height && l.height > 0 ? l.texture ?? 'plain' : 'plain';
  const th = tex === 'bush' ? 0.6 : tex === 'ivy' ? 0.15 : 0.1;
  const mat = tex === 'plain' ? flat('#2c3a31', 0.8) : surfaceMaterial(tex, Math.max(1, len / tileOf(tex)), Math.max(1, (l.height ?? 1) / tileOf(tex)), '#ffffff', tex === 'bush' || tex === 'ivy' ? 0.8 : 0.4);
  const angle = -Math.atan2(dz, dx);
  const seg = l.dashed ? 0.35 : len;
  const gap = l.dashed ? 0.25 : 0;
  for (let t = 0; t < len; t += seg + gap) {
    const sl = Math.min(seg, len - t);
    const h = l.height && l.height > 0 ? l.height : 0.02;
    const m = new Mesh(new BoxGeometry(sl, h, l.height ? th : 0.07), mat);
    const mid = t + sl / 2;
    m.position.set(l.a.x + (dx / len) * mid, l.height ? h / 2 : 0.04, l.a.y + (dz / len) * mid);
    m.rotation.y = angle;
    m.receiveShadow = true;
    m.castShadow = !!l.height;
    g.add(m);
  }
  return g;
}


const GLASS = () => new MeshStandardMaterial({ color: '#a9d4e8', transparent: true, opacity: 0.35, roughness: 0.1, metalness: 0.1 });

/** The door, window or gate that fills an opening; local x runs along the wall, local +z points inward. */
function buildOpeningModel(o: OpeningObject, w: number, height: number, sill: number): Group {
  const g = new Group();
  const put = (geo: BoxGeometry, mat: MeshStandardMaterial, x: number, y: number, z = 0) => {
    const m = new Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    g.add(m);
    return m;
  };
  const frame = flat('#e8e4da', 0.6);
  const f = 0.05;
  if (o.kind === 'window') {
    put(new BoxGeometry(w - 2 * f, height - 2 * f, 0.02), GLASS(), 0, sill + height / 2);
    put(new BoxGeometry(w, f, 0.1), frame, 0, sill + f / 2);
    put(new BoxGeometry(w, f, 0.1), frame, 0, sill + height - f / 2);
    put(new BoxGeometry(f, height, 0.1), frame, -w / 2 + f / 2, sill + height / 2);
    put(new BoxGeometry(f, height, 0.1), frame, w / 2 - f / 2, sill + height / 2);
    put(new BoxGeometry(f, height - 2 * f, 0.04), frame, 0, sill + height / 2);
    return g;
  }
  const gate = o.kind === 'gate';
  const wood = flat(gate ? '#7a5a3c' : '#6b4a32', 0.8);
  const add = (geo: BoxGeometry, mat: MeshStandardMaterial, x: number, y: number) => {
    const m = new Mesh(geo, mat);
    m.position.set(x, sill + y, 0);
    m.castShadow = true;
    g.add(m);
    return m;
  };
  if (gate) {
    // A closed plank-and-brace gate: vertical boards over a dark backing, ledgers and a diagonal brace on both faces, iron hinges.
    const boardWood = (rx: number, ry: number) => surfaceMaterial('wood', rx, ry, '#9c8468', 0.3);
    const iron = flat('#2b2b2b', 0.5);
    const n = Math.max(3, Math.round(w / 0.14));
    const bw = w / n;
    add(new BoxGeometry(w, height, 0.03), flat('#2f2418', 0.9), 0, height / 2);
    for (let i = 0; i < n; i++) add(new BoxGeometry(bw - 0.008, height, 0.045), boardWood(0.4, Math.max(1, height / 1.2)), -w / 2 + bw / 2 + i * bw, height / 2);
    const ledger = boardWood(Math.max(1, w / 0.6), 0.3);
    const braceLen = Math.hypot(w - 0.2, height - 0.5);
    const braceAngle = Math.atan2(height - 0.5, w - 0.2);
    for (const side of [1, -1]) {
      const z = side * 0.04;
      for (const y of [0.25, height - 0.25]) add(new BoxGeometry(w - 0.06, 0.12, 0.03), ledger, 0, y).position.z = z;
      const brace = new Mesh(new BoxGeometry(braceLen, 0.1, 0.03), boardWood(Math.max(1, braceLen / 0.6), 0.3));
      brace.position.set(0, sill + height / 2, z);
      brace.rotation.z = braceAngle;
      brace.castShadow = true;
      g.add(brace);
      for (const y of [0.25, height - 0.25]) add(new BoxGeometry(Math.min(0.35, w * 0.4), 0.025, 0.012), iron, -w / 2 + Math.min(0.35, w * 0.4) / 2, y).position.z = side * 0.058;
      add(new BoxGeometry(0.03, 0.12, 0.012), iron, w / 2 - 0.1, height * 0.5).position.z = side * 0.058;
    }
    add(new BoxGeometry(0.05, height, 0.1), boardWood(1, Math.max(1, height / 1.2)), -w / 2 + 0.025, height / 2);
    add(new BoxGeometry(0.05, height, 0.1), boardWood(1, Math.max(1, height / 1.2)), w / 2 - 0.025, height / 2);
  } else {
    add(new BoxGeometry(w - 0.04, height - 0.02, 0.045), wood, 0, height / 2);
    add(new BoxGeometry(0.06, 0.06, 0.08), flat('#c9b27a', 0.4), w / 2 - 0.12, height * 0.48);
  }
  return g;
}

/**
 * A wall from a to b (plan meters, local frame) with its openings cut out. `inset` shifts the wall's centre line
 * along the inward normal; `mat` supplies the material for a piece of the given length and height.
 */
function buildOpenWall(
  a: Pt,
  b: Pt,
  H: number,
  thick: number,
  inset: number,
  openings: OpeningObject[],
  mat: (len: number, h: number) => MeshStandardMaterial | MeshStandardMaterial[],
  shadow = true,
): Group {
  const g = new Group();
  const dx = b.x - a.x;
  const dz = b.y - a.y;
  const len = Math.hypot(dx, dz);
  if (len < 1e-6) return g;
  const ux = dx / len;
  const uz = dz / len;
  const nx = -uz;
  const nz = ux;
  const cx = (t: number) => a.x + ux * t + nx * inset;
  const cz = (t: number) => a.y + uz * t + nz * inset;
  const rot = -Math.atan2(dz, dx);
  const sizes = openings.map((o) => openingSize(o, len, H));
  const cuts = openings.map((o, i) => ({ t: num(o.t, len / 2), ...sizes[i] }));
  for (const pc of wallPieces(len, H, cuts)) {
    const pl = pc.t1 - pc.t0;
    const ph = pc.y1 - pc.y0;
    const m = new Mesh(new BoxGeometry(pl, ph, thick), mat(pl, ph));
    m.position.set(cx((pc.t0 + pc.t1) / 2), (pc.y0 + pc.y1) / 2, cz((pc.t0 + pc.t1) / 2));
    m.rotation.y = rot;
    m.castShadow = shadow;
    m.receiveShadow = true;
    g.add(m);
  }
  openings.forEach((o, i) => {
    const { w, sill, height } = sizes[i];
    const t = Math.min(Math.max(num(o.t, len / 2), w / 2), len - w / 2);
    const model = buildOpeningModel(o, w, height, sill);
    model.position.set(cx(t), 0, cz(t));
    model.rotation.y = rot;
    g.add(model);
  });
  return g;
}

/** A hollow rectangular building (so doors and windows can be real holes), built unrotated like buildBox. */
function buildShell(s: ShapeObject, openings: OpeningObject[]): Group {
  const g = new Group();
  const hgt = heightOf(s);
  const roof = s.surface === 'roof';
  const slab = Math.min(0.12, hgt / 4);
  const T = Math.min(0.15, s.w / 3, s.h / 3);
  const flatSide = flat(roof ? '#6e4639' : s.surface === 'wood' ? '#8f6a47' : s.surface === 'paving' || s.surface === 'cement' ? '#8d9094' : '#6b6558');
  const side = (len: number, h: number) => (s.surface === 'siding' ? surfaceMaterial('siding', len / 4, h / 1, '#ffffff', 0.15) : flatSide);
  const un = { ...s, rot: 0 };
  for (let e = 0; e < 4; e++) {
    const ed = shapeEdge(un, e);
    const mine = openings.filter((o) => o.edge === e);
    g.add(buildOpenWall(ed.a, ed.b, hgt - slab, T, -T / 2, mine, (l, h) => side(l, h)));
  }
  const top = roof ? flat('#8a5a4c', 0.85) : s.surface === 'siding' ? flat('#6c6f74', 0.8) : surfaceMaterial(s.surface as TextureKind, s.w / tileOf(s.surface), s.h / tileOf(s.surface));
  const lid = new Mesh(new BoxGeometry(s.w, slab, s.h), [flatSide, flatSide, top, flatSide, flatSide, flatSide]);
  lid.position.set(s.x + s.w / 2, hgt - slab / 2, s.y + s.h / 2);
  lid.castShadow = true;
  lid.receiveShadow = true;
  g.add(lid);
  return g;
}

/** A solid line (fence, wall, hedge) with its gates and doors cut out. */
function buildOpenLine(l: LineObject, openings: OpeningObject[]): Group {
  const H = l.height ?? 1;
  const tex = l.texture ?? 'plain';
  const th = tex === 'bush' ? 0.6 : tex === 'ivy' ? 0.15 : 0.1;
  const bump = tex === 'bush' || tex === 'ivy' ? 0.8 : 0.4;
  return buildOpenWall(l.a, l.b, H, th, 0, openings, (pl, ph) =>
    tex === 'plain' ? flat('#2c3a31', 0.8) : surfaceMaterial(tex, Math.max(1, pl / tileOf(tex)), Math.max(1, ph / tileOf(tex)), '#ffffff', bump),
  );
}

/** Builds a first-person walkthrough of `plan` on `canvas`, starting at `start` (plan meters). */
export function startWalk(canvas: HTMLCanvasElement, plan: Plan, start: Pt, pose?: WalkPose): Walk {
  const renderer = new WebGLRenderer({ canvas, antialias: true });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFSoftShadowMap;
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.95;

  const scene = new Scene();
  scene.fog = new Fog(SKY_HORIZON.getHex(), 60, 260);
  const sky = skyDome();
  scene.add(sky.mesh);
  const hemi = new HemisphereLight(0xdcecff, 0x6b7a5a, 1.1);
  scene.add(hemi, new AmbientLight(0xffffff, 0.25));
  const sun = new DirectionalLight(0xfff1d6, 2.6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  const cam = sun.shadow.camera;
  cam.left = cam.bottom = -45;
  cam.right = cam.top = 45;
  cam.near = 1;
  cam.far = 200;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.05;
  scene.add(sun, sun.target);

  // Sun state: direction drives the light, sky colors and the on-screen sun disc and day path.
  // Plan north is up on the 2D canvas (-z here), east is +x.
  const sunDir = new Vector3(0.4, 0.8, 0.3).normalize();
  const sunDisc = new Mesh(new SphereGeometry(9, 16, 12), new MeshBasicMaterial({ color: '#fff2b0', fog: false }));
  const pathMat = new LineBasicMaterial({ color: '#ffd37a', fog: false, transparent: true, opacity: 0.8 });
  const tickMat = new MeshBasicMaterial({ color: '#ffd37a', fog: false });
  const tickGeo = new SphereGeometry(2.2, 8, 6);
  const path = new Group();
  scene.add(sunDisc, path);
  const SKY_R = 340;
  const toDir = (az: number, alt: number, out = new Vector3()) => {
    const a = (az * Math.PI) / 180;
    const e = (alt * Math.PI) / 180;
    return out.set(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e));
  };
  const NIGHT_TOP = new Color('#0a1230');
  const NIGHT_HOR = new Color('#1b2442');
  const GLOW = new Color('#f2a066');
  const WARM = new Color('#ffb066');
  const WHITE = new Color('#fff1d6');
  const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
  let pathKey = '';
  const setSun = (cfg: SunSettings, minutes: number, north: number) => {
    const key = `${cfg.lat},${cfg.lon},${cfg.date},${north}`;
    if (key !== pathKey) {
      pathKey = key;
      for (const c of [...path.children]) {
        path.remove(c);
        (c as Mesh).geometry?.dispose();
      }
      const pts: Vector3[] = [];
      for (let m = 0; m <= 1440; m += 10) {
        const p = sunAt(cfg, m);
        if (p.altitude > 0) pts.push(toDir(p.azimuth + north, p.altitude).multiplyScalar(SKY_R));
        else if (pts.length > 1) break;
      }
      if (pts.length > 1) path.add(new Line(new BufferGeometry().setFromPoints(pts), pathMat));
      for (let h = 0; h < 24; h++) {
        const p = sunAt(cfg, h * 60);
        if (p.altitude <= 0) continue;
        const t = new Mesh(tickGeo, tickMat);
        t.position.copy(toDir(p.azimuth + north, p.altitude).multiplyScalar(SKY_R));
        path.add(t);
      }
    }
    const p = sunAt(cfg, minutes);
    toDir(p.azimuth + north, p.altitude, sunDir);
    sunDisc.position.copy(sunDir).multiplyScalar(SKY_R);
    sunDisc.visible = p.altitude > -2;
    const day = clamp01((p.altitude + 6) / 30);
    const glow = clamp01(1 - Math.abs(p.altitude - 2) / 10);
    const top = NIGHT_TOP.clone().lerp(SKY_TOP, day);
    const hor = NIGHT_HOR.clone().lerp(SKY_HORIZON, day).lerp(GLOW, glow * 0.7);
    sky.update(top, hor);
    (scene.fog as Fog).color.copy(hor);
    hemi.intensity = 0.15 + 0.95 * day;
    sun.intensity = 2.6 * clamp01(Math.sin((Math.max(0, p.altitude) * Math.PI) / 180) * 4);
    sun.color.copy(WARM).lerp(WHITE, clamp01(p.altitude / 25));
    sun.castShadow = p.altitude > 0.5;
  };
  setSun(defaultSun(), 12 * 60, 0);

  let stopped = false;
  /** Puts a shape's 3D object under a pivot at its center so the plan's rotation carries over. */
  const spin = (obj: Object3D, s: ShapeObject): Object3D => {
    if (!s.rot) return obj;
    const pivot = new Group();
    const cx = s.x + s.w / 2;
    const cz = s.y + s.h / 2;
    pivot.position.set(cx, 0, cz);
    pivot.rotation.y = (-s.rot * Math.PI) / 180;
    obj.position.x -= cx;
    obj.position.z -= cz;
    pivot.add(obj);
    return pivot;
  };

  // A small spinner while models download.
  const spinner = document.createElement('div');
  spinner.className = 'ui-spinner';
  spinner.hidden = true;
  spinner.setAttribute('role', 'status');
  spinner.setAttribute('aria-label', 'Loading models');
  canvas.parentElement?.append(spinner);
  let pending = 0;
  const busy = (d: number) => {
    pending += d;
    spinner.hidden = pending <= 0 || stopped;
  };

  /** Swaps a placeholder for a matching Poly Haven model once it has downloaded; failures keep the placeholder. */
  const upgradeFromPolyHaven = (s: ShapeObject, placeholder: Object3D, planter: boolean) => {
    void (async () => {
      busy(1);
      try {
        const id = planter ? PLANTER_ID : (await resolveAsset(s.label, s.surface))?.id;
        if (!id) return;
        const first = await loadAsset(id);
        if (stopped) return;
        let [nw, nd, nh] = sizeOf(first);
        // Turn long models to lie along the footprint's long side.
        const turn = !planter && ((nw > nd * 1.3 && s.h > s.w * 1.3) || (nd > nw * 1.3 && s.w > s.h * 1.3));
        if (turn) [nw, nd] = [nd, nw];
        // Beds longer than the box repeat it along their long side instead of stretching it.
        const alongX = s.w >= s.h;
        const n = planter ? Math.max(1, Math.round((alongX ? s.w : s.h) / (alongX ? nw : nd))) : 1;
        const cw = alongX ? s.w / n : s.w;
        const ch = alongX ? s.h : s.h / n;
        const sx = cw / nw;
        const sz = ch / nd;
        const bed = isBed(s);
        const sy = s.heightEdited || bed ? heightOf(s) / nh : Math.min(sx, sz);
        const group = new Group();
        for (let i = 0; i < n; i++) {
          const inner = i === 0 ? first : await loadAsset(id);
          if (!planter) applySurface(inner, s);
          inner.scale.set(turn ? sz : sx, sy, turn ? sx : sz);
          if (turn) inner.rotation.y = Math.PI / 2;
          inner.position.set(s.x + cw / 2 + (alongX ? i * cw : 0), 0, s.y + ch / 2 + (alongX ? 0 : i * ch));
          group.add(inner);
        }
        if (stopped) return;
        if (bed) placeholder.children[0].visible = false; // keep the vegetables, swap only the box
        else placeholder.parent?.remove(placeholder);
        group.position.y = bases.get(s.id) ?? 0;
        scene.add(spin(group, s));
      } catch {
        /* offline or unavailable: keep the placeholder */
      } finally {
        busy(-1);
      }
    })();
  };

  const hostedOn = (id: string) =>
    plan.objects.filter((o): o is OpeningObject => o.type === 'opening' && o.host === id && openingFrame(o, plan.objects) !== null);
  const shapes = plan.objects.filter((o): o is ShapeObject => o.type === 'shape');
  const bases = basesOf(shapes);
  const models = new Map(shapes.map((s) => [s.id, isGround(s) || isPlainLabel(s.label) ? undefined : modelFor(s.label)] as const));
  const ponds = shapes.filter((s) => s.surface === 'water' && s.kind === 'ellipse' && !models.get(s.id));
  scene.add(buildGround(ponds));
  for (const raw of shapes) {
    const ground = isGround(raw);
    const s = ground ? { ...raw, surface: surfaceOf(raw) } : raw;
    if (ground) {
      const sheet = buildGroundSheet(s);
      sheet.position.y += bases.get(raw.id) ?? 0;
      scene.add(spin(sheet, s));
      continue;
    }
    const water = s.surface === 'water' && s.kind === 'ellipse';
    const def = models.get(s.id);
    const pergola = isPergola(s);
    const plain = isPlainLabel(s.label);
    const mine = hostedOn(s.id);
    const shell = !pergola && !def && s.kind === 'rect' && !isBed(s) && s.surface !== 'water' && mine.length > 0;
    const obj = shell
      ? buildShell(s, mine)
      : pergola
      ? buildPergola(s)
      : def
      ? buildModel(s, def)
      : isBed(s) && !plain
        ? buildVeggieBed(s)
        : water
          ? buildPond(s)
          : s.surface === 'foliage' && s.kind === 'ellipse' && !plain
            ? buildPlant(s)
            : s.kind === 'rect'
              ? buildBox(s)
              : buildDisc(s);
    obj.position.y += bases.get(s.id) ?? 0;
    scene.add(spin(obj, s));
    if (pergola || shell) continue;
    if (plain) continue;
    const planter = !def && (isBed(s) || PLANTER_LABEL.test(s.label));
    if (planter || (!def && canUpgrade(s.label, s.surface))) upgradeFromPolyHaven(s, obj, planter);
  }
  for (const o of plan.objects) {
    if (o.type !== 'line' || (o.height ?? 0) <= 0) continue;
    const mine = o.dashed ? [] : hostedOn(o.id);
    scene.add(mine.length ? buildOpenLine(o, mine) : buildLine(o));
  }

  const camera = new PerspectiveCamera(70, 1, 0.1, 700);
  const pos = pose ? { x: pose.x, z: pose.y } : { x: start.x, z: start.y };
  let yaw = pose?.yaw ?? 0;
  let pitch = pose?.pitch ?? 0;

  const resize = () => {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  const ro = new ResizeObserver(resize);
  ro.observe(canvas);
  resize();

  const forward = () => ({ x: -Math.sin(yaw), z: -Math.cos(yaw) });
  const move = (f: number, s: number) => {
    const d = forward();
    pos.x += d.x * f + Math.cos(yaw) * s;
    pos.z += d.z * f - Math.sin(yaw) * s;
  };

  const keys = new Set<string>();
  const onKey = (e: KeyboardEvent, down: boolean) => {
    if (e.metaKey || e.ctrlKey || e.altKey || e.target instanceof HTMLInputElement) return;
    const k = e.key.toLowerCase();
    if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'shift'].includes(k)) {
      e.preventDefault();
      if (down) keys.add(k);
      else keys.delete(k);
    }
  };
  const kd = (e: KeyboardEvent) => onKey(e, true);
  const ku = (e: KeyboardEvent) => onKey(e, false);
  const blur = () => keys.clear();
  addEventListener('keydown', kd);
  addEventListener('keyup', ku);
  addEventListener('blur', blur);

  let drag: { x: number; y: number } | null = null;
  const down = (e: PointerEvent) => {
    drag = { x: e.clientX, y: e.clientY };
    canvas.setPointerCapture(e.pointerId);
  };
  const moveP = (e: PointerEvent) => {
    if (!drag) return;
    yaw -= (e.clientX - drag.x) * 0.005;
    pitch = Math.max(-1.4, Math.min(1.4, pitch - (e.clientY - drag.y) * 0.005));
    drag = { x: e.clientX, y: e.clientY };
  };
  const up = () => (drag = null);
  const setFov = (f: number) => {
    camera.fov = Math.max(15, Math.min(90, f));
    camera.updateProjectionMatrix();
  };
  let gestureFov = 70;
  const gStart = (e: Event) => {
    e.preventDefault();
    gestureFov = camera.fov;
  };
  const gChange = (e: Event) => {
    e.preventDefault();
    setFov(gestureFov / ((e as Event & { scale: number }).scale || 1));
  };
  const wheel = (e: WheelEvent) => {
    e.preventDefault();
    if (e.ctrlKey) {
      setFov(camera.fov * Math.exp(e.deltaY * 0.012));
      return;
    }
    move(-e.deltaY * 0.02, e.deltaX * 0.02);
  };
  canvas.addEventListener('pointerdown', down);
  canvas.addEventListener('pointermove', moveP);
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('wheel', wheel, { passive: false });
  canvas.addEventListener('gesturestart', gStart);
  canvas.addEventListener('gesturechange', gChange);

  let raf = 0;
  let last = performance.now();
  const frame = (now: number) => {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    const speed = keys.has('shift') ? RUN : WALK;
    const f = (keys.has('w') || keys.has('arrowup') ? 1 : 0) - (keys.has('s') || keys.has('arrowdown') ? 1 : 0);
    const s = (keys.has('d') || keys.has('arrowright') ? 1 : 0) - (keys.has('a') || keys.has('arrowleft') ? 1 : 0);
    if (f || s) move(f * speed * dt, s * speed * dt);
    camera.position.set(pos.x, EYE, pos.z);
    camera.rotation.set(pitch, yaw, 0, 'YXZ');
    sun.target.position.set(pos.x, 0, pos.z);
    sun.position.set(pos.x + sunDir.x * 80, sunDir.y * 80, pos.z + sunDir.z * 80);
    renderer.render(scene, camera);
  };
  raf = requestAnimationFrame(frame);

  const capture = async (at: Pt, eye: number, width: number): Promise<Blob> => {
    for (let i = 0; i < 100 && pending > 0; i++) await new Promise((r) => setTimeout(r, 100));
    cancelAnimationFrame(raf);
    const size = Math.round(width / 4);
    renderer.setPixelRatio(1);
    renderer.setSize(size, size, false);
    const cam = new PerspectiveCamera(90, 1, 0.1, 700);
    cam.position.set(at.x, eye, at.y);
    sun.target.position.set(at.x, 0, at.y);
    sun.position.set(at.x + sunDir.x * 80, sunDir.y * 80, at.y + sunDir.z * 80);
    const tmp = document.createElement('canvas');
    tmp.width = tmp.height = size;
    const t2 = tmp.getContext('2d', { willReadFrequently: true })!;
    const faces = FACES.map((f) => {
      cam.up.set(...f.up);
      cam.lookAt(at.x + f.forward[0], eye + f.forward[1], at.y + f.forward[2]);
      renderer.render(scene, cam);
      t2.drawImage(renderer.domElement, 0, 0, size, size);
      return t2.getImageData(0, 0, size, size).data;
    });
    const out = document.createElement('canvas');
    out.width = width;
    out.height = width / 2;
    out.getContext('2d')!.putImageData(toEquirect(faces, size, width), 0, 0);
    return new Promise<Blob>((res, rej) => out.toBlob((b) => (b ? res(b) : rej(new Error('encode'))), 'image/jpeg', 0.9));
  };

  return {
    setSun,
    capture,
    stop() {
      const last = { x: pos.x, y: pos.z, yaw, pitch };
      stopped = true;
      spinner.remove();
      cancelAnimationFrame(raf);
      ro.disconnect();
      removeEventListener('keydown', kd);
      removeEventListener('keyup', ku);
      removeEventListener('blur', blur);
      canvas.removeEventListener('pointerdown', down);
      canvas.removeEventListener('pointermove', moveP);
      canvas.removeEventListener('pointerup', up);
      canvas.removeEventListener('pointercancel', up);
      canvas.removeEventListener('wheel', wheel);
      canvas.removeEventListener('gesturestart', gStart);
      canvas.removeEventListener('gesturechange', gChange);
      scene.traverse((o: Object3D) => {
        const m = o as Mesh;
        (m.geometry as BufferGeometry | undefined)?.dispose();
        const mats = Array.isArray(m.material) ? m.material : m.material ? [m.material] : [];
        for (const mat of mats as Material[]) {
          const t = mat as MeshStandardMaterial;
          (t.map as Texture | null)?.dispose();
          mat.dispose();
        }
      });
      disposeTextures();
      renderer.dispose();
      return last;
    },
  };
}
