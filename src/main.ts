import './styles/tokens.css';
import './styles/app.css';
import { VIEWPOINT, DEFAULT_ZOOM, heightOf, LINE_TEXTURES, OPENINGS, PRESETS, raisedOf, SURFACES, UNITS, gridMeters, type OpeningObject, type PlanObject, type ShapeObject, type Surface, type Unit } from './model/plan';
import { calibrateBackground, dist } from './model/geometry';
import { Store, type Tool } from './store/store';
import { drawGrid, type GridColors } from './canvas/grid';
import { attachInput } from './canvas/input';
import { attachTools } from './canvas/tools';
import { drawBackground, drawObjects } from './canvas/draw';
import { screenToWorld, sliderToZoom, worldToScreen, zoomAt, zoomToSlider } from './canvas/viewport';
import { loadImage, saveImage } from './store/image';
import { clockLabel, defaultSun, sunAt, sunTimes } from './sun';
import { SUN_BANDS, bandOf, computeShade, hoursAt, litMask, shadeImage, heatImage, heatColor, maxHours, monthlySun, monthlyTop, monthlyFraction, fitImage, sunSamples, type ShadeMap } from './shade';
import { PLANTS, type Plant } from './plants/data';
import { loadSite } from './plants/site';
import { matchPlants, seasonHours } from './plants/match';
import type { Site } from './plants/climate';
import { makeShareLink, readShareLink } from './store/share';
import { MIN_SIZE, fitToGrid, snap as snapTo } from './model/geometry';
import { Button, Field, ICONS, IconButton, LockToggle, NumberInput, PaletteButton, Panel, Section, Segmented, Select, Slider, TextInput, Toggle, toast } from './ui/components';

const store = new Store();
const canvas = document.getElementById('canvas') as HTMLCanvasElement;
const ui = document.getElementById('ui') as HTMLElement;
const canvas3d = document.getElementById('canvas3d') as HTMLCanvasElement;
const modeUi = document.getElementById('mode') as HTMLElement;
const zoomUi = document.getElementById('zoom') as HTMLElement;
const sunUi = document.getElementById('sun') as HTMLElement;
const compassUi = document.getElementById('compass') as HTMLElement;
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

let shadeOn = false;
let shadeMap: ShadeMap | null = null;
let shadeBitmap: HTMLCanvasElement | null = null;
let lightOn = false;
let heatBitmap: HTMLCanvasElement | null = null;
let fitPlant: Plant | null = null;
let fitBitmap: HTMLCanvasElement | null = null;
let queued = false;
function schedule() {
  if (queued) return;
  queued = true;
  requestAnimationFrame(() => {
    queued = false;
    const bg = store.plan.background;
    const underlay = bg && bgImage ? () => drawBackground(ctx, dpr, store.view, bg, bgImage!) : undefined;
    drawGrid(ctx, w, h, dpr, store.view, gridMeters(store.plan.settings), colors, underlay);
    if (lightOn && shadeMap && heatBitmap) {
      const p = worldToScreen(store.view, shadeMap.x0, shadeMap.y0);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.globalAlpha = 0.6;
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(heatBitmap, p.x, p.y, shadeMap.nx * shadeMap.cell * store.view.zoom, shadeMap.ny * shadeMap.cell * store.view.zoom);
      ctx.globalAlpha = 1;
    }
    if (fitPlant && shadeMap && fitBitmap) {
      const p = worldToScreen(store.view, shadeMap.x0, shadeMap.y0);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.globalAlpha = 0.55;
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(fitBitmap, p.x, p.y, shadeMap.nx * shadeMap.cell * store.view.zoom, shadeMap.ny * shadeMap.cell * store.view.zoom);
      ctx.globalAlpha = 1;
    }
    drawObjects(ctx, dpr, store.view, store.plan, store.editor, objectColors, lightOn);
    if (shadeOn && shadeMap && shadeBitmap) {
      const p = worldToScreen(store.view, shadeMap.x0, shadeMap.y0);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.globalAlpha = 0.5;
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(shadeBitmap, p.x, p.y, shadeMap.nx * shadeMap.cell * store.view.zoom, shadeMap.ny * shadeMap.cell * store.view.zoom);
      ctx.globalAlpha = 1;
    }
  });
}
store.subscribe(schedule);
new ResizeObserver(resize).observe(canvas);
const { isPanning } = attachInput(canvas, store);
const tools = attachTools(canvas, store, isPanning, () => lightOn);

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
  calibrate: 'Click two points on the image that are a known distance apart.',
  measure: 'Click two points to check the distance between them.',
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

const normDeg = (v: number) => ((Math.round(v) % 360) + 360) % 360;
const northInput = NumberInput(s.north ?? 0, (v) => update({ north: normDeg(v) }), { signed: true, step: 1 });
const gridPanel = Panel('Grid', Field('Unit', unit.el), Field('Size of one square', size.el), Field('North (°)', northInput.el));
snap.el.classList.add('ui-panel__corner');
gridPanel.append(snap.el);

