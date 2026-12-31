import type { Plan, Viewpoint } from '../model/plan';
import { getFile, putFile } from '../store/image';
import { loadPhoto } from '../store/photos';
import { toast } from '../ui/components';
import { gateway } from './gen/gateway';
import { repairSeam } from './gen/seam';
import { MAX_REFS, type GenRequest } from './gen/types';
import { previewPano } from './panos';

const rkey = (id: string) => `render:${id}`;
export const loadRender = (vpId: string) => getFile(rkey(vpId));


const promptKey = (project: string) => `landscapr:prompt:${project}`;
export const DEFAULT_PROMPT = 'Photorealistic landscaped garden, natural daylight';
export const getPrompt = (project: string) => localStorage.getItem(promptKey(project)) ?? '';
export const setPrompt = (project: string, t: string) => localStorage.setItem(promptKey(project), t);

/** One seed per project so every viewpoint is rendered with the same look. */
export function seedFor(project: string): number {
  let h = 2166136261;
  for (const c of project) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return h >>> 0;
}

/** Real-space photos for this viewpoint first, then other space photos, then inspiration, capped at the provider limit. */
export function orderPhotos(plan: Plan, vpId: string) {
  const all = plan.photos ?? [];
  const rank = (p: (typeof all)[number]) => (p.viewpointId === vpId ? 0 : p.kind === 'space' ? 1 : 2);
  return [...all].sort((a, b) => rank(a) - rank(b)).slice(0, MAX_REFS);
}

const running = new Set<string>();
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Builds the request for a viewpoint, shows the cost, and (once confirmed) runs the job to completion. */
export async function generateRender(plan: Plan, project: string, vp: Viewpoint, prompt: string): Promise<boolean> {
  if (running.has(vp.id)) return false;
  running.add(vp.id);
  try {
    const control = await (await fetch(await previewPano(plan, vp))).blob();
    const refs = (await Promise.all(orderPhotos(plan, vp.id).map((p) => loadPhoto(p.id)))).filter((b): b is Blob => !!b);
    let styleRef: Blob | undefined;
    for (const other of plan.viewpoints ?? []) if (other.id !== vp.id && !styleRef) styleRef = await loadRender(other.id);
    const req: GenRequest = { mode: 'generate', prompt: prompt.trim() || DEFAULT_PROMPT, control, references: refs, styleRef, seed: seedFor(project) };
    const [{ id: provider }] = await gateway.providers();
    const q = await gateway.quote(provider, req);
    if (q.spentUsd + q.usd > q.capUsd) {
      toast(`Monthly cap reached ($${q.spentUsd.toFixed(2)} of $${q.capUsd.toFixed(2)})`);
      return false;
    }
    if (!confirm(`Generate "${vp.name}"? Estimated cost $${q.usd.toFixed(2)} ($${q.spentUsd.toFixed(2)} of $${q.capUsd.toFixed(2)} used this month).`)) return false;
    toast(`Generating ${vp.name}…`);
    const id = await gateway.submit(provider, req);
    for (let i = 0; i < 200; i++) {
      await sleep(1500);
      const j = await gateway.poll(id);
      if (j.status === 'failed') throw new Error(j.error ?? 'Generation failed');
      if (j.status === 'done' && j.result) {
        await putFile(rkey(vp.id), await repairSeam(j.result));
        toast(`${vp.name} is ready`);
        return true;
      }
    }
    throw new Error('Timed out');
  } catch (e) {
    toast(e instanceof Error ? e.message : 'Generation failed');
    return false;
  } finally {
    running.delete(vp.id);
  }
}
