import { placeShape, snap } from '../model/geometry';
import { PRESETS, SURFACES, UNITS, shownLabel, type Plan, type Pt, type ShapeObject, type Surface, type Unit } from '../model/plan';

/**
 * Structured edits to the plan. The AI chat produces these (as JSON); the built-in rule parser below produces
 * the same thing, so everything is validated and applied through one path. Distances are in meters.
 */
export type ShapeFields = Partial<Pick<ShapeObject, 'label' | 'surface' | 'height' | 'raised' | 'layer' | 'rot' | 'w' | 'h'>>;
export type Op =
  | { op: 'add'; preset: string; label?: string; x?: number; y?: number; set?: ShapeFields }
  | { op: 'update'; id: string; set: ShapeFields }
  | { op: 'move'; id: string; dx: number; dy: number }
  | { op: 'remove'; id: string };

export interface Ctx {
  /** Where new shapes go when no position is given (plan meters). */
  center: Pt;
  /** Grid step for snapping. */
  step: number;
  newId: () => string;
}

const MAX_SIZE = 500;
const MAX_HEIGHT = 100;
const finite = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n);

function checkFields(f: ShapeFields): string | null {
  if (f.surface !== undefined && !SURFACES.some((s) => s.value === f.surface)) return `Unknown surface "${f.surface}"`;
  if (f.label !== undefined && typeof f.label !== 'string') return 'Label must be text';
  for (const k of ['w', 'h'] as const) if (f[k] !== undefined && !(finite(f[k]) && f[k]! >= 0.001 && f[k]! <= MAX_SIZE)) return `Size out of range`;
  for (const k of ['height', 'raised'] as const) if (f[k] !== undefined && !(finite(f[k]) && f[k]! >= 0 && f[k]! <= MAX_HEIGHT)) return `${k} out of range`;
  if (f.layer !== undefined && !(Number.isInteger(f.layer) && Math.abs(f.layer) <= 99)) return 'Layer must be a whole number';
  if (f.rot !== undefined && !finite(f.rot)) return 'Rotation must be a number';
  return null;
}

/** Splits ops into those that are safe to apply and human-readable reasons for the rest. */
export function validateOps(plan: Plan, ops: Op[]): { ok: Op[]; errors: string[] } {
  const shapes = new Set(plan.objects.filter((o) => o.type === 'shape').map((o) => o.id));
  const ok: Op[] = [];
  const errors: string[] = [];
  for (const op of ops) {
    let err: string | null = null;
    if (op.op === 'add') {
      if (!PRESETS.some((p) => p.id === op.preset)) err = `Unknown object "${op.preset}"`;
      else if ((op.x !== undefined && !finite(op.x)) || (op.y !== undefined && !finite(op.y))) err = 'Bad position';
      else err = checkFields({ ...op.set, label: op.label ?? op.set?.label });
    } else if (op.op === 'update') err = !shapes.has(op.id) ? 'That object no longer exists' : checkFields(op.set);
    else if (op.op === 'move') err = !shapes.has(op.id) ? 'That object no longer exists' : finite(op.dx) && finite(op.dy) ? null : 'Bad distance';
    else if (op.op === 'remove') err = shapes.has(op.id) ? null : 'That object no longer exists';
    else err = 'Unknown change';
    if (err) errors.push(err);
    else ok.push(op);
  }
  return { ok, errors };
}

/** Applies already-validated ops as a single plan change; `touched` lists the shapes that were added or changed. */
export function applyOps(plan: Plan, ops: Op[], ctx: Ctx): { plan: Plan; touched: string[] } {
  let objects = plan.objects;
  const touched: string[] = [];
  const edit = (id: string, fn: (s: ShapeObject) => ShapeObject) => {
    objects = objects.map((o) => (o.type === 'shape' && o.id === id ? fn(o) : o));
    touched.push(id);
  };
  for (const op of ops) {
    if (op.op === 'add') {
      const preset = PRESETS.find((p) => p.id === op.preset)!;
      const id = ctx.newId();
      let s = placeShape(preset, { x: op.x ?? ctx.center.x, y: op.y ?? ctx.center.y }, ctx.step, id);
      const f = { ...op.set, label: op.label ?? op.set?.label };
      s = { ...s, ...(f.label !== undefined ? { label: f.label } : {}) };
      s = withFields(s, f);
      objects = [...objects, s];
      touched.push(id);
    } else if (op.op === 'update') edit(op.id, (s) => withFields(s, op.set));
    else if (op.op === 'move') edit(op.id, (s) => ({ ...s, x: snap(s.x + op.dx, 0.001), y: snap(s.y + op.dy, 0.001) }));
    else if (op.op === 'remove') objects = objects.filter((o) => o.id !== op.id);
  }
  return { plan: { ...plan, objects }, touched: touched.filter((id) => objects.some((o) => o.id === id)) };
}

function withFields(s: ShapeObject, f: ShapeFields): ShapeObject {
  const next = { ...s, ...Object.fromEntries(Object.entries(f).filter(([, v]) => v !== undefined)) };
  if (f.height !== undefined) next.heightEdited = true;
  if (f.w !== undefined || f.h !== undefined) {
    // Resize about the center so the object grows in place.
    next.x = s.x + (s.w - next.w) / 2;
    next.y = s.y + (s.h - next.h) / 2;
  }
  return next;
}

const SURFACE_WORDS: Record<string, Surface> = { grass: 'turf', lawn: 'turf', concrete: 'cement', pavers: 'paving', stone: 'rock', dirt: 'soil', bark: 'mulch', shingle: 'roof', shingles: 'roof' };
export const surfaceFromWord = (w: string): Surface | undefined =>
  SURFACE_WORDS[w] ?? SURFACES.find((s) => s.value === w || s.label.toLowerCase() === w)?.value;

