# Landscapr

Landscaping planner: a grid canvas now, drawing/shapes next, then a 360° walkthrough.

Live: https://mrjasonblackheart.github.io/Landscapr/ (redeploys on every push to `main`)

## Develop
`npm install`, then `npm run dev` / `npm test` / `npm run build`.

## Controls
- Pan: hold **Space** and drag.
- Zoom: trackpad pinch (zooms at the cursor) or the bottom slider (log scale, middle = 100%). Two-finger scroll pans.
- Grid panel: unit and real-world size of one square.
- Tools (`V` select, `L` line): lines snap to the grid and show lengths. Click points to chain segments; click the last point or press Esc to finish; clicking the first point closes a shape and shows its area. Select a line to switch solid/dashed, lock it, or delete it (Delete key). Drag a selected line's end to reshape (shared corners move together). Locked lines can't be edited, reshaped or deleted.
- **Cmd+C / Cmd+V** copies and pastes the selection (each paste is offset and selected).
- **Cmd+X** (Ctrl+X) deletes the selection, like Delete.
- Drag a box (or Shift-click) to select several lines/shapes and edit, move or delete them together.
- Shapes panel: pick a preset (rectangle, circle, bed, lawn, patio, deck, path, tree, shrub, pond), click the canvas to place it. Select it to rename (double-click also works), change surface, type exact width/height, drag handles to resize, drag to move. Everything snaps to the grid.
- Photo panel (hidden for now; set `SHOW_PHOTO_PANEL = true` in `src/main.ts` to restore): add an aerial/site photo to trace over, set opacity, move it, and **Set scale** (click two points, enter the real distance). Photo is stored in IndexedDB.

## Architecture
Vite + TypeScript, Canvas 2D (no framework).
- `src/model/plan.ts`: serializable `Plan` (settings, `objects[]` for lines/shapes/labels) and `View`. World coordinates are meters, so changing grid scale never moves objects.
- `src/store/store.ts`: observable store; autosaves to localStorage (key `landscapr:doc`, versioned, migrate in `load()`).
- `src/canvas/`: `viewport.ts` (pure transforms/zoom/grid levels, tested), `grid.ts` (renderer), `input.ts` (pan/zoom events).
- To add a feature: add an object type to the model, draw it in a new `src/canvas/` renderer called from `main.ts`, add tool UI from the components below.

## Design system
- Tokens: `src/styles/tokens.css` (CSS variables for color, spacing, type, radius, shadow, motion). Change the look there only; canvas colors are read from these tokens.
- Components: `src/ui/components.ts` + `components.css`: `Panel`, `Field`, `NumberInput`, `Segmented`, `Slider`, `Button`, `Toggle`, `Select`, `TextInput`, `PaletteButton`. Surface fill colors are `--surface-*` tokens. Add new ones there using tokens only.
## Projects and sharing
- Projects are saved automatically in this browser; switch, create, rename or delete them in the Project panel.
- **Copy share link** puts a snapshot of the project in the URL; opening it adds a copy to the recipient's projects. It is not live collaboration (that needs a backend).
- The padlock next to the tools toggles snap-to-grid; unlocked = free-form drawing (line ends still join existing ends).

## 3D walkthrough

The **2D / 3D** toggle (top center) switches between planning and a first-person walkthrough of the current plan.

- **Move:** `W A S D` or arrow keys (hold `Shift` to run); two-finger scroll also moves. **Look:** click and drag. **Zoom:** trackpad pinch (changes field of view).
- **Exit:** `Esc` or the toggle. The scene is a snapshot taken when you enter 3D.
- Each shape has an editable **3D height** (depth for water) in the Selection panel; the **House** preset adds a building.
- Surfaces use procedural textures (`src/view3d/textures.ts`); trees and shrubs are generated plants. Scene code is in `src/view3d/walk.ts` and is lazy-loaded, so 2D stays light.
- Share links include heights, so the walkthrough works for recipients.

### Sun path

The Sun panel (bottom of 3D) takes latitude, longitude and a date; **Play** animates the sun across that day and the slider scrubs any time. Light, shadows and sky follow the sun, and the day's arc is drawn in the sky. The **north arrow** (bottom right of 2D) shows which way true north points on your plan: drag it to rotate, double-click to reset, or type degrees in the Grid panel's North field; the sun follows it. Type an address and press **Find** to fill in latitude/longitude (OpenStreetMap Nominatim); sunrise and sunset for the date are shown under the fields. In 2D, the Sun panel's **Sun hours** toggle shows the same site and playback controls as 3D (hidden when off; the overlay always covers the whole day) and overlays a shade map of the day's direct sun (full sun 6h+, part sun 4–6h, part shade 2–4h, shade <2h); the colors show the day's total, areas in shadow at the selected time are dimmed, so Play or the slider moves the shadows across the plan (all dim at night); hover for the hours at a spot. **Light map** is a separate, static heat map of the day's direct sun, from cold (none) to yellow (the sunniest spot on the plan, labeled under the bar), for finding where the most sun lands. The map covers only ground within about 2 m of an object. Objects at least ~0.5 m tall (house, trees, walls, fences) cast shade; beds, paving and lawn don't (`src/shade.ts`). Clock times use your browser's time zone. Settings are saved per project and travel in share links. Math is in `src/sun.ts`.

### Ground

Label a shape "ground" to make it a base layer: it is drawn under every other shape, selected last, flat in 3D and casts no shade. Pick a texture in the Surface dropdown, or (while Surface is Plain) add a word to the label: `rock`, `brick`, `flagstone` or `grass` (plain "ground" is soil). Logic is `isGround`/`surfaceOf` in `src/model/plan.ts`; textures are in `src/view3d/textures.ts`.

