/// <reference lib="webworker" />
import { computeEquity, type EquityRequest } from './equity';

self.onmessage = (e: MessageEvent<{ id: number; req: EquityRequest }>) => {
  const { id, req } = e.data;
  try {
    const t0 = performance.now();
    const result = computeEquity(req);
    self.postMessage({ id, result, ms: performance.now() - t0 });
  } catch (err) {
    self.postMessage({ id, error: String(err) });
  }
};
