import { describe, expect, it, vi } from 'vitest';
import { defaultPlan, defaultView, type PlanObject } from '../model/plan';
import { attachTools } from './tools';

describe('select tool', () => {
  let frozen = false;
  it('does not duplicate an object on Cmd+click', () => {
    vi.stubGlobal('addEventListener', () => undefined);
    const handlers: Record<string, (e: unknown) => void> = {};
    const el = {
      hidden: false,
      dataset: {},
      addEventListener: (t: string, h: (e: unknown) => void) => (handlers[t] = h),
      getBoundingClientRect: () => ({ left: 0, top: 0 }),
      setPointerCapture: () => undefined,
    } as unknown as HTMLElement;
    const view = { ...defaultView(), x: 0, y: 0, zoom: 100 };
    const box: PlanObject = { id: 'a', type: 'shape', kind: 'rect', x: 0, y: 0, w: 5, h: 5, label: 'Box', surface: 'plain', locked: false };
    const store = {
      plan: { ...defaultPlan(), objects: [box] },
      view,
      editor: { tool: 'select', placing: null, calibration: [], selectedIds: [] as string[], marquee: null, draft: null, hover: null },
      setPlan(p: typeof this.plan) {
        this.plan = p;
      },
      setEditor(p: object) {
        Object.assign(this.editor, p);
      },
    };
    attachTools(el, store as never, () => false, () => frozen);
    const sx = (2.5 - view.x) * view.zoom;
    handlers.pointerdown({ button: 0, metaKey: true, clientX: sx, clientY: sx, pointerId: 1, target: el });
    expect(store.plan.objects).toHaveLength(1);
    expect(store.editor.selectedIds).toEqual(['a']);
  });

  it('ignores clicks while frozen (map overlay)', () => {
    frozen = true;
    const handlers: Record<string, (e: unknown) => void> = {};
    const el = {
      hidden: false,
      dataset: {},
      addEventListener: (t: string, h: (e: unknown) => void) => (handlers[t] = h),
      getBoundingClientRect: () => ({ left: 0, top: 0 }),
      setPointerCapture: () => undefined,
    } as unknown as HTMLElement;
    const box: PlanObject = { id: 'a', type: 'shape', kind: 'rect', x: 0, y: 0, w: 5, h: 5, label: 'Box', surface: 'plain', locked: false };
    const store = {
      plan: { ...defaultPlan(), objects: [box] },
      view: { ...defaultView(), x: 0, y: 0, zoom: 100 },
      editor: { tool: 'select', placing: null, calibration: [], selectedIds: [] as string[], marquee: null, draft: null, hover: null },
      setPlan() {},
      setEditor(p: object) {
        Object.assign(this.editor, p);
      },
    };
    attachTools(el, store as never, () => false, () => frozen);
    handlers.pointerdown({ button: 0, clientX: 250, clientY: 250, pointerId: 1, target: el });
    expect(store.editor.selectedIds).toEqual([]);
    expect(store.editor.marquee).toBeNull();
    frozen = false;
  });
});
