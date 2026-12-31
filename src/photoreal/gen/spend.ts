/** Monthly spend cap. The ledger lives behind a tiny key-value interface so the Worker can use KV or a Durable Object. */
export interface KV {
  get(key: string): Promise<string | null>;
  put(key: string, value: string): Promise<void>;
}

export const monthKey = (d = new Date()) => `spend:${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;

export class Ledger {
  constructor(private kv: KV, private capUsd: number, private now: () => Date = () => new Date()) {}
  get cap() {
    return this.capUsd;
  }
  async spent(): Promise<number> {
    return Number((await this.kv.get(monthKey(this.now()))) ?? 0) || 0;
  }
  /** Reserves the amount if it fits under the cap; returns false (and records nothing) otherwise. */
  async reserve(usd: number): Promise<boolean> {
    const spent = await this.spent();
    if (spent + usd > this.capUsd + 1e-9) return false;
    await this.kv.put(monthKey(this.now()), String(spent + usd));
    return true;
  }
  /** Gives a reservation back when a job fails. */
  async refund(usd: number): Promise<void> {
    await this.kv.put(monthKey(this.now()), String(Math.max(0, (await this.spent()) - usd)));
  }
}
