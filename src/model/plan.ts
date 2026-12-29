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

/** Reserved for Steps 2-3: each object has a discriminating `type`. */
export interface PlanObject {
  id: string;
  type: string;
}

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

/** Start with 1 ft squares at ~24px, origin near the viewport center (set on first load). */
export const defaultView = (): View => ({ x: 0, y: 0, zoom: 24 / UNITS.ft.meters });
