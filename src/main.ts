import './styles/tokens.css';
import './styles/app.css';
import { DEFAULT_ZOOM, heightOf, PRESETS, SURFACES, UNITS, gridMeters, type PlanObject, type ShapeObject, type Surface, type Unit } from './model/plan';
import { calibrateBackground, dist } from './model/geometry';
import { Store, type Tool } from './store/store';
import { drawGrid, type GridColors } from './canvas/grid';
import { attachInput } from './canvas/input';
import { attachTools } from './canvas/tools';
import { drawBackground, drawObjects } from './canvas/draw';
import { screenToWorld, sliderToZoom, zoomAt, zoomToSlider } from './canvas/viewport';
import { clearImage, loadImage, saveImage } from './store/image';
import { clockLabel, defaultSun, sunAt } from './sun';
import { makeShareLink, readShareLink } from './store/share';
import { Button, Field, LockToggle, NumberInput, PaletteButton, Panel, Segmented, Select, Slider, TextInput } from './ui/components';

const store = new Store();
const canvas = document.getElementById('canvas') as HTMLCanvasElement;
const ui = document.getElementById('ui') as HTMLElement;
const canvas3d = document.getElementById('canvas3d') as HTMLCanvasElement;
const modeUi = document.getElementById('mode') as HTMLElement;
const zoomUi = document.getElementById('zoom') as HTMLElement;
const sunUi = document.getElementById('sun') as HTMLElement;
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
  shapeStroke: token('--color-shape-stroke'),
  surfaces: Object.fromEntries(SURFACES.map((s) => [s.value, token(`--surface-${s.value}`)])) as Record<Surface, string>,
};

let bgImage: ImageBitmap | null = null;
async function setBgImage(blob: Blob | undefined) {
  bgImage?.close();
  bgImage = blob ? await createImageBitmap(blob).catch(() => null) : null;
  schedule();
}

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
    const bg = SHOW_PHOTO_PANEL ? store.plan.background : null;
    const underlay = bg && bgImage ? () => drawBackground(ctx, dpr, store.view, bg, bgImage!) : undefined;
    drawGrid(ctx, w, h, dpr, store.view, gridMeters(store.plan.settings), colors, underlay);
    drawObjects(ctx, dpr, store.view, store.plan, store.editor, objectColors);
  });
}
store.subscribe(schedule);
new ResizeObserver(resize).observe(canvas);
const { isPanning } = attachInput(canvas, store);
const tools = attachTools(canvas, store, isPanning);

const s = store.plan.settings;
const update = (patch: Partial<typeof s>) =>
  store.setPlan({ ...store.plan, settings: { ...store.plan.settings, ...patch } });
const unitM = () => UNITS[store.plan.settings.unit].meters;

const size = NumberInput(s.gridSize, (v) => update({ gridSize: v }), { min: 0 });
const unit = Segmented(
  (Object.keys(UNITS) as Unit[]).map((u) => ({ value: u, label: u })),
  s.unit,
  (u) => update({ unit: u }),
);

const hint = document.createElement('p');
hint.className = 'ui-hint';
const hints: Record<Tool, string> = {
  select: '',
  line: 'Click to place points. Click the last point or press Esc to finish. Click the first point to close a shape.',
  place: 'Click the canvas to place the shape. Esc cancels.',
  calibrate: 'Click two points on the photo that are a known distance apart.',
  bgmove: 'Drag to move the photo.',
};

const toolSeg = Segmented<'select' | 'line'>(
  [
    { value: 'select', label: 'Select' },
    { value: 'line', label: 'Line' },
  ],
  'select',
  (t) => tools.setTool(t),
);

const snap = LockToggle('Lock to grid', store.plan.settings.snap !== false, (v) => update({ snap: v }));
const toolRow = document.createElement('div');
toolRow.className = 'ui-inline';
toolRow.append(toolSeg.el);

const gridPanel = Panel('Grid', Field('Unit', unit.el), Field('Size of one square', size.el));
snap.el.classList.add('ui-panel__corner');
gridPanel.append(snap.el);

// Projects
const nameInput = TextInput(store.name, (v) => store.rename(v.trim() || 'Untitled'), 'Project name');
const projectSelect = Select<string>([], '', (id) => switchTo(() => store.open(id)));
const newBtn = Button('New', () => switchTo(() => store.create(nextName())));
const shareBtn = Button('Copy share link', async () => {
  const link = await makeShareLink(store.name, store.plan);
  await navigator.clipboard.writeText(link).catch(() => prompt('Copy this link', link));
  shareBtn.textContent = 'Link copied';
  setTimeout(() => (shareBtn.textContent = 'Copy share link'), 1500);
});
const deleteBtn = Button(
  'Delete project',
  () => confirm(`Delete "${store.name}"? This can't be undone.`) && switchTo(() => store.remove()),
  { variant: 'danger' },
);
const projRow = document.createElement('div');
projRow.className = 'ui-inline';
projRow.append(projectSelect.el, newBtn);
const projPanel = Panel('Project', projRow, nameInput.el, shareBtn, deleteBtn);
function nextName() {
  let n = store.projects.length + 1;
  while (store.projects.some((p) => p.name === `Yard ${n}`)) n++;
  return `Yard ${n}`;
}
function switchTo(fn: () => void) {
  fn();
  tools.setTool('select');
  bgImage?.close();
  bgImage = null;
}

