# Photoreal viewpoints and AI chat

## Built (no backend needed)
- **Viewpoints**: placed on the plan (`Plan.viewpoints`), travel in share links.
- **Photos**: "My space" / "Inspiration", downscaled and kept in IndexedDB on the device (`Plan.photos` holds references only; stripped from share links for privacy).
- **360° viewer**: renders the low-res 3D scene to an equirect panorama per viewpoint (`src/photoreal/panos.ts`); drag to look, jump between viewpoints. This render is also the conditioning image for the AI.
- **Assistant chat**: `src/photoreal/ops.ts` defines a small validated op set (add / update / move / remove). Every chat edit is one undo step. History is stored per project locally, not in the plan. Today a rule-based parser produces the ops; the AI will produce the same JSON via `Responder` in `chat.ts`.

## Generation pipeline (built, runs on a mock provider)
`src/photoreal/gen/`: provider-agnostic `Provider` interface (`estimate`, `start`, `check`), `JobService` (async queue, monthly cap via `Ledger`, refunds failures, trims references to 10), `MockProvider`, seam check/repair (`seam.ts`), and two gateways: in-browser mock (default) and HTTP to the Worker (set `VITE_WORKER_URL` at build). The client (`renders.ts`) builds the request (low-res equirect control, ordered photos, one seed per project, another viewpoint's render as style reference), shows the cost and monthly usage before confirming, polls, repairs the seam, and stores the render in IndexedDB; the viewer prefers the render.

Providers (Worker adapters still to write): **Blockade Skybox Model 4** primary (control image, regional edit), **fal.ai FLUX 3.1** fallback (up to 10 refs, edit endpoint). Gemini/OpenAI possible later adapters.

Worker REST contract (matches `httpGateway`): `GET /providers`, `POST /quote`, `POST /jobs` (multipart: `meta` JSON, `control`, `reference`*, `styleRef`, `base`), `GET /jobs/:id`, `GET /jobs/:id/result`.

## Still to build (needs accounts)
- **Cloudflare Worker** proxy holding the AI key, enforcing a monthly USD cap, showing a cost estimate before each generation; **R2** for photos and renders behind the `src/store/image.ts` interface. Provider-agnostic request: `{conditioning equirect, photos, prompt, seed}` → equirect image.
- **Provider**: default Google Gemini image model (multi-image input, about $0.04/image). Alternatives: Blockade Skybox, FLUX Kontext via fal.ai, gpt-image-1.
- **Consistency**: reuse prior renders and seeds as style references; blend the seam client-side by shifting 180° and inpainting.
- **Failure UX**: loading state per viewpoint, retry, fall back to the preview render.

## Needed from the user
Cloudflare account + API token (Workers and R2 edit), Google AI Studio key (stored as a Worker secret, never committed), and a monthly cap in USD.
