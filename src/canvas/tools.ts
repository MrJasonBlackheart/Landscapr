import {
  HANDLES,
  ROTATE_GAP_PX,
  angleToward,
  rotateHandlePos,
  distToSegment,
  handlePos,
  moveVertex,
  nearestHost,
  openingFrame,
  slideT,
  placeShape,
  pointInShape,
  resizeShape,
  samePt,
  segmentTouchesRect,
  shapeTouchesRect,
  snapPt,
  translate,
  type Handle,
} from '../model/geometry';
import { EYE_HEIGHT, OPENINGS, PRESETS, VIEWPOINT, drawOrder, gridMeters, nextViewpointName, type Viewpoint, type LineObject, type OpeningObject, type PlanObject, type Pt, type ShapeObject } from '../model/plan';
import type { Store, Tool } from '../store/store';
import { gridLevel, screenToWorld } from './viewport';

const HIT_PX = 7;
let counter = 0;
const newId = () => `${Date.now().toString(36)}${(counter++).toString(36)}`;

const isTyping = (t: EventTarget | null) =>
  t instanceof HTMLElement && (t.matches('textarea, select, input:not([type=range])') || t.isContentEditable);

type Drag =
  | { kind: 'vertex'; at: Pt }
  | { kind: 'viewpoint'; id: string }
  | { kind: 'rotate'; id: string }
  | { kind: 'slide'; id: string }
  | { kind: 'resize'; id: string; handle: Handle }
  | { kind: 'move'; start: Pt; origin: PlanObject[]; ids: string[] }
  | { kind: 'background'; start: Pt; x: number; y: number }
  | { kind: 'marquee'; base: string[] };

