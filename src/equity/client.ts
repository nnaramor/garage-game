import type { EquityRequest, EquityResult } from './equity';

/** Runs equity calculations in a Web Worker so the UI never stalls. */
export class EquityClient {
  private worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
  private nextId = 1;
  private pending = new Map<number, { resolve: (r: EquityResult & { ms: number }) => void; reject: (e: Error) => void }>();

  constructor() {
    this.worker.onmessage = (e) => {
      const { id, result, ms, error } = e.data;
      const p = this.pending.get(id);
      if (!p) return;
      this.pending.delete(id);
      if (error) p.reject(new Error(error));
      else p.resolve({ ...result, ms });
    };
  }

  run(req: EquityRequest): Promise<EquityResult & { ms: number }> {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.worker.postMessage({ id, req });
    });
  }
}
