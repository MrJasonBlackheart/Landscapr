/**
 * The Plan is the single serializable document. World coordinates are always
 * METERS (canonical), so changing the grid unit/size never moves anything.
 * Steps 2-4 add entries to `objects` (lines, shapes, labels) and a 3D view
 * reads the same document.
 */
export type Unit = 'ft' | 'in' | 'm' | 'cm';

export const UNITS: Record<Unit, { label: string; meters: number }> = {
  ft: { label: 'Feet', meters: 0.3048 },
  in: { label: 'Inches', meters: 0.0254 },
  m: { label: 'Meters', meters: 1 },
  cm: { label: 'Centimeters', meters: 0.01 },
};

export interface PlanSettings {
  unit: Unit;
  /** Real-world size of one grid square, expressed in `unit`. */
  gridSize: number;
  /** Drawing and dragging snap to the grid; off = free-form. Missing (older saves) means on. */
  snap?: boolean;
  /** Where and when the 3D sun is computed. */
  /** Degrees clockwise from the top of the plan to true north (where the north arrow points). Missing = 0. */
  north?: number;
  sun?: { lat: number; lon: number; date: string };
}

export interface Pt {
  x: number;
  y: number;
}

/** A straight segment between two grid-snapped points (meters). */
export type LineTexture = 'plain' | 'wood' | 'brick' | 'rock' | 'flagstone' | 'siding' | 'bush' | 'ivy';

export const LINE_TEXTURES: { value: LineTexture; label: string }[] = [
  { value: 'plain', label: 'Plain' },
  { value: 'bush', label: 'Bush' },
  { value: 'ivy', label: 'Ivy' },
  { value: 'wood', label: 'Wood' },
  { value: 'brick', label: 'Brick' },
  { value: 'rock', label: 'Rock' },
  { value: 'flagstone', label: 'Flagstone' },
  { value: 'siding', label: 'Siding' },
];

export interface LineObject {
  id: string;
  type: 'line';
  a: Pt;
  b: Pt;
  dashed: boolean;
  /** 3D height in meters; 0 or unset renders flat on the ground. */
  height?: number;
  /** 3D texture for a line with height. */
  texture?: LineTexture;
  /** Locked lines can't be edited, moved or deleted. */
  locked: boolean;
  /** Lines drawn in one click-sequence share a chain; a closed chain is a shape with an area. */
  chain: string;
}

export type Surface = 'plain' | 'mulch' | 'soil' | 'gravel' | 'paving' | 'wood' | 'turf' | 'water' | 'foliage' | 'siding' | 'rock' | 'brick' | 'flagstone' | 'roof' | 'cement';

export const SURFACES: { value: Surface; label: string }[] = [
  { value: 'plain', label: 'Plain' },
  { value: 'mulch', label: 'Mulch' },
  { value: 'soil', label: 'Soil' },
  { value: 'gravel', label: 'Gravel' },
  { value: 'paving', label: 'Paving' },
  { value: 'cement', label: 'Cement' },
  { value: 'wood', label: 'Wood' },
  { value: 'turf', label: 'Turf' },
  { value: 'water', label: 'Water' },
  { value: 'foliage', label: 'Foliage' },
  { value: 'siding', label: 'Siding' },
  { value: 'rock', label: 'Rock' },
  { value: 'brick', label: 'Brick' },
  { value: 'flagstone', label: 'Flagstone' },
  { value: 'roof', label: 'Roof' },
];

/** A rectangle or ellipse filling the box with top-left (x, y), grid-snapped (meters). */
export interface ShapeObject {
  id: string;
  type: 'shape';
  kind: 'rect' | 'ellipse';
  x: number;
  y: number;
  w: number;
  h: number;
  label: string;
  surface: Surface;
  /** 3D height in meters (depth for water). Missing on older saves: see `heightOf`. */
  height?: number;
  /** Set when the user typed a 3D height; label-matched models then follow it instead of keeping their proportions. */
  heightEdited?: boolean;
  /** Meters between the ground and the underside of the shape in 3D (roofs default to 8 ft). */
  raised?: number;
  /** Stacking order, lowest first (default 0). A shape on a higher layer sits on top of the lower-layer shapes it overlaps. */
  layer?: number;
  /** Degrees clockwise (as seen on the plan) about the shape's center; missing = 0. */
  rot?: number;
  locked: boolean;
}