// Projects
const nameInput = TextInput(store.name, (v) => store.rename(v.trim() || 'Untitled'), 'Project name');
const newBtn = IconButton('New project', ICONS.plus, () => switchTo(() => store.create(nextName())));
newBtn.classList.add('ui-panel__corner');
const flash = (btn: HTMLButtonElement, text: string, label: string) => {
  btn.textContent = text;
  setTimeout(() => (btn.textContent = label), 1500);
};
const shareBtn = IconButton('Copy share link', ICONS.share, async () => {
  const link = await makeShareLink(store.name, store.plan, 'edit');
  try {
    await navigator.clipboard.writeText(link);
    toast('Link copied');
  } catch {
    prompt('Copy this link', link);
  }
});
const saveBtn: HTMLButtonElement = Button('Save', () => {
  if (store.readOnly) switchTo(() => store.keepCopy());
  else store.flush();
  flash(saveBtn, 'Saved', 'Save');
});
const saveAsBtn = Button('Save as', () => {
  const name = prompt('Save as', `${store.name} copy`)?.trim();
  if (name) switchTo(() => store.create(name, structuredClone(store.plan)));
});
const openMenu = document.createElement('div');
openMenu.className = 'ui-menu';
openMenu.hidden = true;
const closeMenu = () => (openMenu.hidden = true);
const openBtn = Button('Open', () => {
  if (!openMenu.hidden) return closeMenu();
  openMenu.replaceChildren(
    ...store.projects.map((p) => {
      const it = document.createElement('button');
      it.type = 'button';
      it.className = 'ui-menu__item';
      it.textContent = p.name;
      if (p.id === store.currentId) it.setAttribute('aria-current', 'true');
      it.addEventListener('click', () => {
        closeMenu();
        switchTo(() => store.open(p.id));
      });
      return it;
    }),
  );
  openMenu.hidden = false;
});
addEventListener('pointerdown', (e) => {
  if (!openMenu.hidden && !openMenu.contains(e.target as Node) && e.target !== openBtn) closeMenu();
});
const deleteBtn = IconButton(
  'Delete project',
  ICONS.trash,
  () => confirm(`Delete "${store.name}"? This can't be undone.`) && switchTo(() => store.remove()),
  { variant: 'danger' },
);
const row = (...els: HTMLElement[]) => {
  const r = document.createElement('div');
  r.className = 'ui-actions';
  r.append(...els);
  return r;
};
const iconRow = row(shareBtn, deleteBtn);
iconRow.classList.add('ui-actions--icons');
const projPanel = Panel('Project', nameInput.el, row(openBtn, saveBtn, saveAsBtn), iconRow, openMenu);
projPanel.append(newBtn);
function nextName() {
  let n = store.projects.length + 1;
  while (store.projects.some((p) => p.name === `Yard ${n}`)) n++;
  return `Yard ${n}`;
}
function switchTo(fn: () => void) {
  fn();
  tools.setTool('select');
}

// Palette
const palette = document.createElement('div');
palette.className = 'ui-palette';
const tiles = PRESETS.map((p) => {
  const t = PaletteButton(p.label, objectColors.surfaces[p.surface], p.kind === 'ellipse', () => tools.setTool('place', p.id));
  palette.append(t.el);
  return { id: p.id as string, t };
});
for (const o of OPENINGS) {
  const t = PaletteButton(o.label, objectColors.surfaces.plain, false, () => tools.setTool('place', o.id));
  palette.append(t.el);
  tiles.push({ id: o.id, t });
}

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
    return { ...o, [key]: Math.max(MIN_SIZE, v * unitM()) };
  });
