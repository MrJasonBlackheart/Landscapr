/** Provider-agnostic generation contract. Shared by the browser client and the Cloudflare Worker. */
export type ProviderId = 'blockade' | 'fal' | 'mock';

export interface GenRequest {
  /** 'generate' makes a new panorama; 'edit' tweaks `base`, optionally only inside `region` (equirect, 0-1). */
  mode: 'generate' | 'edit';
  prompt: string;
  /** Low-res equirect render of the plan: depth/soft-line control image. */
  control: Blob;
  /** Real-space and inspiration photos, at most MAX_REFS. */
  references: Blob[];
  /** Already-rendered viewpoint, used to keep style consistent. */
  styleRef?: Blob;
  base?: Blob;
  region?: { x: number; y: number; w: number; h: number };
  /** Same seed per project keeps viewpoints visually related. */
  seed: number;
  upscale?: boolean;
}

export const MAX_REFS = 10;

export type JobStatus = 'queued' | 'running' | 'done' | 'failed';
export interface Job {
  id: string;
  status: JobStatus;
  provider: ProviderId;
  costUsd: number;
  error?: string;
  result?: Blob;
}

export interface Provider {
  id: ProviderId;
  /** Estimated price in USD for this request; shown to the user before they confirm. */
  estimate(req: GenRequest): number;
  /** Starts an async job and returns the provider's own job reference. */
  start(req: GenRequest): Promise<string>;
  check(ref: string): Promise<{ status: JobStatus; result?: Blob; error?: string }>;
}

/** Where a client talks to the generation service: in-browser mock, or the Worker over HTTP. */
export interface Gateway {
  providers(): Promise<{ id: ProviderId; label: string }[]>;
  quote(provider: ProviderId, req: GenRequest): Promise<{ usd: number; spentUsd: number; capUsd: number }>;
  submit(provider: ProviderId, req: GenRequest): Promise<string>;
  poll(id: string): Promise<Job>;
}