export type OpeningKind = 'door' | 'window' | 'gate';

/** A door, window or gate set into a host: one edge of a rectangle shape (0 top, 1 right, 2 bottom, 3 left) or a line. */
export interface OpeningObject {
  id: string;
  type: 'opening';
  kind: OpeningKind;
  /** Id of the host shape or line. */
  host: string;
  /** Edge of a rectangle host; unused for lines. */
  edge: number;
  /** Meters from the start of the host edge to the opening's center. */
  t: number;
  w: number;
  height: number;
  /** Meters from the ground to the bottom of the opening (windows). */
  sill: number;
  /** Which side doors and gates swing toward: 'out' is away from the building's inside / the line's right-hand side. */
  swing: 'in' | 'out';
  /** Hinge at the start ('left') or end ('right') of the host edge. */
  hinge: 'left' | 'right';
  locked: boolean;
}

export const OPENINGS: { id: OpeningKind; label: string; w: number; height: number; sill: number }[] = [
  { id: 'door', label: 'Door', w: 0.91, height: 2.03, sill: 0 },
  { id: 'window', label: 'Window', w: 1.2, height: 1.2, sill: 0.9 },
  { id: 'gate', label: 'Gate', w: 1.0, height: 1.2, sill: 0 },
];

export type PlanObject = LineObject | ShapeObject | OpeningObject;

/** Palette entries; sizes are in feet and rounded to the grid when placed. */
export interface Preset {
  id: string;
  label: string;
  kind: ShapeObject['kind'];
  surface: Surface;
  w: number;
  h: number;
  /** 3D height in feet (depth for water). */
  height: number;
  named: boolean;
}

export const PRESETS: Preset[] = [
  { id: 'rect', label: 'Rectangle', kind: 'rect', surface: 'plain', w: 6, h: 4, height: 1, named: false },
  { id: 'circle', label: 'Circle', kind: 'ellipse', surface: 'plain', w: 6, h: 6, height: 1, named: false },
  { id: 'bed', label: 'Bed', kind: 'rect', surface: 'mulch', w: 8, h: 4, height: 0.5, named: true },
  { id: 'lawn', label: 'Lawn', kind: 'rect', surface: 'turf', w: 20, h: 15, height: 0.1, named: true },
  { id: 'patio', label: 'Patio', kind: 'rect', surface: 'paving', w: 12, h: 10, height: 0.3, named: true },
  { id: 'deck', label: 'Deck', kind: 'rect', surface: 'wood', w: 12, h: 10, height: 1.5, named: true },
  { id: 'path', label: 'Path', kind: 'rect', surface: 'gravel', w: 10, h: 3, height: 0.1, named: true },
  { id: 'tree', label: 'Tree', kind: 'ellipse', surface: 'foliage', w: 15, h: 15, height: 25, named: true },
  { id: 'shrub', label: 'Shrub', kind: 'ellipse', surface: 'foliage', w: 4, h: 4, height: 3, named: true },
  { id: 'house', label: 'House', kind: 'rect', surface: 'siding', w: 30, h: 20, height: 10, named: true },
  { id: 'pergola', label: 'Pergola', kind: 'rect', surface: 'wood', w: 12, h: 10, height: 8, named: true },
  { id: 'pond', label: 'Pond', kind: 'ellipse', surface: 'water', w: 8, h: 6, height: 2, named: true },
];

const DEFAULT_HEIGHT_FT: Record<Surface, number> = {
  plain: 1, mulch: 0.5, soil: 0.3, gravel: 0.1, paving: 0.3, cement: 0.1, wood: 1.5, turf: 0.1, water: 2, foliage: 8, siding: 10, rock: 0.3, brick: 0.3, flagstone: 0.3, roof: 0.5,
};