const width = NumberInput(1, setDim('w'), { min: 0 });
const height = NumberInput(1, setDim('h'), { min: 0 });
const height3d = NumberInput(1, (v) => edit((o) => (o.type === 'shape' ? { ...o, height: Math.max(0.01, v * unitM()), heightEdited: true } : o)), { min: 0 });
const height3dField = Field('3D height', height3d.el);
const raised = NumberInput(0, (v) => edit((o) => (o.type === 'shape' ? { ...o, raised: Math.max(0, v * unitM()) } : o)), { signed: true });
const layer = NumberInput(0, (v) => edit((o) => (o.type === 'shape' ? { ...o, layer: Math.round(v) } : o)), { signed: true, step: 1 });
const rotation = NumberInput(0, (v) => edit((o) => (o.type === 'shape' ? { ...o, rot: ((Math.round(v) % 360) + 360) % 360 } : o)), { signed: true, step: 15 });
const rotRow = document.createElement('div');
rotRow.className = 'ui-row';
rotRow.append(Field('Rotation (°)', rotation.el));
const stackRow = document.createElement('div');
stackRow.className = 'ui-row';
stackRow.append(Field('Raised', raised.el), Field('Layer', layer.el));
const lineHeight = NumberInput(0, (v) => edit((o) => (o.type === 'line' ? { ...o, height: Math.max(0, v * unitM()) } : o)), { min: 0 });
const lineHeightField = Field('3D height', lineHeight.el);
const lineTexture = Select(LINE_TEXTURES, 'plain', (v) => edit((o) => (o.type === 'line' ? { ...o, texture: v } : o)));
const lineTextureField = Field('Texture', lineTexture.el);
const editOpening = (patch: Partial<OpeningObject>) => edit((o) => (o.type === 'opening' ? { ...o, ...patch } : o));
const opWidth = NumberInput(1, (v) => editOpening({ w: Math.max(0.1, v * unitM()) }), { min: 0 });
const opHeight = NumberInput(1, (v) => editOpening({ height: Math.max(0.1, v * unitM()) }), { min: 0 });
const opSill = NumberInput(0, (v) => editOpening({ sill: Math.max(0, v * unitM()) }), { min: 0 });
const opSillField = Field('Sill', opSill.el);
const opDims = document.createElement('div');
opDims.className = 'ui-row';
opDims.append(Field('Width', opWidth.el), Field('Height', opHeight.el));
const opFields = [opDims, opSillField];
const dims = document.createElement('div');
dims.className = 'ui-row';
dims.append(Field('Width', width.el), Field('Height', height.el));
const del = Button('Delete', () => tools.deleteSelected(), { variant: 'danger' });
const selPanel = Panel('Selection', labelField, surfaceField, dims, rotRow, height3dField, stackRow, styleField, lineHeightField, lineTextureField, ...opFields, del);
const selTitle = selPanel.querySelector('.ui-panel__title')!;
addEventListener('landscapr:edit-label', () => label.el.focus());

// Trace image: a photo under the grid, scaled with the calibrate tool.
const file = document.createElement('input');
file.type = 'file';
file.accept = 'image/*';
file.hidden = true;
let bgFor = '';
const patchBg = (patch: Partial<NonNullable<typeof store.plan.background>>) =>
  store.plan.background && store.setPlan({ ...store.plan, background: { ...store.plan.background, ...patch } });
file.addEventListener('change', async () => {
  const f = file.files?.[0];
  file.value = '';
  if (!f) return;
  const bmp = await createImageBitmap(f).catch(() => null);
  if (!bmp) return toast('That image could not be read');
  const width = (w * 0.8) / store.view.zoom;
  const cx = (w / 2 - store.view.x) / store.view.zoom;
  const cy = (h / 2 - store.view.y) / store.view.zoom;
  const aspect = bmp.height / bmp.width;
  bgImage?.close();
  bgImage = bmp;
  bgFor = `${store.currentId}:1`;
  await saveImage(store.currentId, f);
  store.setPlan({ ...store.plan, background: { x: cx - width / 2, y: cy - (width * aspect) / 2, width, aspect, opacity: 0.5 } });
});
const opacity = Slider((v) => patchBg({ opacity: v }), 'Image opacity', { min: 0.1, max: 1, tick: false });
const showToggle = Toggle('Show', true, (v) => patchBg({ hidden: !v }));
const lockToggle = Toggle('Lock', false, (v) => {
  patchBg({ locked: v });
  if (v && ['calibrate', 'bgmove'].includes(store.editor.tool)) tools.setTool('select');
});
const rotInput = NumberInput(0, (v) => patchBg({ rot: normDeg(v) }), { signed: true, step: 1 });
const dist0 = NumberInput(10, () => undefined, { min: 0 });
const apply = Button('Apply scale', () => {
  const bg = store.plan.background;
  const [p0, p1] = store.editor.calibration;
  const real = Number(dist0.el.value) * unitM();
  if (!bg || !p0 || !p1 || !(real > 0)) return;
  store.setPlan({ ...store.plan, background: calibrateBackground(bg, p0, p1, real) });
  tools.setTool('select');
  toast('Scale set');
});
const calLabel = document.createElement('span');
const calField = Field('Real distance', dist0.el);
const calBox = document.createElement('div');
calBox.className = 'ui-stack';
calBox.append(calLabel, calField, apply);
const measureOut = document.createElement('p');
measureOut.className = 'ui-hint';
const scaleOut = document.createElement('p');
scaleOut.className = 'ui-hint';
const addBtn = Button('Upload image', () => file.click());
const scaleBtn = Button('Set scale', () => tools.setTool(store.editor.tool === 'calibrate' ? 'select' : 'calibrate'));
const measureBtn = Button('Measure', () => tools.setTool(store.editor.tool === 'measure' ? 'select' : 'measure'));
const moveBtn = Button('Move', () => tools.setTool(store.editor.tool === 'bgmove' ? 'select' : 'bgmove'));
const removeBtn = Button(
  'Remove',
  () => {
    store.setPlan({ ...store.plan, background: null });
    bgImage?.close();
    bgImage = null;
    tools.setTool('select');
  },
  { variant: 'danger' },
);
const bgActions = document.createElement('div');
bgActions.className = 'ui-row';
bgActions.append(scaleBtn, measureBtn, moveBtn);
const toggles = document.createElement('div');
toggles.className = 'ui-row';
toggles.append(showToggle.el, lockToggle.el);
const opacityField = Field('Opacity', opacity.el);
const rotField = Field('Rotate (°)', rotInput.el);
const bgBody = [toggles, opacityField, rotField, bgActions, scaleOut, measureOut, calBox, removeBtn];
gridPanel.append(Section('Trace image', addBtn, ...bgBody, file));