/** Select / line / place / calibrate tools, all locked to the visible grid. */
export function attachTools(el: HTMLElement, store: Store, isPanning: () => boolean, frozen: () => boolean = () => false) {
  let drag: Drag | null = null;

  const objects = () => store.plan.objects;
  const setObjects = (o: PlanObject[]) => store.setPlan({ ...store.plan, objects: o });
  const worldAt = (e: { clientX: number; clientY: number }): Pt => {
    const r = el.getBoundingClientRect();
    return screenToWorld(store.view, e.clientX - r.left, e.clientY - r.top);
  };
  const snapOn = () => store.plan.settings.snap !== false;
  // Free-form still rounds to 1 mm so values stay tidy.
  const step = () => (snapOn() ? gridLevel(gridMeters(store.plan.settings), store.view.zoom).step : 0.001);
  const snapAt = (e: { clientX: number; clientY: number }): Pt => {
    const w = worldAt(e);
    if (!snapOn()) {
      // Free-form still joins existing line ends so shapes can close.
      const tol = HIT_PX / store.view.zoom;
      for (const o of objects()) {
        if (o.type !== 'line') continue;
        for (const v of [o.a, o.b]) if (Math.hypot(v.x - w.x, v.y - w.y) <= tol) return v;
      }
    }
    return snapPt(w, step());
  };

  function setTool(tool: Tool, placing: string | null = null) {
    el.dataset.tool = tool;
    drag = null;
    store.setEditor({
      tool,
      placing,
      calibration: [],
      draft: null,
      hover: null,
      marquee: null,
      selectedIds: tool === 'select' ? store.editor.selectedIds : [],
    });
  }

  function hitObject(p: Pt): PlanObject | undefined {
    const tol = HIT_PX / store.view.zoom;
    for (const o of objects()) {
      if (o.type !== 'opening') continue;
      const f = openingFrame(o, objects());
      if (f && distToSegment(p, f.p0, f.p1) <= tol) return o;
    }
    let best: PlanObject | undefined;
    let bestD = tol;
    for (const o of objects()) {
      if (o.type !== 'line') continue;
      const d = distToSegment(p, o.a, o.b);
      if (d <= bestD) {
        best = o;
        bestD = d;
      }
    }
    if (best) return best;
    const shapesAt = drawOrder(objects().filter((o): o is ShapeObject => o.type === 'shape' && pointInShape(p, o)));
    return shapesAt[shapesAt.length - 1];
  }

  /** Everything under p, topmost first: lines, then shapes in reverse paint order. */
  function stackAt(p: Pt): PlanObject[] {
    const tol = HIT_PX / store.view.zoom;
    const lines = objects()
      .filter((o): o is LineObject => o.type === 'line' && distToSegment(p, o.a, o.b) <= tol)
      .sort((a, b) => distToSegment(p, a.a, a.b) - distToSegment(p, b.a, b.b));
    const shapes = drawOrder(objects().filter((o): o is ShapeObject => o.type === 'shape' && pointInShape(p, o))).reverse();
    return [...lines, ...shapes];
  }

  function startMove(e: PointerEvent) {
    const ids = store.editor.selectedIds;
    if (!objects().some((o) => ids.includes(o.id) && !o.locked)) return;
    drag = { kind: 'move', start: snapAt(e), origin: objects(), ids };
    el.setPointerCapture(e.pointerId);
  }

  /** The objects plus the doors, windows and gates sitting in any of them. */
  const withOpenings = (src: PlanObject[]): PlanObject[] => {
    const ids = new Set(src.map((o) => o.id));
    return [...src, ...objects().filter((o) => o.type === 'opening' && ids.has(o.host) && !ids.has(o.id))];
  };

  function cloneObjects(src: PlanObject[], dx = 0, dy = 0): PlanObject[] {
    const chains = new Map<string, string>();
    const ids = new Map(src.map((o) => [o.id, newId()]));
    return withOpenings(src).flatMap<PlanObject>((o) => {
      if (o.type === 'opening') return ids.has(o.host) ? [{ ...o, id: newId(), host: ids.get(o.host)!, locked: false }] : [];
      const moved = dx || dy ? translate(o, dx, dy) : o;
      if (moved.type === 'opening') return [];
      if (moved.type === 'shape') return [{ ...moved, id: ids.get(o.id)!, locked: false }];
      if (!chains.has(moved.chain)) chains.set(moved.chain, newId());
      return [{ ...moved, id: ids.get(o.id)!, chain: chains.get(moved.chain)!, locked: false }];
    });
  }

  let clipboard: PlanObject[] = [];
  let pasteCount = 0;
  addEventListener('keydown', (e) => {
    if (el.hidden || frozen() || isTyping(e.target)) return;
    if ((e.metaKey || e.ctrlKey) && !e.altKey && e.key.toLowerCase() === 'x') {
      if (!store.editor.selectedIds.length) return;
      e.preventDefault();
      deleteSelected();
      return;
    }
    if (!e.metaKey) return;
    if (e.key.toLowerCase() === 'z') {
      e.preventDefault();
      if (e.shiftKey) store.redo();
      else store.undo();
    } else if (e.key === 'c') {
      const picked = objects().filter((o) => store.editor.selectedIds.includes(o.id));
      if (!picked.length) return;
      e.preventDefault();
      clipboard = picked;
      pasteCount = 0;
    } else if (e.key === 'v' && clipboard.length) {
      e.preventDefault();
      pasteCount++;
      const off = 2 * pasteCount * gridMeters(store.plan.settings);
      const copies = cloneObjects(clipboard, off, off);
      setObjects([...objects(), ...copies]);
      store.setEditor({ tool: 'select', selectedIds: copies.map((o) => o.id) });
      el.dataset.tool = 'select';
    }
  });

  function pointerSelect(e: PointerEvent) {
    const { selectedIds } = store.editor;
    const w = worldAt(e);
    const tol = (HIT_PX * 1.5) / store.view.zoom;
    const grab = (store.plan.viewpoints ?? []).find((v) => Math.hypot(v.x - w.x, v.y - w.y) <= tol);
    if (grab) {
      store.setEditor({ selectedIds: [] });
      drag = { kind: 'viewpoint', id: grab.id };
      el.setPointerCapture(e.pointerId);
      return;
    }
    const only = selectedIds.length === 1 ? objects().find((o) => o.id === selectedIds[0]) : undefined;
    if (only && !only.locked) {
      if (only.type === 'line') {
        const end = [only.a, only.b].find((v) => Math.hypot(v.x - w.x, v.y - w.y) <= tol);
        if (end) {
          drag = { kind: 'vertex', at: end };
          el.setPointerCapture(e.pointerId);
          return;
        }
      } else if (only.type === 'shape') {
        const knob = rotateHandlePos(only, ROTATE_GAP_PX / store.view.zoom);
        if (Math.hypot(knob.x - w.x, knob.y - w.y) <= tol) {
          drag = { kind: 'rotate', id: only.id };
          el.setPointerCapture(e.pointerId);
          return;
        }
        const handle = HANDLES.find((h) => {
          const p = handlePos(only, h);
          return Math.hypot(p.x - w.x, p.y - w.y) <= tol;
        });
        if (handle) {
          drag = { kind: 'resize', id: only.id, handle };
          el.setPointerCapture(e.pointerId);
          return;
        }
      }
    }
    if (e.altKey) {
      // Option-click walks down the stack under the cursor, wrapping back to the top.
      const stack = stackAt(w);
      if (stack.length) {
        const at = Math.max(0, selectedIds.length === 1 ? stack.findIndex((o) => o.id === selectedIds[0]) : 0);
        store.setEditor({ selectedIds: [stack[(at + 1) % stack.length].id] });
        return;
      }
    }
    const hit = hitObject(w);
    if (hit?.type === 'opening') {
      store.setEditor({ selectedIds: [hit.id] });
      if (!hit.locked) {
        drag = { kind: 'slide', id: hit.id };
        el.setPointerCapture(e.pointerId);
      }
      return;
    }
    if (hit) {
      const has = selectedIds.includes(hit.id);
      const next = e.shiftKey
        ? has
          ? selectedIds.filter((id) => id !== hit.id)
          : [...selectedIds, hit.id]
        : has
          ? selectedIds
          : [hit.id];
      store.setEditor({ selectedIds: next });
      if (next.includes(hit.id)) startMove(e);
      return;
    }
    const base = e.shiftKey ? selectedIds : [];
    drag = { kind: 'marquee', base };
    store.setEditor({ selectedIds: base, marquee: { a: w, b: w } });
    el.setPointerCapture(e.pointerId);
  }

  el.addEventListener('pointerdown', (e) => {
    if (frozen() || isPanning() || e.button !== 0) return;
    const { tool, draft, placing, calibration } = store.editor;

    if (tool === 'line') {
      const p = snapAt(e);
      if (!draft) {
        store.setEditor({ draft: { chain: newId(), first: p, last: p, count: 0 } });
        return;
      }
      if (samePt(p, draft.last)) return store.setEditor({ draft: null });
      const line: LineObject = { id: newId(), type: 'line', a: draft.last, b: p, dashed: false, locked: false, chain: draft.chain };
      setObjects([...objects(), line]);
      const closes = draft.count >= 2 && samePt(p, draft.first);
      store.setEditor({ draft: closes ? null : { ...draft, last: p, count: draft.count + 1 } });
    } else if (tool === 'place') {
      if (placing === VIEWPOINT) {
        const vp: Viewpoint = { id: newId(), name: nextViewpointName(store.plan.viewpoints), ...snapAt(e), eye: EYE_HEIGHT };
        store.setPlan({ ...store.plan, viewpoints: [...(store.plan.viewpoints ?? []), vp] });
        setTool('select');
        return;
      }
      const kind = OPENINGS.find((o) => o.id === placing);
      if (kind) {
        const at = nearestHost(worldAt(e), objects(), (HIT_PX * 2) / store.view.zoom);
        if (!at) return;
        const opening: OpeningObject = { id: newId(), type: 'opening', locked: false, kind: kind.id, ...at, w: kind.w, height: kind.height, sill: kind.sill, swing: 'in', hinge: 'left' };
        setObjects([...objects(), opening]);
        setTool('select');
        store.setEditor({ selectedIds: [opening.id] });
        return;
      }
      const preset = PRESETS.find((p) => p.id === placing);
      if (!preset) return;
      const shape = placeShape(preset, worldAt(e), step(), newId());
      setObjects([...objects(), shape]);
      setTool('select');
      store.setEditor({ selectedIds: [shape.id] });
    } else if (tool === 'calibrate' || tool === 'measure') {
      if (calibration.length < 2) store.setEditor({ calibration: [...calibration, worldAt(e)] });
    } else if (tool === 'bgmove') {
      const bg = store.plan.background;
      if (!bg) return;
      drag = { kind: 'background', start: worldAt(e), x: bg.x, y: bg.y };
      el.setPointerCapture(e.pointerId);
    } else {
      pointerSelect(e);
    }
  });

  el.addEventListener('pointermove', (e) => {
    if (frozen() || isPanning()) return;
    const { tool } = store.editor;
    if (drag?.kind === 'viewpoint') {
      const to = snapAt(e);
      const id = drag.id;
      store.setPlan({ ...store.plan, viewpoints: store.plan.viewpoints?.map((v) => (v.id === id ? { ...v, x: to.x, y: to.y } : v)) });
    } else if (drag?.kind === 'vertex') {
      const to = snapAt(e);
      if (!samePt(to, drag.at)) {
        const moved = moveVertex(objects().filter((o): o is LineObject => o.type === 'line'), drag.at, to);
        if (moved) {
          setObjects([...objects().filter((o) => o.type !== 'line'), ...moved]);
          drag = { kind: 'vertex', at: to };
        }
      }
    } else if (drag?.kind === 'rotate') {
      const { id } = drag;
      const w = worldAt(e);
      setObjects(
        objects().map((o) => {
          if (o.id !== id || o.type !== 'shape') return o;
          let deg = angleToward(o, w);
          if (e.shiftKey) deg = Math.round(deg / 15) * 15;
          return { ...o, rot: Math.round(deg) % 360 };
        }),
      );
    } else if (drag?.kind === 'slide') {
      const { id } = drag;
      const w = worldAt(e);
      setObjects(
        objects().map((o) => {
          if (o.id !== id || o.type !== 'opening') return o;
          const t = slideT(o, objects(), w);
          if (t === null) return o;
          const g = step();
          return { ...o, t: Math.round(t / g) * g };
        }),
      );
    } else if (drag?.kind === 'resize') {
      const { id, handle } = drag;
      const to = snapAt(e);
      setObjects(objects().map((o) => (o.id === id && o.type === 'shape' ? resizeShape(o, handle, to, step()) : o)));
    } else if (drag?.kind === 'move') {
      const to = snapAt(e);
      const { start, origin, ids } = drag;
      const dx = to.x - start.x;
      const dy = to.y - start.y;
      setObjects(origin.map((o) => (ids.includes(o.id) && !o.locked ? translate(o, dx, dy) : o)));
    } else if (drag?.kind === 'background') {
      const bg = store.plan.background;
      const w = worldAt(e);
      if (bg) store.setPlan({ ...store.plan, background: { ...bg, x: drag.x + w.x - drag.start.x, y: drag.y + w.y - drag.start.y } });
    } else if (drag?.kind === 'marquee' && store.editor.marquee) {
      const a = store.editor.marquee.a;
      const b = worldAt(e);
      const inside = objects()
        .filter((o) => o.type !== 'opening')
        .filter((o) => (o.type === 'line' ? segmentTouchesRect(o.a, o.b, a, b) : shapeTouchesRect(o as ShapeObject, a, b)))
        .map((o) => o.id);
      store.setEditor({ marquee: { a, b }, selectedIds: [...new Set([...drag.base, ...inside])] });
    } else if (tool === 'line' || tool === 'place' || tool === 'calibrate' || tool === 'measure') {
      const p = tool === 'calibrate' || tool === 'measure' || OPENINGS.some((o) => o.id === store.editor.placing) ? worldAt(e) : snapAt(e);
      const h = store.editor.hover;
      if (!h || !samePt(h, p, 1e-12)) store.setEditor({ hover: p });
    }
  });

  const release = () => {
    if (drag?.kind === 'marquee') store.setEditor({ marquee: null });
    drag = null;
  };
  el.addEventListener('pointerup', release);
  el.addEventListener('pointercancel', release);
  el.addEventListener('pointerleave', () => {
    if (store.editor.hover) store.setEditor({ hover: null });
  });

  el.addEventListener('dblclick', (e) => {
    if (frozen() || store.editor.tool !== 'select' || isPanning()) return;
    const hit = hitObject(worldAt(e));
    if (hit?.type === 'shape') {
      store.setEditor({ selectedIds: [hit.id] });
      dispatchEvent(new Event('landscapr:edit-label'));
    }
  });

  function deleteSelected() {
    const ids = store.editor.selectedIds;
    const doomed = objects().filter((o) => ids.includes(o.id) && !o.locked);
    if (!doomed.length) return;
    const gone = new Set(doomed.map((o) => o.id));
    setObjects(objects().filter((o) => !gone.has(o.id) && !(o.type === 'opening' && gone.has(o.host))));
    store.setEditor({ selectedIds: ids.filter((id) => !doomed.some((o) => o.id === id)) });
  }

  addEventListener('keydown', (e) => {
    if (el.hidden || frozen() || isTyping(e.target) || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === 'v') setTool('select');
    else if (e.key === 'l') setTool('line');
    else if (e.key.startsWith('Arrow') && store.editor.selectedIds.length) {
      e.preventDefault();
      const d = (snapOn() ? step() : gridMeters(store.plan.settings) / 10) * (e.shiftKey ? 10 : 1);
      const dx = e.key === 'ArrowLeft' ? -d : e.key === 'ArrowRight' ? d : 0;
      const dy = e.key === 'ArrowUp' ? -d : e.key === 'ArrowDown' ? d : 0;
      const ids = store.editor.selectedIds;
      setObjects(objects().map((o) => (ids.includes(o.id) && !o.locked ? translate(o, dx, dy) : o)));
    } else if (e.key === 'Escape' || e.key === 'Enter') {
      if (store.editor.draft) store.setEditor({ draft: null });
      else if (store.editor.tool !== 'select') setTool('select');
      else store.setEditor({ selectedIds: [] });
    } else if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault();
      deleteSelected();
    }
  });

  setTool('select');
  return { setTool, deleteSelected };
}
