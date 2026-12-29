import { defaultPlan, defaultView, type Plan, type View } from '../model/plan';

const KEY = 'landscapr:doc';
const VERSION = 1;

export interface Doc {
  plan: Plan;
  view: View;
  /** True when no saved view existed (caller should center the origin). */
  freshView: boolean;
}

type Listener = () => void;

/** Minimal observable store holding the document and the viewport. */
export class Store {
  plan: Plan;
  view: View;
  freshView: boolean;
  private listeners = new Set<Listener>();
  private saveTimer: number | undefined;

  constructor() {
    const doc = load();
    this.plan = doc.plan;
    this.view = doc.view;
    this.freshView = doc.freshView;
    addEventListener('pagehide', () => this.flush());
  }

  subscribe(fn: Listener): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  setPlan(plan: Plan): void {
    this.plan = plan;
    this.changed();
  }

  setView(view: View): void {
    this.view = view;
    this.changed();
  }

  private changed(): void {
    this.listeners.forEach((l) => l());
    clearTimeout(this.saveTimer);
    this.saveTimer = window.setTimeout(() => this.flush(), 300);
  }

  flush(): void {
    clearTimeout(this.saveTimer);
    try {
      localStorage.setItem(KEY, JSON.stringify({ version: VERSION, plan: this.plan, view: this.view }));
    } catch {
      /* storage full or unavailable: keep working in memory */
    }
  }
}

function load(): Doc {
  const fresh: Doc = { plan: defaultPlan(), view: defaultView(), freshView: true };
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return fresh;
    const d = JSON.parse(raw);
    // Future schema changes: migrate by d.version here.
    if (d.version !== VERSION) return fresh;
    return { plan: { ...defaultPlan(), ...d.plan }, view: { ...defaultView(), ...d.view }, freshView: false };
  } catch {
    return fresh;
  }
}