const photoreal = document.createElement('div');
const plantsHost = document.createElement('div');
ui.append(
  projPanel,
  gridPanel,
  Panel('Tool', toolRow, hint),
  Panel('Objects', palette),
  selPanel,
  plantsHost,
  photoreal,
);
import('./photoreal/panel').then(({ createPhotorealPanel }) => {
  const pr = createPhotorealPanel(store, () => tools.setTool('place', VIEWPOINT), () => screenToWorld(store.view, w / 2, h / 2));
  photoreal.replaceWith(pr.el);
  store.subscribe(pr.refresh);
});

const slider = Slider((t) => {
  const { view } = store;
  store.setView(zoomAt(view, w / 2, h / 2, sliderToZoom(t, DEFAULT_ZOOM)));
}, 'Zoom');
zoomUi.append(slider.el);

function syncUi() {
  if (store.freshView && w) {
    store.freshView = false;
    store.setView({ ...store.view, x: w / 2, y: h / 2 });
    return;
  }
  const { view, editor, plan } = store;
  
  nameInput.set(store.name);
  size.set(plan.settings.gridSize);
  unit.set(plan.settings.unit);
  snap.set(plan.settings.snap !== false);
  northInput.set(plan.settings.north ?? 0);
  compassUi.querySelector('#needle')?.setAttribute('transform', `rotate(${plan.settings.north ?? 0})`);
  const pct = (view.zoom / DEFAULT_ZOOM) * 100;
  slider.set(zoomToSlider(view.zoom, DEFAULT_ZOOM), `${pct < 10 ? pct.toFixed(1) : Math.round(pct)}%`);
  toolSeg.set(editor.tool === 'line' ? 'line' : 'select');
  const placingVp = editor.tool === 'place' && editor.placing === VIEWPOINT;
  hint.textContent = placingVp ? 'Click the canvas to place the viewpoint. Esc cancels.' : hints[editor.tool];
  hint.hidden = !hint.textContent;
  for (const { id, t } of tiles) t.set(editor.tool === 'place' && editor.placing === id);

  const picked = plan.objects.filter((o) => editor.selectedIds.includes(o.id));
  selPanel.hidden = !picked.length;
  if (picked.length) {
    const editable = picked.filter((o) => !o.locked);
    const allLocked = !editable.length;
    const lines = picked.filter((o) => o.type === 'line');
    const one = picked.length === 1 && picked[0].type === 'shape' ? (picked[0] as ShapeObject) : null;
    const opening = picked.length === 1 && picked[0].type === 'opening' ? picked[0] : null;
    for (const f of opFields) f.hidden = !opening;
    if (opening) {
      opWidth.set(Math.round((opening.w / unitM()) * 100) / 100);
      opHeight.set(Math.round((opening.height / unitM()) * 100) / 100);
      opSill.set(Math.round((opening.sill / unitM()) * 100) / 100);
    }
    selTitle.textContent = opening ? OPENINGS.find((k) => k.id === opening.kind)!.label : one ? 'Shape' : picked.length === 1 ? 'Line' : `${picked.length} items`;
    labelField.hidden = surfaceField.hidden = dims.hidden = height3dField.hidden = stackRow.hidden = rotRow.hidden = !one;
    styleField.hidden = lineHeightField.hidden = !lines.length;
    lineTextureField.hidden = !lines.some((l) => l.type === 'line' && (l.height ?? 0) > 0);
    if (lines[0] && lines[0].type === 'line') lineTexture.set(lines[0].texture ?? 'plain');
    if (lines[0] && lines[0].type === 'line') lineHeight.set(Math.round(((lines[0].height ?? 0) / unitM()) * 100) / 100);
    if (one) {
      label.set(one.label);
      surface.set(one.surface);
      width.set(Math.round((one.w / unitM()) * 1000) / 1000);
      height.set(Math.round((one.h / unitM()) * 1000) / 1000);
      height3d.set(Math.round((heightOf(one) / unitM()) * 100) / 100);
      raised.set(Math.round((raisedOf(one) / unitM()) * 100) / 100);
      layer.set(one.layer ?? 0);
      rotation.set(one.rot ?? 0);
      height3dField.firstElementChild!.textContent = one.surface === 'water' ? 'Depth' : '3D height';
    }
    const dashed = new Set(lines.filter((o) => !o.locked).map((o) => o.type === 'line' && o.dashed));
    style.set(dashed.size === 1 ? (dashed.has(true) ? 'dashed' : 'solid') : 'mixed');
    for (const f of [labelField, surfaceField, dims, rotRow, height3dField, stackRow, styleField, lineHeightField, lineTextureField, ...opFields]) f.inert = allLocked;
    del.disabled = allLocked;
    del.textContent = editable.length > 1 ? `Delete ${editable.length} items` : 'Delete';
  }

  const bg = plan.background;
  for (const el of bgBody) el.hidden = !bg;
  addBtn.textContent = bg ? 'Replace image' : 'Upload image';
  const bgKey = `${store.currentId}:${bg ? 1 : 0}`;
  if (bgKey !== bgFor) {
    bgFor = bgKey;
    bgImage?.close();
    bgImage = null;
    if (bg) loadImage(store.currentId).then((b) => void (bgFor === bgKey && setBgImage(b)));
  }
  if (bg) {
    opacity.set(bg.opacity, `${Math.round(bg.opacity * 100)}%`);
    showToggle.set(!bg.hidden);
    lockToggle.set(!!bg.locked);
    rotInput.set(bg.rot ?? 0);
    const width = bg.width / unitM();
    scaleOut.textContent = `Image is ${+width.toFixed(1)} ${plan.settings.unit} wide`;
    for (const b of [scaleBtn, moveBtn]) b.disabled = !!bg.locked;
    rotInput.el.disabled = !!bg.locked;
  }
  const twoPts = editor.calibration.length === 2;
  const cal = editor.tool === 'calibrate' && twoPts;
  calBox.hidden = !cal;
  measureOut.hidden = !(editor.tool === 'measure' && twoPts);
  if (twoPts) {
    const [a, b] = editor.calibration;
    const d = `${(dist(a, b) / unitM()).toFixed(1)} ${plan.settings.unit}`;
    calLabel.textContent = `Drawn distance: ${d}`;
    measureOut.textContent = `Distance: ${d}`;
  }
  scaleBtn.classList.toggle('is-active', editor.tool === 'calibrate');
  measureBtn.classList.toggle('is-active', editor.tool === 'measure');
  moveBtn.classList.toggle('is-active', editor.tool === 'bgmove');
}
store.subscribe(syncUi);
syncUi();
resize();

