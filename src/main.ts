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
import type { LineObject } from './model/plan';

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
  select: 'Click a line or drag a box to select. Shift adds to the selection. Drag the ends of a single line to reshape.',
  line: 'Click to place points. Click the last point or press Esc to finish. Click the first point to close a shape.',
};

const style = Segmented(
  [
    { value: 'solid', label: 'Solid' },
    { value: 'dashed', label: 'Dashed' },
  ],
  'solid',
  (v) => updateSelected((o) => (o.locked ? o : { ...o, dashed: v === 'dashed' })),
);
const styleField = Field('Style', style.el);
const lock = Toggle('Locked', false, (v) => updateSelected((o) => ({ ...o, locked: v })));
const del = Button('Delete', () => tools.deleteSelected(), { variant: 'danger' });
const linePanel = Panel('Line', styleField, lock.el, del);
const panelTitle = linePanel.querySelector('.ui-panel__title')!;

function updateSelected(fn: (o: LineObject) => LineObject) {
  const ids = store.editor.selectedIds;
  store.setPlan({ ...store.plan, objects: store.plan.objects.map((o) => (ids.includes(o.id) ? fn(o) : o)) });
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
  const picked = plan.objects.filter((o) => editor.selectedIds.includes(o.id));
  linePanel.hidden = !picked.length;
  if (picked.length) {
    const editable = picked.filter((o) => !o.locked);
    const allLocked = !editable.length;
    panelTitle.textContent = picked.length === 1 ? 'Line' : `${picked.length} lines`;
    const dashed = new Set(editable.map((o) => o.dashed));
    style.set(dashed.size === 1 ? (dashed.has(true) ? 'dashed' : 'solid') : 'mixed');
    lock.set(allLocked);
    styleField.inert = allLocked;
    del.disabled = allLocked;
    del.textContent = editable.length > 1 ? `Delete ${editable.length} lines` : 'Delete';
  }
}
store.subscribe(syncUi);
syncUi();
resize();