/** 3D height in meters, falling back to a per-surface default for shapes saved before heights existed. */
export const heightOf = (s: ShapeObject): number =>
  isGround(s) ? GROUND_HEIGHT : (s.height ?? DEFAULT_HEIGHT_FT[s.surface] * UNITS.ft.meters);

/** A shape labeled "ground" is a base layer: drawn under other shapes, paper-thin in 3D, and textured from the rest of its label. */
/** A label ending in "_0" opts out of 3D model lookup: the shape renders as a plain extruded form. */
export const isPlainLabel = (label: string): boolean => /_0\s*$/.test(label);
/** The label as shown to the user, without the "_0" suffix. */
export const shownLabel = (label: string): string => label.replace(/_0\s*$/, '');

export const isGround = (s: Pick<ShapeObject, 'label'>): boolean => /\bground\b/i.test(shownLabel(s.label));
export const GROUND_HEIGHT = 0.02;

export const isPergola = (s: Pick<ShapeObject, 'label'>): boolean => /\bpergola\b/i.test(shownLabel(s.label));

/** Meters from the ground to the underside of a floating shape; 0 for anything resting on the ground. */
export const raisedOf = (s: ShapeObject): number => s.raised ?? (s.surface === 'roof' ? 2.44 : 0);

/** The span a shape covers overhead without a solid column below it (roofs, raised shapes, pergola slats), or null. */
export function canopyOf(s: ShapeObject): { lo: number; hi: number } | null {
  const h = heightOf(s);
  const r = raisedOf(s);
  if (r > 0) return { lo: r, hi: r + h };
  return isPergola(s) ? { lo: h * 0.9, hi: h } : null;
}

/** Shapes in paint order: by layer, then elevation (raised shapes above ones at ground level), then ground under the rest, then creation order. */
export function drawOrder<T extends ShapeObject>(shapes: T[]): T[] {
  return shapes
    .map((s, i) => ({ s, i }))
    .sort((a, b) => (a.s.layer ?? 0) - (b.s.layer ?? 0) || raisedOf(a.s) - raisedOf(b.s) || +!isGround(a.s) - +!isGround(b.s) || a.i - b.i)
    .map((e) => e.s);
}

const overlaps = (a: ShapeObject, b: ShapeObject) => {
  const p = boundsOf(a);
  const q = boundsOf(b);
  return p.x0 < q.x1 && q.x0 < p.x1 && p.y0 < q.y1 && q.y0 < p.y1;
};

/** A roof with no elevation of its own: it sits on top of the buildings under it instead of at a fixed height. */
const autoRoof = (s: ShapeObject) => s.surface === 'roof' && s.raised === undefined;
const MIN_WALL = 1;

/**
 * Height of each shape's underside in 3D: its raised value, or for a higher layer the top of the lower-layer shapes
 * it overlaps. An unraised roof rests on the tallest solid shape beneath it.
 */
export function basesOf(shapes: ShapeObject[]): Map<string, number> {
  const base = new Map<string, number>();
  const done: ShapeObject[] = [];
  const byLayer = [...shapes].sort((a, b) => (a.layer ?? 0) - (b.layer ?? 0) || +autoRoof(a) - +autoRoof(b));
  for (const s of byLayer) {
    const lift = raisedOf(s);
    let b = lift;
    if (!lift && (s.layer ?? 0) > 0)
      for (const o of done)
        if ((o.layer ?? 0) < (s.layer ?? 0) && o.surface !== 'water' && !canopyOf(o) && overlaps(s, o)) b = Math.max(b, base.get(o.id)! + heightOf(o));
    if (autoRoof(s)) {
      const under = shapes.filter((o) => o !== s && o.surface !== 'roof' && o.surface !== 'water' && !canopyOf(o) && !isGround(o) && heightOf(o) >= MIN_WALL && overlaps(s, o));
      if (under.length) b = Math.max(...under.map((o) => (base.get(o.id) ?? 0) + heightOf(o)));
    }
    base.set(s.id, b);
    done.push(s);
  }
  return base;
}