readShareLink().then((shared) => {
  if (!shared) return;
  history.replaceState(null, '', location.pathname);
  if (shared.kind === 'edit') return switchTo(() => store.create(shared.name, shared.plan));
  store.openShared(shared.name, shared.plan);
  modeUi.hidden = true;
  const keep = Button('Edit a copy', () => {
    keep.remove();
    modeUi.hidden = false;
    switchTo(() => store.keepCopy());
    setMode('2d');
  });
  keep.className += ' ui-viewbar';
  document.body.append(keep);
  setMode('3d');
});

// 2D / 3D walkthrough toggle. The 3D code (three.js) loads only when first used.
let walk: { stop(): { x: number; y: number; yaw: number; pitch: number }; setSun(cfg: { lat: number; lon: number; date: string }, minutes: number, north: number): void } | null = null;

// Sun panel (3D only): location, day, a play button and a time-of-day slider.
const sunSettings = () => store.plan.settings.sun ?? defaultSun();
let sunMinutes = 12 * 60;
let playing = false;
let playRaf = 0;
const north = () => store.plan.settings.north ?? 0;
const pushSun = () => {
  walk?.setSun(sunSettings(), sunMinutes, north());
  drawShadeNow(false);
};
let litBuf = new Uint8Array(0);
let shadeShownAt = -1;
/** Repaints the 2D overlay for the current time of day: areas in shadow right now are dimmed. Skips repeats within the same 5 minutes. */
function drawShadeNow(force = true) {
  if (!shadeOn || !shadeMap) return;
  const slot = Math.floor(sunMinutes / 5);
  if (!force && slot === shadeShownAt) return;
  shadeShownAt = slot;
  if (litBuf.length !== shadeMap.hours.length) litBuf = new Uint8Array(shadeMap.hours.length);
  const p = sunAt(sunSettings(), sunMinutes);
  litMask(shadeMap, { azimuth: p.azimuth + north(), altitude: p.altitude }, litBuf);
  shadeBitmap = shadeImage(shadeMap, litBuf);
  schedule();
}
const setSunField = (patch: Partial<ReturnType<typeof sunSettings>>) => {
  update({ sun: { ...sunSettings(), ...patch } });
  pushSun();
  showTimes();
};
const lat = NumberInput(sunSettings().lat, (v) => setSunField({ lat: Math.max(-90, Math.min(90, v)) }), { signed: true });
const lon = NumberInput(sunSettings().lon, (v) => setSunField({ lon: Math.max(-180, Math.min(180, v)) }), { signed: true });
const day = TextInput(sunSettings().date, (v) => /^\d{4}-\d{2}-\d{2}$/.test(v) && setSunField({ date: v }));
day.el.type = 'date';
const addr = TextInput('', () => {}, 'Address');
const findBtn = Button('Find', () => findAddress());
addr.el.addEventListener('keydown', (e) => e.key === 'Enter' && findAddress());
const addrRow = document.createElement('div');
addrRow.className = 'ui-inline';
addrRow.append(addr.el, findBtn);
const addrStatus = document.createElement('p');
addrStatus.className = 'ui-hint';
addrStatus.hidden = true;
const sunTimesEl = document.createElement('p');
sunTimesEl.className = 'ui-hint';
async function findAddress() {
  const q = addr.el.value.trim();
  if (!q) return;
  addrStatus.hidden = false;
  addrStatus.textContent = 'Searching…';
  try {
    const r = await fetch(`https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(q)}`);
    const hit = ((await r.json()) as { lat: string; lon: string; display_name: string }[])[0];
    if (!hit) {
      addrStatus.textContent = 'No match';
      return;
    }
    const round = (v: string) => Math.round(Number(v) * 1e4) / 1e4;
    setSunField({ lat: round(hit.lat), lon: round(hit.lon) });
    showSunInputs();
    addrStatus.textContent = hit.display_name;
  } catch {
    addrStatus.textContent = 'Lookup failed';
  }
}
function showTimes() {
  const t = sunTimes(sunSettings());
  sunTimesEl.textContent = t.polar
    ? t.polar === 'up'
      ? 'The sun does not set'
      : 'The sun does not rise'
    : `Sunrise ${t.sunrise === null ? '–' : clockLabel(t.sunrise)} · Sunset ${t.sunset === null ? '–' : clockLabel(t.sunset)}`;
}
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
playRow.className = 'ui-stack';
playRow.append(playBtn, timeSlider.el);

