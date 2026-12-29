import './styles/tokens.css';
import './styles/app.css';
import { UNITS, gridMeters, type Unit } from './model/plan';
import { Store } from './store/store';
import { drawGrid, type GridColors } from './canvas/grid';
import { attachInput } from './canvas/input';
import { Field, NumberInput, Panel, Segmented } from './ui/components';

const store = new Store();
const canvas = document.getElementById('canvas') as HTMLCanvasElement;
const ui = document.getElementById('ui') as HTMLElement;
const ctx = canvas.getContext('2d', { alpha: false })!;

const css = getComputedStyle(document.documentElement);
const token = (n: string) => css.getPropertyValue(n).trim();
const colors: GridColors = {
  bg: token('--color-bg'),
  minor: token('--color-grid-minor'),
  major: token('--color-grid-major'),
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
  });
}
store.subscribe(schedule);
new ResizeObserver(resize).observe(canvas);
attachInput(canvas, store);

const s = store.plan.settings;
const update = (patch: Partial<typeof s>) =>
  store.setPlan({ ...store.plan, settings: { ...store.plan.settings, ...patch } });

const size = NumberInput(s.gridSize, (v) => update({ gridSize: v }), { min: 0 });
const unit = Segmented(
  (Object.keys(UNITS) as Unit[]).map((u) => ({ value: u, label: u })),
  s.unit,
  (u) => update({ unit: u }),
);
ui.append(Panel('Grid', Field('Unit', unit.el), Field(`Size of one square`, size.el)));
resize();