// Palette
const palette = document.createElement('div');
palette.className = 'ui-palette';
const tiles = PRESETS.map((p) => {
  const t = PaletteButton(p.label, objectColors.surfaces[p.surface], p.kind === 'ellipse', () => tools.setTool('place', p.id));
  palette.append(t.el);
  return { id: p.id, t };
});

// Selection panel
const edit = (fn: (o: PlanObject) => PlanObject) => {
  const ids = store.editor.selectedIds;
  store.setPlan({ ...store.plan, objects: store.plan.objects.map((o) => (ids.includes(o.id) && !o.locked ? fn(o) : o)) });
};
const style = Segmented(
  [
    { value: 'solid', label: 'Solid' },
    { value: 'dashed', label: 'Dashed' },
  ],
  'solid',
  (v) => edit((o) => (o.type === 'line' ? { ...o, dashed: v === 'dashed' } : o)),
);
const styleField = Field('Style', style.el);
const label = TextInput('', (v) => edit((o) => (o.type === 'shape' ? { ...o, label: v } : o)), 'Name');
const labelField = Field('Label', label.el);
const surface = Select(SURFACES, 'plain', (v) => edit((o) => (o.type === 'shape' ? { ...o, surface: v } : o)));
const surfaceField = Field('Surface', surface.el);
const setDim = (key: 'w' | 'h') => (v: number) =>
  edit((o) => {
    if (o.type !== 'shape') return o;
    const step = gridMeters(store.plan.settings);
    return { ...o, [key]: Math.max(step, Math.round((v * unitM()) / step) * step) };
  });
const width = NumberInput(1, setDim('w'), { min: 0 });
const height = NumberInput(1, setDim('h'), { min: 0 });
const height3d = NumberInput(1, (v) => edit((o) => (o.type === 'shape' ? { ...o, height: Math.max(0.01, v * unitM()), heightEdited: true } : o)), { min: 0 });
const height3dField = Field('3D height', height3d.el);
const lineHeight = NumberInput(0, (v) => edit((o) => (o.type === 'line' ? { ...o, height: Math.max(0, v * unitM()) } : o)), { min: 0 });
const lineHeightField = Field('3D height', lineHeight.el);
const dims = document.createElement('div');
dims.className = 'ui-row';
dims.append(Field('Width', width.el), Field('Height', height.el));
const del = Button('Delete', () => tools.deleteSelected(), { variant: 'danger' });
const selPanel = Panel('Selection', labelField, surfaceField, dims, height3dField, styleField, lineHeightField, del);
const selTitle = selPanel.querySelector('.ui-panel__title')!;
addEventListener('landscapr:edit-label', () => label.el.focus());

// Background (tracing photo)
const file = document.createElement('input');
file.type = 'file';
file.accept = 'image/*';
file.hidden = true;
file.addEventListener('change', async () => {
  const f = file.files?.[0];
  file.value = '';
  if (!f) return;
  const bmp = await createImageBitmap(f).catch(() => null);
  if (!bmp) return;
  const width = (w * 0.8) / store.view.zoom;
  const cx = (w / 2 - store.view.x) / store.view.zoom;
  const cy = (h / 2 - store.view.y) / store.view.zoom;
  const aspect = bmp.height / bmp.width;
  bgImage?.close();
  bgImage = bmp;
  await saveImage(f);
  store.setPlan({ ...store.plan, background: { x: cx - width / 2, y: cy - (width * aspect) / 2, width, aspect, opacity: 0.5 } });
});
const opacity = Slider(
  (v) => store.plan.background && store.setPlan({ ...store.plan, background: { ...store.plan.background, opacity: v } }),
  'Photo opacity',
  { min: 0.1, max: 1, tick: false },
);
const dist0 = NumberInput(10, () => undefined, { min: 0 });
const apply = Button('Apply', () => {
  const bg = store.plan.background;
  const [p0, p1] = store.editor.calibration;
  const real = Number(dist0.el.value) * unitM();
  if (!bg || !p0 || !p1 || !(real > 0)) return;
  store.setPlan({ ...store.plan, background: calibrateBackground(bg, p0, p1, real) });
  tools.setTool('select');
});
const calField = Field('Real distance between the two points', dist0.el);
const calBox = document.createElement('div');
calBox.className = 'ui-stack';
calBox.append(calField, apply);
const addBtn = Button('Add photo', () => file.click());
const scaleBtn = Button('Set scale', () => tools.setTool('calibrate'));
const moveBtn = Button('Move', () => tools.setTool('bgmove'));
const removeBtn = Button(
  'Remove',
  () => {
    store.setPlan({ ...store.plan, background: null });
    clearImage();
    bgImage?.close();
    bgImage = null;
    tools.setTool('select');
  },
  { variant: 'danger' },
);
const bgActions = document.createElement('div');
bgActions.className = 'ui-row';
bgActions.append(scaleBtn, moveBtn);
const opacityField = Field('Opacity', opacity.el);
const bgPanel = Panel('Photo', addBtn, bgActions, opacityField, calBox, removeBtn, file);