// The location block is shared: it sits in the 2D Sun panel and moves into the 3D one.
const siteEl = document.createElement('div');
siteEl.className = 'ui-stack';
siteEl.append(addrRow, addrStatus, sunRow, Field('Date', day.el), sunTimesEl);

const legend = document.createElement('div');
legend.className = 'ui-legend';
legend.hidden = true;
for (const b of SUN_BANDS) {
  const row = document.createElement('div');
  row.innerHTML = `<i style="background:rgb(${b.color.join(',')})"></i><span>${b.label}</span>`;
  legend.append(row);
}
const heatLegend = document.createElement('div');
heatLegend.className = 'ui-heat';
heatLegend.hidden = true;
heatLegend.innerHTML =
  `<div class="ui-heat__bar" style="background:linear-gradient(90deg,${HEAT_STOPS_CSS()})"></div><div class="ui-heat__scale"><span>0 h</span><span></span></div>`;
const heatMax = heatLegend.querySelector('.ui-heat__scale span:last-child')!;
function HEAT_STOPS_CSS() {
  return [0, 0.25, 0.5, 0.75, 1].map((t) => `rgb(${heatColor(t).map(Math.round).join(',')})`).join(',');
}
const refreshSunPanel = () => {
  siteEl.hidden = !(shadeOn || lightOn);
  playRow.hidden = !shadeOn;
  if (shadeMap) heatMax.textContent = `${maxHours(shadeMap).toFixed(1)} h`;
};
const shadeToggle = Toggle('Time', false, (v) => {
  shadeOn = v;
  legend.hidden = !v;
  shadeTip.hidden = true;
  refreshSunPanel();
  if (!v) stopPlay();
  if (v) queueShade(true);
  schedule();
});
const lightToggle = Toggle('Map', false, (v) => {
  lightOn = v;
  if (v) store.setEditor({ selectedIds: [], marquee: null, draft: null, placing: null, hover: null });
  heatLegend.hidden = !v;
  if (!v) sunPop.hidden = true;
  refreshSunPanel();
  if (v) queueShade(true);
  schedule();
});
const sunPanel2d = Panel('Sunlight', shadeToggle.el, lightToggle.el, siteEl, playRow, legend, heatLegend);
refreshSunPanel();
const sunPanel3d = Panel('Sunlight');
ui.append(sunPanel2d);
sunUi.append(sunPanel3d);
function placeSite(in3d: boolean) {
  if (in3d) {
    sunPanel3d.append(siteEl, playRow);
    siteEl.hidden = playRow.hidden = false;
  } else {
    sunPanel2d.insertBefore(siteEl, legend);
    sunPanel2d.insertBefore(playRow, legend);
    refreshSunPanel();
  }
}
function showSunInputs() {
  const cfg = sunSettings();
  lat.set(cfg.lat);
  lon.set(cfg.lon);
  day.set(cfg.date);
  timeSlider.set(sunMinutes, clockLabel(sunMinutes));
  showTimes();
}
showTimes();

