import { defaultPlan, defaultView, type Plan, type Pt, type View } from '../model/plan';

export type Tool = 'select' | 'line' | 'place' | 'calibrate' | 'measure' | 'bgmove';

/** Transient editor state (not saved). */
export interface EditorState {
  tool: Tool;
  /** Preset id being placed (tool === 'place'). */
  placing: string | null;
  /** Calibrate tool: clicked points on the photo (world meters, not snapped). */
  calibration: Pt[];
  selectedIds: string[];
  /** Select tool: bounding-box drag in world meters. */
  marquee: { a: Pt; b: Pt } | null;
  /** Line tool: chain being drawn. */
  draft: { chain: string; first: Pt; last: Pt; count: number } | null;
  /** Snapped pointer position in world meters, for previews. */
  hover: Pt | null;
}

const LEGACY_KEY = 'landscapr:doc';
const INDEX_KEY = 'landscapr:projects';
const planKey = (id: string) => `landscapr:p:${id}`;
const VERSION = 1;

export interface ProjectMeta {
  id: string;
  name: string;
}

type Listener = () => void;

const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

/** Minimal observable store holding the open project, the viewport and the list of saved projects. */
export class Store {
  plan: Plan;
  view: View = defaultView();
  /** Every project opens at 100% zoom with the origin centered (the caller centers it). */
  freshView = true;
  projects: ProjectMeta[];
  currentId: string;
  editor: EditorState = emptyEditor();
  /** A shared plan opened for viewing only: nothing is saved. */
  readOnly = false;
  private viewName = '';
  private undoStack: Plan[] = [];
  private redoStack: Plan[] = [];
  private lastEdit = 0;
  private gesture = false;
  private gestureLogged = false;
  private listeners = new Set<Listener>();
  private saveTimer: number | undefined;

  constructor() {
    const idx = loadIndex();
    this.projects = idx.list;
    this.currentId = idx.current;
    this.plan = loadPlan(this.currentId);
    addEventListener('pagehide', () => this.flush());
    addEventListener('beforeunload', () => this.flush());
    document.addEventListener('visibilitychange', () => document.hidden && this.flush());
    setInterval(() => this.dirty && this.flush(), 30000);
    // A pointer drag is one undo step; other edits within half a second (typing, nudging) merge.
    addEventListener('pointerdown', () => ((this.gesture = true), (this.gestureLogged = false)), true);
    addEventListener('pointerup', () => (this.gesture = false), true);
    addEventListener('pointercancel', () => (this.gesture = false), true);
  }

  get name(): string {
    if (this.readOnly) return this.viewName;
    return this.projects.find((p) => p.id === this.currentId)?.name ?? '';
  }

  subscribe(fn: Listener): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  setPlan(plan: Plan): void {
    if (this.readOnly) return;
    if (plan.objects !== this.plan.objects || plan.settings !== this.plan.settings || plan.background !== this.plan.background ||
      plan.viewpoints !== this.plan.viewpoints || plan.photos !== this.plan.photos) {
      const now = Date.now();
      const log = this.gesture ? !this.gestureLogged : now - this.lastEdit > 500;
      if (log) {
        this.undoStack.push(this.plan);
        this.redoStack = [];
      }
      if (this.gesture) this.gestureLogged = true;
      this.lastEdit = now;
    }
    this.plan = plan;
    this.changed();
  }

  undo(): void {
    this.step(this.undoStack, this.redoStack);
  }

  redo(): void {
    this.step(this.redoStack, this.undoStack);
  }

  private step(from: Plan[], to: Plan[]): void {
    const prev = from.pop();
    if (!prev || this.readOnly) return;
    to.push(this.plan);
    this.plan = prev;
    this.lastEdit = 0;
    const live = new Set(prev.objects.map((o) => o.id));
    this.editor = { ...this.editor, selectedIds: this.editor.selectedIds.filter((id) => live.has(id)), draft: null, marquee: null };
    this.changed();
  }

  private resetHistory(): void {
    this.undoStack = [];
    this.redoStack = [];
  }

  setView(view: View): void {
    this.view = view;
    this.changed();
  }

  setEditor(patch: Partial<EditorState>): void {
    this.editor = { ...this.editor, ...patch };
    this.listeners.forEach((l) => l());
  }

  open(id: string): void {
    if ((id === this.currentId && !this.readOnly) || !this.projects.some((p) => p.id === id)) return;
    this.flush();
    this.show(id);
  }

