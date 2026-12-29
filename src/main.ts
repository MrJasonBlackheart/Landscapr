import './styles/tokens.css';
import './styles/app.css';
import { DEFAULT_ZOOM, UNITS, gridMeters, type Unit } from './model/plan';
import { Store } from './store/store';
import { drawGrid, type GridColors } from './canvas/grid';
import { attachInput } from './canvas/input';
import { attachTools } from './canvas/tools';
import { drawObjects } from './canvas/draw';
import { sliderToZoom, zoomAt, zoomToSlider } from './canvas/viewport';
import { Button, Field, NumberInput, Panel, Segmented, Slider, Toggle } from './ui/components';
import type { Tool } from './store/store';

const store = new Store();
const canvas = document.getElementById('canvas') as HTMLCanvasElement;
const ui = document.getElementById('ui') as HTMLElement;
const zoomUi = document.getElementById('zoom') as HTMLElement;
const ctx = canvas.getContext('2d', { alpha: false })!;

const css = getComputedStyle(document.documentElement);
const token = (n: string) => css.getPropertyValue(n).trim();
const colors: GridColors = {
  bg: token('--color-bg'),
  minor: token('--color-grid-minor'),
  major: token('--color-grid-major'),
};
const objectColors = {
  object: token('--color-object'),
  selection: token('--color-selection'),
  halo: token('--color-bg'),
  font: token('--font-sans'),
};

let dpr = 1;
let w = 0;
let h = 0;
function resize() {
  dpr = window.devicePixelRatio || 1;
  w = canvas.clientWidth;
  h = canvas.clientHeight;
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  if (store.freshView) {
    store.freshView = false;
    store.setView({ ...store.view, x: w / 2, y: h / 2 });
  }
  schedule();
}

let queued = false;
function schedule() {
  if (queued) return;
  queued = true;
  requestAnimationFrame(() => {
    queued = false;
    drawGrid(ctx, w, h, dpr, store.view, gridMeters(store.plan.settings), colors);
    drawObjects(ctx, dpr, store.view, store.plan.objects, store.plan.settings.unit, store.editor, objectColors);
  });
}
store.subscribe(schedule);
new ResizeObserver(resize).observe(canvas);
const { isPanning } = attachInput(canvas, store);
const tools = attachTools(canvas, store, isPanning);

const s = store.plan.settings;
const update = (patch: Partial<typeof s>) =>
  store.setPlan({ ...store.plan, settings: { ...store.plan.settings, ...patch } });

const size = NumberInput(s.gridSize, (v) => update({ gridSize: v }), { min: 0 });
const unit = Segmented(
  (Object.keys(UNITS) as Unit[]).map((u) => ({ value: u, label: u })),
  s.unit,
  (u) => update({ unit: u }),
);
const tool = Segmented<Tool>(
  [
    { value: 'select', label: 'Select' },
    { value: 'line', label: 'Line' },
  ],
  store.editor.tool,
  (t) => tools.setTool(t),
);
const hint = document.createElement('p');
hint.className = 'ui-hint';
const hints: Record<Tool, string> = {
  select: 'Click a line to edit it. Drag its ends to reshape.',
  line: 'Click to place points. Click the last point or press Esc to finish. Click the first point to close a shape.',
};

const style = Segmented(
  [
    { value: 'solid', label: 'Solid' },
    { value: 'dashed', label: 'Dashed' },
  ],
  'solid',
  (v) => updateSelected({ dashed: v === 'dashed' }),
);
const styleField = Field('Style', style.el);
const lock = Toggle('Locked', false, (v) => updateSelected({ locked: v }, true));
const del = Button('Delete line', () => tools.deleteSelected(), { variant: 'danger' });
const linePanel = Panel('Line', styleField, lock.el, del);

function updateSelected(patch: { dashed?: boolean; locked?: boolean }, allowLocked = false) {
  const id = store.editor.selectedId;
  store.setPlan({
    ...store.plan,
    objects: store.plan.objects.map((o) =>
      o.id === id && (allowLocked || !o.locked) ? { ...o, ...patch } : o,
    ),
  });
}

ui.append(Panel('Grid', Field('Unit', unit.el), Field('Size of one square', size.el)), Panel('Tool', tool.el, hint), linePanel);

const slider = Slider((t) => {
  const { view } = store;
  store.setView(zoomAt(view, w / 2, h / 2, sliderToZoom(t, DEFAULT_ZOOM)));
}, 'Zoom');
zoomUi.append(slider.el);

function syncUi() {
  const { view, editor, plan } = store;
  const pct = (view.zoom / DEFAULT_ZOOM) * 100;
  slider.set(zoomToSlider(view.zoom, DEFAULT_ZOOM), `${pct < 10 ? pct.toFixed(1) : Math.round(pct)}%`);
  tool.set(editor.tool);
  hint.textContent = hints[editor.tool];
  const sel = plan.objects.find((o) => o.id === editor.selectedId);
  linePanel.hidden = !sel;
  if (sel) {
    style.set(sel.dashed ? 'dashed' : 'solid');
    lock.set(sel.locked);
    styleField.inert = sel.locked;
    del.disabled = sel.locked;
  }
}
store.subscribe(syncUi);
syncUi();
resize();