// Shade map: recomputed (debounced) when objects, location, date or north change.
const shadeTip = document.createElement('div');
shadeTip.className = 'ui-tip';
shadeTip.hidden = true;
document.body.append(shadeTip);
let shadeKey = '';
let shadeTimer = 0;
function queueShade(force = false) {
  if (!shadeOn && !lightOn && !fitPlant) return;
  const key = JSON.stringify([sunSettings(), north()]) + store.plan.objects.length;
  const objs = store.plan.objects;
  if (!force && key === shadeKey && objs === shadeObjs) return;
  shadeKey = key;
  shadeObjs = objs;
  clearTimeout(shadeTimer);
  shadeTimer = window.setTimeout(() => {
    shadeMap = computeShade(store.plan.objects, sunSamples(sunSettings(), north()));
    heatBitmap = shadeMap ? heatImage(shadeMap) : null;
    buildFit();
    refreshSunPanel();
    drawShadeNow();
    schedule();
  }, 120);
}
let shadeObjs: unknown = null;
const buildFit = () => (fitBitmap = fitPlant && shadeMap ? fitImage(shadeMap, fitPlant.sun) : null);

// Plants: suggestions by sun, zone and region.
let site: Site | null = null;
let siteFor = '';
let plantsApi: ReturnType<typeof import('./plants/panel').createPlantsPanel> | null = null;
function refreshSite() {
  const { lat, lon } = sunSettings();
  const k = `${lat},${lon}`;
  if (k === siteFor) return;
  siteFor = k;
  site = null;
  plantsApi?.setSite(null);
  loadSite(lat, lon).then((s) => {
    if (siteFor !== k) return;
    site = s;
    plantsApi?.setSite(s);
  });
}
function placePlant(pl: Plant) {
  const step = gridMeters(store.plan.settings);
  const c = screenToWorld(store.view, w / 2, h / 2);
  const ww = fitToGrid(pl.spread, step);
  const shape: ShapeObject = {
    id: Date.now().toString(36) + Math.random().toString(36).slice(2, 7),
    type: 'shape', kind: 'ellipse', x: snapTo(c.x - ww / 2, step), y: snapTo(c.y - ww / 2, step), w: ww, h: ww,
    label: pl.name, surface: 'foliage', height: pl.height, locked: false,
  };
  store.setPlan({ ...store.plan, objects: [...store.plan.objects, shape] });
  store.setEditor({ selectedIds: [shape.id], tool: 'select' });
  toast(`Placed ${pl.name}`);
}
import('./plants/panel').then(({ createPlantsPanel }) => {
  plantsApi = createPlantsPanel({
    place: placePlant,
    showFit(pl) {
      fitPlant = pl;
      buildFit();
      if (pl) queueShade(true);
      schedule();
    },
    unit: () => store.plan.settings.unit,
  });
  plantsHost.replaceWith(plantsApi.el);
  plantsApi.setSite(site);
});
store.subscribe(refreshSite);
refreshSite();
store.subscribe(() => queueShade());
canvas.addEventListener('pointermove', (e) => {
  const at = screenToWorld(store.view, e.offsetX, e.offsetY);
  const hrs = (shadeOn || lightOn) && shadeMap ? hoursAt(shadeMap, at.x, at.y) : null;
  shadeTip.hidden = hrs === null;
  if (hrs === null) return;
  shadeTip.textContent = `${hrs.toFixed(1)} h · ${bandOf(hrs).label.split(' ').slice(0, -1).join(' ')}`;
  shadeTip.style.left = `${e.clientX + 14}px`;
  shadeTip.style.top = `${e.clientY + 14}px`;
});
canvas.addEventListener('pointerleave', () => (shadeTip.hidden = true));