  create(name: string, plan: Plan = defaultPlan()): void {
    this.flush();
    this.readOnly = false;
    const id = uid();
    this.projects = [...this.projects, { id, name }];
    savePlan(id, plan);
    this.show(id);
  }

  /** Opens a plan for viewing without saving it anywhere. */
  openShared(name: string, plan: Plan): void {
    this.readOnly = true;
    this.currentId = '';
    this.plan = plan;
    this.view = defaultView();
    this.freshView = true;
    this.viewName = name;
    this.resetHistory();
    this.listeners.forEach((l) => l());
  }

  /** Turns the plan being viewed into a saved, editable project. */
  keepCopy(): void {
    this.create(this.viewName, this.plan);
  }

  duplicate(): void {
    this.create(`${this.name} copy`, structuredClone(this.plan));
  }

  rename(name: string): void {
    this.projects = this.projects.map((p) => (p.id === this.currentId ? { ...p, name } : p));
    this.saveIndex();
    this.listeners.forEach((l) => l());
  }

  /** Deletes the open project; always leaves at least one project. */
  remove(): void {
    clearTimeout(this.saveTimer);
    localStorage.removeItem(planKey(this.currentId));
    this.projects = this.projects.filter((p) => p.id !== this.currentId);
    if (!this.projects.length) {
      const id = uid();
      this.projects = [{ id, name: 'My yard' }];
      savePlan(id, defaultPlan());
    }
    this.show(this.projects[0].id);
  }

  private show(id: string): void {
    this.readOnly = false;
    this.currentId = id;
    this.plan = loadPlan(id);
    this.resetHistory();
    this.view = defaultView();
    this.freshView = true;
    this.editor = emptyEditor();
    this.saveIndex();
    this.listeners.forEach((l) => l());
  }

  private dirty = false;

  private changed(): void {
    this.listeners.forEach((l) => l());
    clearTimeout(this.saveTimer);
    this.dirty = true;
    this.saveTimer = window.setTimeout(() => this.flush(), 300);
  }

  flush(): void {
    clearTimeout(this.saveTimer);
    this.dirty = false;
    if (this.readOnly) return;
    savePlan(this.currentId, this.plan);
  }

  private saveIndex(): void {
    if (this.readOnly) return;
    try {
      localStorage.setItem(INDEX_KEY, JSON.stringify({ current: this.currentId, list: this.projects }));
    } catch {
      /* storage unavailable: keep working in memory */
    }
  }
}

function emptyEditor(): EditorState {
  return { tool: 'select', placing: null, calibration: [], selectedIds: [], marquee: null, draft: null, hover: null };
}

function savePlan(id: string, plan: Plan): void {
  try {
    localStorage.setItem(planKey(id), JSON.stringify({ version: VERSION, plan }));
  } catch {
    /* storage full or unavailable: keep working in memory */
  }
}

function loadPlan(id: string): Plan {
  try {
    const raw = localStorage.getItem(planKey(id));
    if (!raw) return defaultPlan();
    const d = JSON.parse(raw);
    // Future schema changes: migrate by d.version here.
    if (d.version !== VERSION) return defaultPlan();
    const plan: Plan = { ...defaultPlan(), ...d.plan };
    // Per-object locking was retired in favor of the single snap-to-grid lock.
    plan.objects = plan.objects.map((o) => ({ ...o, locked: false }));
    return plan;
  } catch {
    return defaultPlan();
  }
}

function loadIndex(): { current: string; list: ProjectMeta[] } {
  try {
    const d = JSON.parse(localStorage.getItem(INDEX_KEY) ?? 'null');
    if (d?.list?.length) {
      const current = d.list.some((p: ProjectMeta) => p.id === d.current) ? d.current : d.list[0].id;
      return { current, list: d.list };
    }
  } catch {
    /* fall through to a fresh index */
  }
  // First run with projects: adopt the single pre-projects document, if any.
  const id = uid();
  const legacy = localStorage.getItem(LEGACY_KEY);
  if (legacy) {
    try {
      localStorage.setItem(planKey(id), legacy);
    } catch {
      /* ignore */
    }
  }
  const idx = { current: id, list: [{ id, name: 'My yard' }] };
  try {
    localStorage.setItem(INDEX_KEY, JSON.stringify(idx));
  } catch {
    /* ignore */
  }
  return idx;
}
