/**
 * The Plan is the single serializable document. World coordinates are always
 * METERS (canonical), so changing the grid unit/size never moves anything.
 * Steps 2-4 add entries to `objects` (lines, shapes, labels) and a 3D view
 * reads the same document.
 */
export type Unit = 'ft' | 'in' | 'm' | 'cm';

export const UNITS: Record<Unit, { label: string; meters: number }> = {
  ft: { label: 'Feet', meters: 0.3048 },
  in: { label: 'Inches', meters: 0.0254 },
  m: { label: 'Meters', meters: 1 },
  cm: { label: 'Centimeters', meters: 0.01 },
};

export interface PlanSettings {
  unit: Unit;
  /** Real-world size of one grid square, expressed in `unit`. */
  gridSize: number;
}

export interface Pt {
  x: number;
  y: number;
}

/** A straight segment between two grid-snapped points (meters). */
export interface LineObject {
  id: string;
  type: 'line';
  a: Pt;
  b: Pt;
  dashed: boolean;
  /** Locked lines can't be edited, moved or deleted. */
  locked: boolean;
  /** Lines drawn in one click-sequence share a chain; a closed chain is a shape with an area. */
  chain: string;
}

/** Step 3 adds shapes/labels to this union. */
export type PlanObject = LineObject;

export interface Plan {
  settings: PlanSettings;
  objects: PlanObject[];
}

/** Pan/zoom. screen = world * zoom + (x, y). zoom is pixels per meter. */
export interface View {
  x: number;
  y: number;
  zoom: number;
}

export const gridMeters = (s: PlanSettings): number => s.gridSize * UNITS[s.unit].meters;

export const defaultPlan = (): Plan => ({
  settings: { unit: 'ft', gridSize: 1 },
  objects: [],
});

/** 100% zoom: 24px per foot. Everything else is relative to this. */
export const DEFAULT_ZOOM = 24 / UNITS.ft.meters;

/** Origin is centered on the viewport on first load (set by main). */
export const defaultView = (): View => ({ x: 0, y: 0, zoom: DEFAULT_ZOOM });
