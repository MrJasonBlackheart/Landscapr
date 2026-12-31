import { Ledger } from './spend';
import type { GenRequest, Job, Provider, ProviderId } from './types';
import { MAX_REFS } from './types';

interface Entry {
  provider: Provider;
  ref: string;
  cost: number;
  job: Job;
}

/** Queues jobs on a provider, enforces the monthly cap, and refunds failures. Runs in the Worker, or in the browser with the mock provider. */
export class JobService {
  private jobs = new Map<string, Entry>();
  private n = 0;
  constructor(private providers: Provider[], private ledger: Ledger) {}

  list() {
    return this.providers.map((p) => p.id);
  }
  private find(id: ProviderId): Provider {
    const p = this.providers.find((x) => x.id === id);
    if (!p) throw new Error(`Unknown provider: ${id}`);
    return p;
  }
  private clean(req: GenRequest): GenRequest {
    return { ...req, references: req.references.slice(0, MAX_REFS) };
  }

  async quote(id: ProviderId, req: GenRequest) {
    return { usd: this.find(id).estimate(this.clean(req)), spentUsd: await this.ledger.spent(), capUsd: this.ledger.cap };
  }

  async submit(id: ProviderId, req: GenRequest): Promise<string> {
    const provider = this.find(id);
    const clean = this.clean(req);
    const cost = provider.estimate(clean);
    if (!(await this.ledger.reserve(cost))) throw new Error('Monthly spending cap reached');
    let ref: string;
    try {
      ref = await provider.start(clean);
    } catch (e) {
      await this.ledger.refund(cost);
      throw e;
    }
    const jobId = `job${++this.n}`;
    this.jobs.set(jobId, { provider, ref, cost, job: { id: jobId, status: 'queued', provider: id, costUsd: cost } });
    return jobId;
  }

  async poll(jobId: string): Promise<Job> {
    const e = this.jobs.get(jobId);
    if (!e) throw new Error('Unknown job');
    if (e.job.status === 'done' || e.job.status === 'failed') return e.job;
    const r = await e.provider.check(e.ref);
    e.job = { ...e.job, status: r.status, result: r.result, error: r.error };
    if (r.status === 'failed') await this.ledger.refund(e.cost);
    return e.job;
  }
}