// Photo tracing is built but hidden for now; flip to true to bring it back.
const SHOW_PHOTO_PANEL = false;

ui.append(
  projPanel,
  gridPanel,
  Panel('Tool', toolRow, hint),
  Panel('Shapes', palette),
  selPanel,
  ...(SHOW_PHOTO_PANEL ? [bgPanel] : []),
);

const slider = Slider((t) => {
  const { view } = store;
  store.setView(zoomAt(view, w / 2, h / 2, sliderToZoom(t, DEFAULT_ZOOM)));
}, 'Zoom');
zoomUi.append(slider.el);

let listed = '';
function syncProjects() {
  const key = JSON.stringify(store.projects) + store.currentId;
  if (key === listed) return;
  listed = key;
  projectSelect.el.replaceChildren(...store.projects.map((p) => new Option(p.name, p.id)));
  projectSelect.set(store.currentId);
}

function syncUi() {
  if (store.freshView && w) {
    store.freshView = false;
    store.setView({ ...store.view, x: w / 2, y: h / 2 });
    return;
  }
  const { view, editor, plan } = store;
  syncProjects();
  nameInput.set(store.name);
  size.set(plan.settings.gridSize);
  unit.set(plan.settings.unit);
  snap.set(plan.settings.snap !== false);
  const pct = (view.zoom / DEFAULT_ZOOM) * 100;
  slider.set(zoomToSlider(view.zoom, DEFAULT_ZOOM), `${pct < 10 ? pct.toFixed(1) : Math.round(pct)}%`);
  toolSeg.set(editor.tool === 'line' ? 'line' : 'select');
  hint.textContent = hints[editor.tool];
  hint.hidden = !hints[editor.tool];
  for (const { id, t } of tiles) t.set(editor.tool === 'place' && editor.placing === id);

  const picked = plan.objects.filter((o) => editor.selectedIds.includes(o.id));
  selPanel.hidden = !picked.length;
  if (picked.length) {
    const editable = picked.filter((o) => !o.locked);
    const allLocked = !editable.length;
    const lines = picked.filter((o) => o.type === 'line');
    const one = picked.length === 1 && picked[0].type === 'shape' ? (picked[0] as ShapeObject) : null;
    selTitle.textContent = one ? 'Shape' : picked.length === 1 ? 'Line' : `${picked.length} items`;
    labelField.hidden = surfaceField.hidden = dims.hidden = height3dField.hidden = !one;
    styleField.hidden = lineHeightField.hidden = !lines.length;
    if (lines[0] && lines[0].type === 'line') lineHeight.set(Math.round(((lines[0].height ?? 0) / unitM()) * 100) / 100);
    if (one) {
      label.set(one.label);
      surface.set(one.surface);
      width.set(Math.round((one.w / unitM()) * 100) / 100);
      height.set(Math.round((one.h / unitM()) * 100) / 100);
      height3d.set(Math.round((heightOf(one) / unitM()) * 100) / 100);
      height3dField.firstElementChild!.textContent = one.surface === 'water' ? 'Depth' : '3D height';
    }
    const dashed = new Set(lines.filter((o) => !o.locked).map((o) => o.type === 'line' && o.dashed));
    style.set(dashed.size === 1 ? (dashed.has(true) ? 'dashed' : 'solid') : 'mixed');
    for (const f of [labelField, surfaceField, dims, height3dField, styleField, lineHeightField]) f.inert = allLocked;
    del.disabled = allLocked;
    del.textContent = editable.length > 1 ? `Delete ${editable.length} items` : 'Delete';
  }

  const bg = plan.background;
  for (const el of [bgActions, opacityField, removeBtn]) el.hidden = !bg;
  addBtn.textContent = bg ? 'Replace photo' : 'Add photo';
  if (bg) opacity.set(bg.opacity, `${Math.round(bg.opacity * 100)}%`);
  const cal = editor.tool === 'calibrate' && editor.calibration.length === 2;
  calBox.hidden = !cal;
  if (cal) {
    const [a, b] = editor.calibration;
    calField.querySelector('label, span')!.textContent = `Real distance (drawn ${(dist(a, b) / unitM()).toFixed(1)} ${plan.settings.unit})`;
  }
  scaleBtn.classList.toggle('is-active', editor.tool === 'calibrate');
  moveBtn.classList.toggle('is-active', editor.tool === 'bgmove');
}
store.subscribe(syncUi);
syncUi();
resize();
if (SHOW_PHOTO_PANEL) loadImage().then((b) => store.plan.background && setBgImage(b));

