import type { Plan, Viewpoint } from '../model/plan';

/** Panoramas by viewpoint, kept for the session. Today they are low-res previews rendered from the plan; AI renders will replace them. */
const cache = new Map<string, { sig: string; url: string }>();
let queue: Promise<unknown> = Promise.resolve();

/** Changes when anything that affects the view from this viewpoint changes. */
export const panoSignature = (plan: Plan, v: Viewpoint): string => JSON.stringify([plan.objects, v.x, v.y, v.eye]);

export function cachedPano(plan: Plan, v: Viewpoint): string | undefined {
  const hit = cache.get(v.id);
  return hit && hit.sig === panoSignature(plan, v) ? hit.url : undefined;
}

/** Renders (or reuses) the preview panorama for a viewpoint. Renders run one at a time. */
export function previewPano(plan: Plan, v: Viewpoint): Promise<string> {
  const have = cachedPano(plan, v);
  if (have) return Promise.resolve(have);
  const run = queue.then(async () => {
    const again = cachedPano(plan, v);
    if (again) return again;
    const { startWalk } = await import('../view3d/walk');
    const walk = startWalk(document.createElement('canvas'), plan, { x: v.x, y: v.y });
    try {
      const blob = await walk.capture({ x: v.x, y: v.y }, v.eye, 2048);
      const old = cache.get(v.id);
      if (old) URL.revokeObjectURL(old.url);
      const url = URL.createObjectURL(blob);
      cache.set(v.id, { sig: panoSignature(plan, v), url });
      return url;
    } finally {
      walk.stop();
    }
  });
  queue = run.catch(() => undefined);
  return run;
}