/** The surface a shape renders with. A ground shape uses its Surface dropdown when one is chosen; otherwise (plain) it reads rock, brick, flagstone or grass from its label, defaulting to soil. */
export function surfaceOf(s: ShapeObject): Surface {
  if (!isGround(s) || s.surface !== 'plain') return s.surface;
  const l = shownLabel(s.label).toLowerCase();
  if (l.includes('flagstone') || l.includes('flag stone')) return 'flagstone';
  if (l.includes('brick')) return 'brick';
  if (l.includes('rock') || l.includes('stone')) return 'rock';
  if (l.includes('grass') || l.includes('turf') || l.includes('lawn')) return 'turf';
  return 'soil';
}

/** Axis-aligned box (meters) enclosing a shape, including its rotation. */
export function boundsOf(s: ShapeObject): { x0: number; y0: number; x1: number; y1: number } {
  const r = ((s.rot ?? 0) * Math.PI) / 180;
  const ex = (Math.abs(Math.cos(r)) * s.w + Math.abs(Math.sin(r)) * s.h) / 2;
  const ey = (Math.abs(Math.sin(r)) * s.w + Math.abs(Math.cos(r)) * s.h) / 2;
  const cx = s.x + s.w / 2;
  const cy = s.y + s.h / 2;
  return { x0: cx - ex, y0: cy - ey, x1: cx + ex, y1: cy + ey };
}

/** Optional photo under the grid for tracing. The image itself lives in IndexedDB. */
export interface Background {
  /** Top-left corner and width in meters; height follows `aspect` (height / width). */
  x: number;
  y: number;
  width: number;
  aspect: number;
  opacity: number;
  /** Hidden from the plan but kept, with its calibration. */
  hidden?: boolean;
  /** Locked photos can't be moved, rotated or re-calibrated. */
  locked?: boolean;
  /** Degrees clockwise about the photo's center; missing = 0. */
  rot?: number;
}

/** A spot to render as a photoreal 360° panorama. Eye height is in meters. */
export interface Viewpoint {
  id: string;
  name: string;
  x: number;
  y: number;
  eye: number;
}

/** A reference photo for the photoreal render. The image itself lives in IndexedDB (see store/photos.ts). */
export interface PhotoRef {
  id: string;
  kind: 'space' | 'inspiration';
  name: string;
  /** Space photos only: the viewpoint this photo was taken near. */
  viewpointId?: string;
}

export interface Plan {
  settings: PlanSettings;
  objects: PlanObject[];
  background: Background | null;
  viewpoints?: Viewpoint[];
  photos?: PhotoRef[];
}

export const EYE_HEIGHT = 1.6;
/** The `placing` id the place tool uses for dropping a viewpoint. */
export const VIEWPOINT = 'viewpoint';

/** Next default name: "Viewpoint 1", "Viewpoint 2", ... skipping names already taken. */
export function nextViewpointName(vps: Viewpoint[] = []): string {
  let n = vps.length + 1;
  while (vps.some((v) => v.name === `Viewpoint ${n}`)) n++;
  return `Viewpoint ${n}`;
}

/** Removing a viewpoint also unlinks the space photos that pointed at it. */
export function withoutViewpoint(plan: Plan, id: string): Plan {
  return {
    ...plan,
    viewpoints: (plan.viewpoints ?? []).filter((v) => v.id !== id),
    photos: plan.photos?.map((p) => (p.viewpointId === id ? { ...p, viewpointId: undefined } : p)),
  };
}

/** Pan/zoom. screen = world * zoom + (x, y). zoom is pixels per meter. */
export interface View {
  x: number;
  y: number;
  zoom: number;
}

export const gridMeters = (s: PlanSettings): number => s.gridSize * UNITS[s.unit].meters;

export const defaultPlan = (): Plan => ({
  settings: { unit: 'ft', gridSize: 1, snap: true },
  objects: [],
  background: null,
});

/** 100% zoom: 24px per foot. Everything else is relative to this. */
export const DEFAULT_ZOOM = 24 / UNITS.ft.meters;

/** Origin is centered on the viewport on first load (set by main). */
export const defaultView = (): View => ({ x: 0, y: 0, zoom: DEFAULT_ZOOM });
