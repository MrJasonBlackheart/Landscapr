import { HANDLES, closedShapes, dist, formatArea, formatLength, handlePos, nearestHost, openingFrame, placeShape, rotateHandlePos, ROTATE_GAP_PX } from '../model/geometry';
import { OPENINGS, PRESETS, drawOrder, gridMeters, isGround, shownLabel, surfaceOf, type Background, type LineObject, type OpeningObject, type Plan, type Pt, type ShapeObject, type Surface, type View } from '../model/plan';
import type { EditorState } from '../store/store';
import { gridLevel, worldToScreen } from './viewport';

export interface ObjectColors {
  object: string;
  selection: string;
  halo: string;
  font: string;
  shapeStroke: string;
  surfaces: Record<Surface, string>;
}

const DASH = [8, 6];

export function drawBackground(
  ctx: CanvasRenderingContext2D,
  dpr: number,
  view: View,
  bg: Background,
  img: CanvasImageSource,
): void {
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  if (bg.hidden) return;
  const p = worldToScreen(view, bg.x, bg.y);
  const w = bg.width * view.zoom;
  const h = w * bg.aspect;
  ctx.globalAlpha = bg.opacity;
  ctx.translate(p.x + w / 2, p.y + h / 2);
  ctx.rotate(((bg.rot ?? 0) * Math.PI) / 180);
  ctx.drawImage(img, -w / 2, -h / 2, w, h);
  ctx.globalAlpha = 1;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

/** Draws plan objects and editor overlays in CSS pixels. */
export function drawObjects(
  ctx: CanvasRenderingContext2D,
  dpr: number,
  view: View,
  plan: Plan,
  editor: EditorState,
  c: ObjectColors,
  outlineOnly = false,
): void {
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.font = `500 12px ${c.font}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const unit = plan.settings.unit;
  const sp = (p: Pt) => worldToScreen(view, p.x, p.y);
  const shapes = plan.objects.filter((o): o is ShapeObject => o.type === 'shape');
  const lines = plan.objects.filter((o): o is LineObject => o.type === 'line');
  const picked = outlineOnly ? [] : plan.objects.filter((o) => editor.selectedIds.includes(o.id));
  const single = picked.length === 1 ? picked[0] : undefined;

  for (const s of drawOrder(shapes)) drawShape(ctx, view, s, c, !outlineOnly && editor.selectedIds.includes(s.id), outlineOnly);

  for (const l of lines) {
    const selected = !outlineOnly && editor.selectedIds.includes(l.id);
    const a = sp(l.a);
    const b = sp(l.b);
    ctx.strokeStyle = selected ? c.selection : c.object;
    ctx.lineWidth = selected ? 3 : 2;
    ctx.setLineDash(l.dashed ? DASH : []);
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
    ctx.setLineDash([]);
    if (!outlineOnly) segmentLabel(ctx, a, b, formatLength(dist(l.a, l.b), unit), c, c.object);
  }

  for (const s of outlineOnly ? [] : closedShapes(lines)) {
    const pts = s.points.map(sp);
    const xs = pts.map((p) => p.x);
    const ys = pts.map((p) => p.y);
    const text = formatArea(s.area, unit);
    const room = Math.min(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
    if (room > ctx.measureText(text).width + 24) {
      const p = sp(s.centroid);
      label(ctx, text, p.x, p.y, c, c.selection);
    }
  }

  if (!outlineOnly) {
    // Topmost (and the selected) shape claims its label spot first; labels of shapes beneath step aside.
    const taken: Box[] = [];
    const order = drawOrder(shapes).reverse().sort((a, b) => +(b.id === single?.id) - +(a.id === single?.id));
    const named: ShapeObject[] = [];
    for (const s of order) {
      const text = shownLabel(s.label).trim().toLowerCase();
      // Overlapping shapes with the same name (e.g. duplicates) share a single label.
      const dup = text !== '' && s.id !== single?.id && named.some((o) => shownLabel(o.label).trim().toLowerCase() === text && boundsHit(o, s));
      if (dup) continue;
      named.push(s);
      shapeLabel(ctx, view, s, unit, c, s.id === single?.id, taken);
    }
  }

  for (const o of picked) {
    if (o.type === 'line' && picked.length === 1) {
      for (const p of [sp(o.a), sp(o.b)]) square(ctx, p, o.locked ? c.object : c.selection);
    }
    if (o.locked) {
      if (o.type === 'opening') continue;
      const [cx, cy] = o.type === 'line' ? mid(sp(o.a), sp(o.b)) : center(view, o);
      padlock(ctx, cx, cy + (o.type === 'line' ? 14 : -14), c.object);
    }
  }
  if (single?.type === 'shape' && !single.locked) {
    for (const h of HANDLES) square(ctx, sp(handlePos(single, h)), c.selection);
    const top = sp(handlePos(single, 'n'));
    const knob = sp(rotateHandlePos(single, ROTATE_GAP_PX / view.zoom));
    ctx.strokeStyle = c.selection;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(top.x, top.y);
    ctx.lineTo(knob.x, knob.y);
    ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(knob.x, knob.y, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  for (const v of plan.viewpoints ?? []) {
    const p = sp(v);
    ctx.fillStyle = '#fff';
    ctx.strokeStyle = c.selection;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = c.selection;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 3.5, 0, Math.PI * 2);
    ctx.fill();
    if (!outlineOnly) label(ctx, v.name, p.x, p.y - 20, c, c.selection);
  }

  if (editor.marquee) {
    const a = sp(editor.marquee.a);
    const b = sp(editor.marquee.b);
    ctx.fillStyle = c.selection + '1a';
    ctx.strokeStyle = c.selection;
    ctx.lineWidth = 1;
    ctx.fillRect(a.x, a.y, b.x - a.x, b.y - a.y);
    ctx.strokeRect(a.x + 0.5, a.y + 0.5, b.x - a.x, b.y - a.y);
  }

  for (const o of plan.objects) {
    if (o.type === 'opening') drawOpening(ctx, view, o, plan.objects, c, editor.selectedIds.includes(o.id));
  }

  if (editor.tool === 'place' && editor.hover) {
    const kind = OPENINGS.find((o) => o.id === editor.placing);
    const at = kind && nearestHost(editor.hover, plan.objects, 24 / view.zoom);
    if (kind && at) {
      const ghost: OpeningObject = { id: '', type: 'opening', locked: false, kind: kind.id, ...at, w: kind.w, height: kind.height, sill: kind.sill, swing: 'in', hinge: 'left' };
      ctx.globalAlpha = 0.6;
      drawOpening(ctx, view, ghost, plan.objects, c, true);
      ctx.globalAlpha = 1;
    }
    const preset = PRESETS.find((p) => p.id === editor.placing);
    if (preset) {
      const step = gridLevel(gridMeters(plan.settings), view.zoom).step;
      ctx.globalAlpha = 0.5;
      drawShape(ctx, view, placeShape(preset, editor.hover, step, ''), c, true);
      ctx.globalAlpha = 1;
    }
  }

  if ((editor.tool === 'calibrate' || editor.tool === 'measure') && editor.calibration.length) {
    const pts = [...editor.calibration, ...(editor.calibration.length === 1 && editor.hover ? [editor.hover] : [])].map(sp);
    ctx.strokeStyle = c.selection;
    ctx.lineWidth = 2;
    ctx.setLineDash(DASH);
    ctx.beginPath();
    pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = c.selection;
    for (const p of pts) {
      ctx.beginPath();
      ctx.arc(p.x, p.y, 4, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  if (editor.tool === 'line' && editor.hover) {
    const h = sp(editor.hover);
    if (editor.draft) {
      const from = sp(editor.draft.last);
      ctx.strokeStyle = c.selection;
      ctx.lineWidth = 2;
      ctx.setLineDash(DASH);
      ctx.beginPath();
      ctx.moveTo(from.x, from.y);
      ctx.lineTo(h.x, h.y);
      ctx.stroke();
      ctx.setLineDash([]);
      segmentLabel(ctx, from, h, formatLength(dist(editor.draft.last, editor.hover), unit), c, c.selection);
    }
    ctx.fillStyle = c.selection;
    ctx.beginPath();
    ctx.arc(h.x, h.y, 4, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawShape(ctx: CanvasRenderingContext2D, view: View, s: ShapeObject, c: ObjectColors, selected: boolean, outlineOnly = false) {
  const p = worldToScreen(view, s.x, s.y);
  const w = s.w * view.zoom;
  const h = s.h * view.zoom;
  ctx.beginPath();
  if (s.rot) {
    const m = ctx.getTransform();
    ctx.translate(p.x + w / 2, p.y + h / 2);
    ctx.rotate((s.rot * Math.PI) / 180);
    ctx.translate(-w / 2, -h / 2);
    if (s.kind === 'rect') ctx.rect(0, 0, w, h);
    else ctx.ellipse(w / 2, h / 2, w / 2, h / 2, 0, 0, Math.PI * 2);
    ctx.setTransform(m);
  } else if (s.kind === 'rect') ctx.rect(p.x, p.y, w, h);
  else ctx.ellipse(p.x + w / 2, p.y + h / 2, w / 2, h / 2, 0, 0, Math.PI * 2);
  if (!outlineOnly) {
    const alpha = ctx.globalAlpha;
    ctx.globalAlpha = alpha * 0.5;
    ctx.fillStyle = c.surfaces[surfaceOf(s)];
    ctx.fill();
    ctx.globalAlpha = alpha;
  }
  ctx.strokeStyle = selected ? c.selection : c.shapeStroke;
  ctx.lineWidth = selected ? 2.5 : 1.5;
  ctx.stroke();
}

const boundsHit = (a: ShapeObject, b: ShapeObject) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
type Box = { x0: number; y0: number; x1: number; y1: number };
const hits = (a: Box, b: Box) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;

function shapeLabel(ctx: CanvasRenderingContext2D, view: View, s: ShapeObject, unit: Plan['settings']['unit'], c: ObjectColors, showSize: boolean, taken: Box[]) {
  if (isGround(s)) return;
  const [cx, cy] = center(view, s);
  const room = Math.min(s.w, s.h) * view.zoom;
  const maxW = s.w * view.zoom - 12;
  const parts: { text: string; dy: number; font: string; color: string }[] = [];
  ctx.font = `600 13px ${c.font}`;
  if (s.label && room > 22) parts.push({ text: fit(ctx, shownLabel(s.label), maxW), dy: 0, font: ctx.font, color: c.object });
  if (showSize) {
    ctx.font = `500 12px ${c.font}`;
    const text = `${formatLength(s.w, unit).replace(` ${unit}`, '')} × ${formatLength(s.h, unit)}`;
    if (room > 44 && ctx.measureText(text).width < maxW) parts.push({ text, dy: 16, font: ctx.font, color: c.selection });
  }
  const box = (dy: number): Box[] =>
    parts.map((t) => {
      ctx.font = t.font;
      const half = ctx.measureText(t.text).width / 2 + 3;
      return { x0: cx - half, x1: cx + half, y0: cy + dy + t.dy - 9, y1: cy + dy + t.dy + 9 };
    });
  // Try the natural spot, then alternate below and above in label-sized steps.
  let dy = 0;
  for (let i = 0; i < 9 && parts.length; i++) {
    const cand = i === 0 ? 0 : (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 18 * (parts.length > 1 ? 2 : 1);
    if (!box(cand).some((b) => taken.some((t) => hits(b, t)))) {
      dy = cand;
      break;
    }
  }
  taken.push(...box(dy));
  for (const t of parts) {
    ctx.font = t.font;
    label(ctx, t.text, cx, cy + dy + t.dy, c, t.color);
  }
  ctx.font = `500 12px ${c.font}`;
}

function fit(ctx: CanvasRenderingContext2D, text: string, max: number): string {
  if (ctx.measureText(text).width <= max) return text;
  let t = text;
  while (t.length > 1 && ctx.measureText(`${t}…`).width > max) t = t.slice(0, -1);
  return `${t}…`;
}

const center = (view: View, s: ShapeObject): [number, number] => {
  const p = worldToScreen(view, s.x + s.w / 2, s.y + s.h / 2);
  return [p.x, p.y];
};
const mid = (a: Pt, b: Pt): [number, number] => [(a.x + b.x) / 2, (a.y + b.y) / 2];

function square(ctx: CanvasRenderingContext2D, p: Pt, stroke: string) {
  ctx.fillStyle = '#fff';
  ctx.strokeStyle = stroke;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.rect(p.x - 4, p.y - 4, 8, 8);
  ctx.fill();
  ctx.stroke();
}

function label(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, c: ObjectColors, color: string) {
  ctx.lineWidth = 4;
  ctx.strokeStyle = c.halo;
  ctx.strokeText(text, x, y);
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
}

/** Length label beside the segment midpoint; skipped when the segment is too short on screen. */
function segmentLabel(ctx: CanvasRenderingContext2D, a: Pt, b: Pt, text: string, c: ObjectColors, color: string) {
  const len = Math.hypot(b.x - a.x, b.y - a.y);
  if (len < ctx.measureText(text).width + 16) return;
  let nx = -(b.y - a.y) / len;
  let ny = (b.x - a.x) / len;
  if (ny > 0) {
    nx = -nx;
    ny = -ny;
  }
  label(ctx, text, (a.x + b.x) / 2 + nx * 12, (a.y + b.y) / 2 + ny * 12, c, color);
}

function padlock(ctx: CanvasRenderingContext2D, x: number, y: number, color: string) {
  ctx.fillStyle = color;
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.5;
  ctx.fillRect(x - 5, y - 2, 10, 8);
  ctx.beginPath();
  ctx.arc(x, y - 2, 3.5, Math.PI, 0);
  ctx.stroke();
}

/** A gap in the host wall, with a thin line for windows or a leaf and swing arc for doors and gates. */
function drawOpening(
  ctx: CanvasRenderingContext2D,
  view: View,
  o: OpeningObject,
  objects: Plan['objects'],
  c: ObjectColors,
  selected: boolean,
): void {
  const f = openingFrame(o, objects);
  if (!f) return;
  const sp = (p: Pt) => worldToScreen(view, p.x, p.y);
  const p0 = sp(f.p0);
  const p1 = sp(f.p1);
  ctx.setLineDash([]);
  ctx.lineWidth = 6;
  ctx.strokeStyle = c.halo;
  ctx.lineCap = 'butt';
  ctx.beginPath();
  ctx.moveTo(p0.x, p0.y);
  ctx.lineTo(p1.x, p1.y);
  ctx.stroke();
  ctx.lineCap = 'round';
  ctx.strokeStyle = selected ? c.selection : c.object;
  ctx.lineWidth = o.kind === 'window' ? 1.5 : 2;
  ctx.beginPath();
  if (o.kind === 'window') {
    ctx.moveTo(p0.x, p0.y);
    ctx.lineTo(p1.x, p1.y);
    ctx.stroke();
    return;
  }
  ctx.moveTo(p0.x, p0.y);
  ctx.lineTo(p1.x, p1.y);
  ctx.stroke();
}
