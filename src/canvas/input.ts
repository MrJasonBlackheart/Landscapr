import type { Store } from '../store/store';
import { panBy, zoomAt } from './viewport';

const isTyping = (t: EventTarget | null) =>
  t instanceof HTMLElement && (t.matches('textarea, select, input:not([type=range])') || t.isContentEditable);

/** Wires pan (Space+drag), pinch zoom (ctrl+wheel / Safari gestures) and scroll-to-pan. */
export function attachInput(el: HTMLElement, store: Store): { isPanning: () => boolean } {
  let space = false;
  let dragging = false;
  let last = { x: 0, y: 0 };

  const cursor = () => {
    el.style.cursor = dragging ? 'grabbing' : space ? 'grab' : '';
  };
  const local = (e: { clientX: number; clientY: number }) => {
    const r = el.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };

  addEventListener('keydown', (e) => {
    if (e.code !== 'Space' || isTyping(e.target)) return;
    e.preventDefault();
    // Drop focus from buttons/sliders so releasing Space can't click them.
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    space = true;
    cursor();
  });
  addEventListener('keyup', (e) => {
    if (e.code !== 'Space') return;
    e.preventDefault();
    space = false;
    cursor();
  });
  addEventListener('blur', () => {
    space = false;
    dragging = false;
    cursor();
  });

  el.addEventListener('pointerdown', (e) => {
    if (!space) return;
    e.preventDefault();
    dragging = true;
    last = { x: e.clientX, y: e.clientY };
    el.setPointerCapture(e.pointerId);
    cursor();
  });
  el.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    store.setView(panBy(store.view, e.clientX - last.x, e.clientY - last.y));
    last = { x: e.clientX, y: e.clientY };
  });
  const end = () => {
    dragging = false;
    cursor();
  };
  el.addEventListener('pointerup', end);
  el.addEventListener('pointercancel', end);

  // Chrome/Firefox report trackpad pinch as ctrl+wheel; plain wheel is two-finger scroll.
  el.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      const unit = e.deltaMode === 1 ? 16 : 1;
      if (e.ctrlKey) {
        const p = local(e);
        store.setView(zoomAt(store.view, p.x, p.y, store.view.zoom * Math.exp((-e.deltaY * unit) / 100)));
      } else {
        store.setView(panBy(store.view, -e.deltaX * unit, -e.deltaY * unit));
      }
    },
    { passive: false },
  );

  // Safari pinch uses non-standard gesture events.
  let startZoom = 1;
  const g = (name: string, fn: (e: Event & { scale: number; clientX: number; clientY: number }) => void) =>
    el.addEventListener(name, (e) => {
      e.preventDefault();
      fn(e as never);
    });
  g('gesturestart', () => {
    startZoom = store.view.zoom;
  });
  g('gesturechange', (e) => {
    const p = local(e);
    store.setView(zoomAt(store.view, p.x, p.y, startZoom * e.scale));
  });
  g('gestureend', () => {});
  return { isPanning: () => space || dragging };
}
