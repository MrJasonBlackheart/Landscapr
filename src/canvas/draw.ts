import { closedShapes, dist, formatArea, formatLength } from '../model/geometry';
import type { LineObject, Pt, Unit, View } from '../model/plan';
import type { EditorState } from '../store/store';
import { worldToScreen } from './viewport';

export interface ObjectColors {
  object: string;
  selection: string;
  halo: string;
  font: string;
}

const DASH = [8, 6];

/** Draws plan objects and editor overlays in CSS pixels. */
export function drawObjects(
  ctx: CanvasRenderingContext2D,
  dpr: number,
  view: View,
  lines: LineObject[],
  unit: Unit,
  editor: EditorState,
  c: ObjectColors,
): void {
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.font = `500 12px ${c.font}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const sp = (p: Pt) => worldToScreen(view, p.x, p.y);

  for (const l of lines) {
    const selected = editor.selectedIds.includes(l.id);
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
    segmentLabel(ctx, a, b, formatLength(dist(l.a, l.b), unit), c, c.object);
  }

  for (const s of closedShapes(lines)) {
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

  const picked = lines.filter((l) => editor.selectedIds.includes(l.id));
  for (const sel of picked) {
    if (picked.length === 1) {
      for (const p of [sp(sel.a), sp(sel.b)]) {
        ctx.fillStyle = '#fff';
        ctx.strokeStyle = sel.locked ? c.object : c.selection;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.rect(p.x - 4, p.y - 4, 8, 8);
        ctx.fill();
        ctx.stroke();
      }
    }
    if (sel.locked) {
      const a = sp(sel.a);
      const b = sp(sel.b);
      padlock(ctx, (a.x + b.x) / 2, (a.y + b.y) / 2 + 14, c.object);
    }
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
