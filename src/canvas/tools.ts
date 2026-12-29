import { distToSegment, moveVertex, samePt, segmentTouchesRect, snapPt } from '../model/geometry';
import { gridMeters, type LineObject, type Pt } from '../model/plan';
import type { Store, Tool } from '../store/store';
import { gridLevel, screenToWorld } from './viewport';

const HIT_PX = 7;
let counter = 0;
const newId = () => `${Date.now().toString(36)}${(counter++).toString(36)}`;

const isTyping = (t: EventTarget | null) =>
  t instanceof HTMLElement && (t.matches('textarea, select, input:not([type=range])') || t.isContentEditable);

/** Line + select tools, all locked to the visible grid. */
export function attachTools(el: HTMLElement, store: Store, isPanning: () => boolean) {
  let dragFrom: Pt | null = null;
  let marqueeBase: string[] | null = null;

  const lines = () => store.plan.objects;
  const setLines = (objects: LineObject[]) => store.setPlan({ ...store.plan, objects });
  const worldAt = (e: { clientX: number; clientY: number }): Pt => {
    const r = el.getBoundingClientRect();
    return screenToWorld(store.view, e.clientX - r.left, e.clientY - r.top);
  };
  const snapAt = (e: { clientX: number; clientY: number }): Pt => {
    const step = gridLevel(gridMeters(store.plan.settings), store.view.zoom).step;
    return snapPt(worldAt(e), step);
  };

  function setTool(tool: Tool) {
    el.dataset.tool = tool;
    store.setEditor({ tool, draft: null, hover: null, selectedIds: tool === 'line' ? [] : store.editor.selectedIds, marquee: null });
  }
  const finishDraft = () => store.setEditor({ draft: null });

  function hitLine(p: Pt): LineObject | undefined {
    const tol = HIT_PX / store.view.zoom;
    let best: LineObject | undefined;
    let bestD = tol;
    for (const l of lines()) {
      const d = distToSegment(p, l.a, l.b);
      if (d <= bestD) {
        best = l;
        bestD = d;
      }
    }
    return best;
  }

  el.addEventListener('pointerdown', (e) => {
    if (isPanning() || e.button !== 0) return;
    const { tool, draft, selectedIds } = store.editor;

    if (tool === 'line') {
      const p = snapAt(e);
      if (!draft) {
        store.setEditor({ draft: { chain: newId(), first: p, last: p, count: 0 } });
        return;
      }
      if (samePt(p, draft.last)) return finishDraft();
      const line: LineObject = { id: newId(), type: 'line', a: draft.last, b: p, dashed: false, locked: false, chain: draft.chain };
      setLines([...lines(), line]);
      const closes = draft.count >= 2 && samePt(p, draft.first);
      store.setEditor({ draft: closes ? null : { ...draft, last: p, count: draft.count + 1 } });
      return;
    }

    const w = worldAt(e);
    const tol = HIT_PX / store.view.zoom;
    const sel = selectedIds.length === 1 ? lines().find((l) => l.id === selectedIds[0]) : undefined;
    if (sel && !sel.locked) {
      const end = [sel.a, sel.b].find((v) => Math.hypot(v.x - w.x, v.y - w.y) <= tol * 1.5);
      if (end) {
        dragFrom = end;
        el.setPointerCapture(e.pointerId);
        return;
      }
    }
    const hit = hitLine(w);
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
      return;
    }
    marqueeBase = e.shiftKey ? selectedIds : [];
    store.setEditor({ selectedIds: marqueeBase, marquee: { a: w, b: w } });
    el.setPointerCapture(e.pointerId);
  });

  el.addEventListener('pointermove', (e) => {
    if (isPanning()) return;
    if (dragFrom) {
      const to = snapAt(e);
      if (!samePt(to, dragFrom)) {
        const moved = moveVertex(lines(), dragFrom, to);
        if (moved) {
          setLines(moved);
          dragFrom = to;
        }
      }
    } else if (marqueeBase && store.editor.marquee) {
      const base = marqueeBase;
      const a = store.editor.marquee.a;
      const b = worldAt(e);
      const inside = lines().filter((l) => segmentTouchesRect(l.a, l.b, a, b)).map((l) => l.id);
      store.setEditor({ marquee: { a, b }, selectedIds: [...new Set([...base, ...inside])] });
    } else if (store.editor.tool === 'line') {
      const p = snapAt(e);
      const h = store.editor.hover;
      if (!h || !samePt(h, p)) store.setEditor({ hover: p });
    }
  });
  const release = () => {
    dragFrom = null;
    if (marqueeBase) {
      marqueeBase = null;
      store.setEditor({ marquee: null });
    }
  };
  el.addEventListener('pointerup', release);
  el.addEventListener('pointercancel', release);
  el.addEventListener('pointerleave', () => {
    if (store.editor.hover) store.setEditor({ hover: null });
  });

  function deleteSelected() {
    const ids = store.editor.selectedIds;
    const doomed = lines().filter((l) => ids.includes(l.id) && !l.locked);
    if (!doomed.length) return;
    setLines(lines().filter((l) => !doomed.includes(l)));
    store.setEditor({ selectedIds: ids.filter((id) => !doomed.some((l) => l.id === id)) });
  }

  addEventListener('keydown', (e) => {
    if (isTyping(e.target) || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === 'v') setTool('select');
    else if (e.key === 'l') setTool('line');
    else if (e.key === 'Escape' || e.key === 'Enter') {
      if (store.editor.draft) finishDraft();
      else store.setEditor({ selectedIds: [] });
    } else if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault();
      deleteSelected();
    }
  });

  setTool('select');
  return { setTool, deleteSelected };
}
