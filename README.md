# Landscapr

Landscaping planner: a grid canvas now, drawing/shapes next, then a 360° walkthrough.

Live: https://mrjasonblackheart.github.io/Landscapr/ (redeploys on every push to `main`)

## Develop
`npm install`, then `npm run dev` / `npm test` / `npm run build`.

## Controls
- Pan: hold **Space** and drag.
- Zoom: trackpad pinch (zooms at the cursor). Two-finger scroll pans.
- Grid panel: unit and real-world size of one square.

## Architecture
Vite + TypeScript, Canvas 2D (no framework).
- `src/model/plan.ts`: serializable `Plan` (settings, `objects[]` for lines/shapes/labels) and `View`. World coordinates are meters, so changing grid scale never moves objects.
- `src/store/store.ts`: observable store; autosaves to localStorage (key `landscapr:doc`, versioned, migrate in `load()`).
- `src/canvas/`: `viewport.ts` (pure transforms/zoom/grid levels, tested), `grid.ts` (renderer), `input.ts` (pan/zoom events).
- To add a feature: add an object type to the model, draw it in a new `src/canvas/` renderer called from `main.ts`, add tool UI from the components below.

## Design system
- Tokens: `src/styles/tokens.css` (CSS variables for color, spacing, type, radius, shadow, motion). Change the look there only; canvas colors are read from these tokens.
- Components: `src/ui/components.ts` + `components.css`: `Panel`, `Field`, `NumberInput`, `Segmented`. Add new ones there using tokens only.