### Label → 3D model

In 3D, a shape whose label contains a known word (e.g. "greenhouse", "bbq", "oak") is replaced by a model fitted to its footprint. Unrecognized labels keep the generated shape. The library lives in `src/view3d/models.ts` (`MODELS`): add an entry with keywords, natural size and a builder (primitives today; a loaded glTF would also work). Models keep their proportions unless you type a 3D height.

## Poly Haven assets (CC0)

- Rock, brick, flagstone and turf surfaces use 512px photo textures from [Poly Haven](https://polyhaven.com) bundled in `src/assets/textures/` (procedural versions show until they load).
- A shape label that no built-in model claims is matched against the Poly Haven model catalog (`src/view3d/polyhaven.ts`). The match (name contains the label's words, under 60k polys) is fetched on demand at 1k, cached by the browser, and replaces the shape in 3D. Ground, bed, water and planting surfaces are skipped; offline or no match keeps the normal shape. Light map mode draws shape outlines only, with no labels, so the heat map reads clearly.

### Planters, tile size, monthly sun
- Beds and shapes labeled "planter", "raised bed", "garden box" use the Poly Haven `planter_box_01` model in 3D (tiled along the long side).
- Rock and brick textures tile at half size.
- With Light map on, clicking the plan shows average direct-sun hours per day for each month at that spot (Esc closes).
- Lines with a 3D height get a Texture dropdown (Plain, Bush, Ivy, Wood, Brick, Rock, Flagstone, Siding) applied in 3D.
- Bed vegetables are built from textured leaf blades (lettuce, kale, cabbage, pepper, tomato) in src/view3d/plants.ts.
- Shapes have **Raised** (height of the underside in 3D) and **Layer** (stacking order; a higher layer sits on top of the lower-layer shapes it overlaps). Surface **Roof** is a flat slab raised 8 ft by default; roofs and the **Pergola** palette shape shade what is beneath them in the sun overlays.

## Saving and sharing

Plans autosave in the browser. The Project panel has **Open** (pick a saved plan), **Save**, **Save as**, **+** (new plan), a share icon (copies a link that opens as an editable copy) and a trash icon (delete). Links hold the whole plan in the URL (no backend), so large plans make long links and background photos are not included. Icon-only buttons use `IconButton` in `src/ui/components.ts`.

## Doors, windows and gates

Click **Door**, **Window** or **Gate** in Objects, then click a house edge (rectangles) or a line. The opening snaps to the host and stays on it when the host moves, rotates or resizes; drag it to slide along the edge. Select it to edit width, height, sill (windows), swing and hinge. In 3D, hosts with openings become real cut-outs: hollow walls for rectangles, cut walls for solid lines. Openings are `type: 'opening'` objects referencing their host (`src/model/plan.ts`, `src/view3d/openings.ts`).

## Undo, nudging

Cmd+Z undoes and Shift+Cmd+Z redoes, without limit per open plan; a drag is one step and edits within half a second merge. Arrow keys nudge the selection by one snap step (Shift: 10x; a tenth of a grid square when snap is off). Doors, windows and gates are always drawn closed.

## Auto object library

Label a shape with anything the app has no built-in model for (e.g. "trash can", "bbq") and 3D looks it up in Poly Haven's CC0 catalog (names, tags and common synonyms), downloads the best match and swaps it in, scaled to the shape and turned to lie along its long side. Matches are saved in your browser's object library (`landscapr.library.v1`) so later uses are instant; a small spinner shows while models load, and no match or offline keeps the plain extruded shape. Code: `src/view3d/polyhaven.ts`.

## Rotating shapes

Select a shape and drag the round handle above it (hold Shift for 15° steps), or type an angle in Rotation (°). The angle (`rot`, degrees clockwise) is saved with the plan and applies to hit-testing, shadows, the Light map and the 3D walkthrough.

Option (Alt)+click selects the object beneath the topmost one at that point; repeat to cycle down the stack and wrap.

## Trace image

Sidebar **Trace image**: upload an aerial, site photo or plan image and it renders under the grid in 2D only (never in 3D). Show/hide, opacity, rotate, Lock (prevents moving, rotating and re-scaling), Move.
- **Set scale**: click two points on the image a known distance apart, enter the real distance, Apply. The image rescales about the first point so it matches the grid; the panel shows how wide the image now is. Re-run any time.
- **Measure**: click two points to read the distance (use it to sanity-check a calibrated image).
- The image is stored in IndexedDB per project (`background:<projectId>`); position, scale, rotation, opacity and visibility live in the plan. Share links never include the image (it can be large), so a shared view has the plan without the trace.

## Plants

Sidebar **Plants** (collapsible): search plus filters for type, sun, water, height, bloom month, edible, native only, and "My zone only". Expand a plant for details, **Show where it fits** (overlays the yard: solid green = sun hours inside its range, light = within an hour) or **Place in plan** (an ellipse sized to its spread, shown in 2D and 3D).
In Map mode, clicking a spot shows "Top plants here" (growing-season average sun, zone and region) and **See all**, which opens the panel pre-filtered to that spot.
- Climate: hardiness zone and average frost dates come from 10 years of daily lows (Open-Meteo archive), cached per ~10 km in localStorage; offline falls back to a latitude estimate marked "approx.". Region comes from OpenStreetMap Nominatim reverse lookup (US only).
- Limits: the plant list (`src/plants/data.ts`, ~80 plants) is hand-curated and approximate; zones are computed, not from the official USDA map; "native" is region-level (8 US regions), not species-exact; the "fits" overlay uses the selected date's sun, the popup uses the growing-season average.
- Licensing: Open-Meteo's free API is non-commercial (a paid plan or another source is needed when selling); Nominatim requires light use and attribution.
