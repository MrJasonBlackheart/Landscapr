import type { GenRequest, JobStatus, Provider } from './types';

/** Stand-in provider with no network or cost: "renders" after a short delay by returning the control image. Used until real keys exist. */
export class MockProvider implements Provider {
  id = 'mock' as const;
  private jobs = new Map<string, { at: number; req: GenRequest }>();
  constructor(private delayMs = 2500, private fail = false) {}
  estimate(req: GenRequest) {
    return (req.mode === 'edit' ? 0.04 : 0.1) + (req.upscale ? 0.05 : 0);
  }
  async start(req: GenRequest) {
    const ref = `m${this.jobs.size + 1}`;
    this.jobs.set(ref, { at: Date.now(), req });
    return ref;
  }
  async check(ref: string): Promise<{ status: JobStatus; result?: Blob; error?: string }> {
    const j = this.jobs.get(ref);
    if (!j) return { status: 'failed', error: 'Unknown job' };
    if (this.fail) return { status: 'failed', error: 'Mock failure' };
    const age = Date.now() - j.at;
    if (age < this.delayMs / 2) return { status: 'queued' };
    if (age < this.delayMs) return { status: 'running' };
    return { status: 'done', result: j.req.base ?? j.req.control };
  }
}