// Light map: click a spot for its average daily sun by month.
const sunPop = document.createElement('div');
sunPop.className = 'ui-pop';
sunPop.hidden = true;
document.body.append(sunPop);
const hidePop = () => (sunPop.hidden = true);
let downAt: { x: number; y: number } | null = null;
canvas.addEventListener('pointerdown', (e) => (downAt = { x: e.clientX, y: e.clientY }));
canvas.addEventListener('pointerup', (e) => {
  const moved = downAt ? Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y) > 4 : true;
  if (moved || !lightOn || !shadeMap || isPanning()) return hidePop();
  const at = screenToWorld(store.view, e.offsetX, e.offsetY);
  const months = monthlySun(shadeMap, at.x, at.y, sunSettings(), north());
  if (!months) return hidePop();
  const top = monthlyTop(sunSettings(), north());
  sunPop.replaceChildren();
  const bars = document.createElement('div');
  bars.className = 'ui-pop__bars';
  sunPop.append(bars);
  months.forEach((h, i) => {
    const col = document.createElement('div');
    col.className = 'ui-pop__col';
    const val = document.createElement('span');
    val.className = 'ui-pop__val';
    val.textContent = h.toFixed(1);
    const bar = document.createElement('div');
    bar.className = 'ui-pop__bar';
    bar.style.height = `${monthlyFraction(h, top) * 80}px`;
    bar.style.background = `rgb(${heatColor(monthlyFraction(h, top)).map(Math.round).join(',')})`;
    const mo = document.createElement('span');
    mo.className = 'ui-pop__mo';
    mo.textContent = 'JFMAMJJASOND'[i];
    col.append(val, bar, mo);
    bars.append(col);
  });
  const hrs = seasonHours(months, sunSettings().lat);
  const best = matchPlants(PLANTS, { sunHours: hrs, zone: site?.zone, region: site?.region }).slice(0, 4);
  const plants = document.createElement('div');
  plants.className = 'ui-pop__plants';
  plants.append(`Top plants here:`);
  for (const r of best) plants.append(Object.assign(document.createElement('span'), { textContent: r.plant.name + (r.native ? ' (native)' : '') }));
  const all = document.createElement('button');
  all.type = 'button';
  all.textContent = 'See all';
  all.addEventListener('click', () => {
    hidePop();
    plantsApi?.openWith(hrs);
  });
  plants.append(all);
  sunPop.append(plants);
  sunPop.hidden = false;
  sunPop.style.left = `${Math.min(e.clientX + 12, innerWidth - 300)}px`;
  sunPop.style.top = `${Math.min(e.clientY + 12, innerHeight - 220)}px`;
});
addEventListener('keydown', (e) => e.key === 'Escape' && hidePop());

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
// Last 3D camera per plan, kept for the session so returning to 3D resumes where you were.
const poses = new Map<string, { x: number; y: number; yaw: number; pitch: number }>();
let walkPlan = '';
async function setMode(m: '2d' | '3d') {
  const token = ++modeToken;
  mode.set(m);
  if (m === '3d') {
    const { startWalk } = await import('./view3d/walk');
    if (token !== modeToken) return;
    store.flush();
    canvas.hidden = ui.hidden = zoomUi.hidden = compassUi.hidden = true;
    shadeTip.hidden = true;
    placeSite(true);
    canvas3d.hidden = false;
    walk = startWalk(canvas3d, store.plan, screenToWorld(store.view, w / 2, h / 2), poses.get(store.currentId));
    walkPlan = store.currentId;
    sunUi.hidden = false;
    showSunInputs();
    pushSun();
  } else {
    stopPlay();
    sunUi.hidden = true;
    if (walk) poses.set(walkPlan, walk.stop());
    walk = null;
    canvas3d.hidden = true;
    canvas.hidden = ui.hidden = zoomUi.hidden = compassUi.hidden = false;
    placeSite(false);
    showSunInputs();
    schedule();
  }
}
addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && walk && !store.readOnly && !(e.target instanceof HTMLInputElement)) setMode('2d');
});

// North arrow: drag to rotate, double-click to reset.
compassUi.innerHTML =
  '<svg viewBox="-24 -24 48 48"><circle r="22"/><g id="needle"><path d="M0 -12 L6 8 L0 4 L-6 8Z"/><text y="-15" text-anchor="middle">N</text></g></svg>';
const needle = compassUi.querySelector('#needle') as SVGGElement;
needle.setAttribute('transform', `rotate(${north()})`);
compassUi.title = 'North: drag to rotate, double-click to reset';
compassUi.addEventListener('pointerdown', (e) => {
  compassUi.setPointerCapture(e.pointerId);
  const rotate = (ev: PointerEvent) => {
    const r = compassUi.getBoundingClientRect();
    const deg = (Math.atan2(ev.clientX - r.left - r.width / 2, -(ev.clientY - r.top - r.height / 2)) * 180) / Math.PI;
    update({ north: normDeg(deg) });
  };
  rotate(e);
  const up = () => {
    compassUi.removeEventListener('pointermove', rotate);
    compassUi.removeEventListener('pointerup', up);
  };
  compassUi.addEventListener('pointermove', rotate);
  compassUi.addEventListener('pointerup', up);
});
compassUi.addEventListener('dblclick', () => update({ north: 0 }));