readShareLink().then((shared) => {
  if (!shared) return;
  history.replaceState(null, '', location.pathname);
  switchTo(() => store.create(shared.name, shared.plan));
});

// 2D / 3D walkthrough toggle. The 3D code (three.js) loads only when first used.
let walk: { stop(): void; setSun(cfg: { lat: number; lon: number; date: string }, minutes: number): void } | null = null;

// Sun panel (3D only): location, day, a play button and a time-of-day slider.
const sunSettings = () => store.plan.settings.sun ?? defaultSun();
let sunMinutes = 12 * 60;
let playing = false;
let playRaf = 0;
const pushSun = () => walk?.setSun(sunSettings(), sunMinutes);
const setSunField = (patch: Partial<ReturnType<typeof sunSettings>>) => {
  update({ sun: { ...sunSettings(), ...patch } });
  pushSun();
};
const lat = NumberInput(sunSettings().lat, (v) => setSunField({ lat: Math.max(-90, Math.min(90, v)) }), { signed: true });
const lon = NumberInput(sunSettings().lon, (v) => setSunField({ lon: Math.max(-180, Math.min(180, v)) }), { signed: true });
const day = TextInput(sunSettings().date, (v) => /^\d{4}-\d{2}-\d{2}$/.test(v) && setSunField({ date: v }));
day.el.type = 'date';
const timeSlider = Slider(
  (v) => {
    sunMinutes = v;
    timeSlider.set(v, clockLabel(v));
    pushSun();
  },
  'Time of day',
  { min: 0, max: 1439, tick: false },
);
const playBtn = Button('Play', () => (playing ? stopPlay() : startPlay()));
const sunRow = document.createElement('div');
sunRow.className = 'ui-row';
sunRow.append(Field('Latitude', lat.el), Field('Longitude', lon.el));
const playRow = document.createElement('div');
playRow.className = 'ui-row';
playRow.append(playBtn, timeSlider.el);
sunUi.append(Panel('Sun', sunRow, Field('Date', day.el), playRow));
function showSunInputs() {
  const cfg = sunSettings();
  lat.set(cfg.lat);
  lon.set(cfg.lon);
  day.set(cfg.date);
  timeSlider.set(sunMinutes, clockLabel(sunMinutes));
}
function startPlay() {
  playing = true;
  playBtn.textContent = 'Pause';
  let last = performance.now();
  const tick = (now: number) => {
    playRaf = requestAnimationFrame(tick);
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    // One hour per second by day, faster through the night.
    const speed = sunAt(sunSettings(), sunMinutes).altitude > 0 ? 60 : 240;
    sunMinutes = (sunMinutes + dt * speed) % 1440;
    timeSlider.set(sunMinutes, clockLabel(sunMinutes));
    pushSun();
  };
  playRaf = requestAnimationFrame(tick);
}
function stopPlay() {
  playing = false;
  playBtn.textContent = 'Play';
  cancelAnimationFrame(playRaf);
}
const mode = Segmented<'2d' | '3d'>(
  [
    { value: '2d', label: '2D' },
    { value: '3d', label: '3D' },
  ],
  '2d',
  (m) => setMode(m),
);
modeUi.append(mode.el);
let modeToken = 0;
async function setMode(m: '2d' | '3d') {
  const token = ++modeToken;
  mode.set(m);
  if (m === '3d') {
    const { startWalk } = await import('./view3d/walk');
    if (token !== modeToken) return;
    store.flush();
    canvas.hidden = ui.hidden = zoomUi.hidden = true;
    canvas3d.hidden = false;
    walk = startWalk(canvas3d, store.plan, screenToWorld(store.view, w / 2, h / 2));
    sunUi.hidden = false;
    showSunInputs();
    pushSun();
  } else {
    stopPlay();
    sunUi.hidden = true;
    walk?.stop();
    walk = null;
    canvas3d.hidden = true;
    canvas.hidden = ui.hidden = zoomUi.hidden = false;
    schedule();
  }
}
addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && walk && !(e.target instanceof HTMLInputElement)) setMode('2d');
});