const unitMeters = (u: string | undefined, fallback: Unit): number => {
  const key = u && /^(ft|feet|foot)$/.test(u) ? 'ft' : u && /^(m|meters?|metres?)$/.test(u) ? 'm' : u && /^(in|inch|inches)$/.test(u) ? 'in' : u === 'cm' ? 'cm' : fallback;
  return UNITS[key as Unit].meters;
};

/** Shapes whose name matches `name` (exact first, then contains), ignoring case and a plural "s". */
export function findShapes(plan: Plan, name: string): ShapeObject[] {
  const n = name.trim().toLowerCase().replace(/^(the|my|a|an)\s+/, '');
  const base = n.endsWith('s') && n.length > 3 ? n.slice(0, -1) : n;
  const shapes = plan.objects.filter((o): o is ShapeObject => o.type === 'shape');
  const named = (s: ShapeObject) => shownLabel(s.label).trim().toLowerCase();
  const exact = shapes.filter((s) => [n, base].includes(named(s)));
  return exact.length ? exact : shapes.filter((s) => named(s) !== '' && (named(s).includes(base) || base.includes(named(s))));
}

const NUM = String.raw`(\d+(?:\.\d+)?)`;
const UNIT = String.raw`(ft|feet|foot|m|meters?|metres?|in|inch|inches|cm)?`;
const DIRS: Record<string, [number, number]> = { north: [0, -1], up: [0, -1], south: [0, 1], down: [0, 1], east: [1, 0], right: [1, 0], west: [-1, 0], left: [-1, 0] };

export interface Parsed {
  ops: Op[];
  reply: string;
}

/** A small rule-based stand-in for the AI: understands a handful of plain-English edits. */
export function parseCommand(text: string, plan: Plan): Parsed {
  const t = text.trim().replace(/[.!]+$/, '');
  const low = t.toLowerCase();
  const unit = plan.settings.unit;
  const one = (name: string, then: (s: ShapeObject) => Parsed): Parsed => {
    const hits = findShapes(plan, name);
    if (!hits.length) return { ops: [], reply: `I couldn't find anything called "${name}".` };
    if (hits.length > 1) return { ops: [], reply: `There are ${hits.length} objects matching "${name}". Select one and say "this", or give it a unique name.` };
    return then(hits[0]);
  };
  let m: RegExpMatchArray | null;

  if ((m = low.match(/^(?:add|place|put|create)\s+(?:an?\s+|the\s+)?(.+?)(?:\s+(?:called|named)\s+(.+))?$/))) {
    const what = m[1].replace(/\s+/g, ' ');
    const preset = PRESETS.find((p) => p.id === what || p.label.toLowerCase() === what || p.label.toLowerCase() === singularWord(what));
    if (!preset) return { ops: [], reply: `I don't know how to add "${what}". Try: ${PRESETS.map((p) => p.label.toLowerCase()).join(', ')}.` };
    const label = m[2] ? t.slice(t.toLowerCase().lastIndexOf(m[2])) : undefined;
    return { ops: [{ op: 'add', preset: preset.id, label }], reply: `Added a ${label ?? preset.label.toLowerCase()} in the middle of your view.` };
  }
  if ((m = low.match(/^(?:delete|remove)\s+(.+)$/))) {
    return one(m[1], (s) => ({ ops: [{ op: 'remove', id: s.id }], reply: `Removed ${describe(s)}.` }));
  }
  if ((m = low.match(/^rename\s+(.+?)\s+to\s+(.+)$/))) {
    const label = t.slice(t.length - m[2].length);
    return one(m[1], (s) => ({ ops: [{ op: 'update', id: s.id, set: { label } }], reply: `Renamed ${describe(s)} to ${label}.` }));
  }
  if ((m = low.match(new RegExp(`^move\\s+(.+?)\\s+${NUM}\\s*${UNIT}\\s+(north|south|east|west|up|down|left|right)$`)))) {
    const d = Number(m[2]) * unitMeters(m[3], unit);
    const [ux, uy] = DIRS[m[4]];
    return one(m[1], (s) => ({ ops: [{ op: 'move', id: s.id, dx: ux * d, dy: uy * d }], reply: `Moved ${describe(s)} ${m![2]} ${m![3] ?? unit} ${m![4]}.` }));
  }
  if ((m = low.match(new RegExp(`^(?:set|make|change)\\s+(.+?)\\s+(?:height\\s+)?(?:to\\s+|be\\s+)?${NUM}\\s*${UNIT}\\s*(?:tall|high)?$`)))) {
    const h = Number(m[2]) * unitMeters(m[3], unit);
    return one(m[1].replace(/\s+height$/, ''), (s) => ({ ops: [{ op: 'update', id: s.id, set: { height: h } }], reply: `Set ${describe(s)} to ${m![2]} ${m![3] ?? unit} tall.` }));
  }
  if ((m = low.match(/^(?:make|change|set)\s+(.+?)\s+(?:to\s+|into\s+|out of\s+)?(\w+)$/)) && surfaceFromWord(m[2])) {
    const surface = surfaceFromWord(m[2])!;
    return one(m[1].replace(/\s+surface$/, ''), (s) => ({ ops: [{ op: 'update', id: s.id, set: { surface } }], reply: `Made ${describe(s)} ${m![2]}.` }));
  }
  return { ops: [], reply: 'I can add, remove, rename, move, resize or re-surface things, for example "make the patio brick" or "add a pergola".' };
}

const singularWord = (w: string) => (w.endsWith('s') ? w.slice(0, -1) : w);
const describe = (s: ShapeObject) => `the ${shownLabel(s.label).trim().toLowerCase() || 'shape'}`;
