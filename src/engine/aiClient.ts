import AIWorker from './ai.worker?worker&inline';
import { handleAIRequest } from './ai';
import type { AIRequest } from './ai';

type Pending = { resolve: (v: unknown) => void; reject: (e: unknown) => void; req: AIRequest };

let worker: Worker | null = null;
let nextId = 1;
const pending = new Map<number, Pending>();

function ensureWorker(): Worker | null {
  if (worker) return worker;
  try {
    const w = new AIWorker();
    worker = w;
    w.onmessage = (e: MessageEvent<{ id: number; result?: unknown; error?: string }>) => {
      const p = pending.get(e.data.id);
      if (!p) return;
      pending.delete(e.data.id);
      if (e.data.error) p.reject(new Error(e.data.error));
      else p.resolve(e.data.result);
    };
    w.onerror = () => {
      // fall back to the main thread for anything in flight
      const inflight = [...pending.values()];
      pending.clear();
      worker?.terminate();
      worker = null;
      for (const p of inflight) {
        try {
          p.resolve(handleAIRequest(p.req));
        } catch (err) {
          p.reject(err);
        }
      }
    };
  } catch {
    worker = null;
  }
  return worker;
}

/** Ask the AI (running in a Web Worker) for a decision. */
export function askAI<T>(req: AIRequest): Promise<T> {
  const w = ensureWorker();
  if (!w) return Promise.resolve(handleAIRequest(req) as T);
  return new Promise<T>((resolve, reject) => {
    const id = nextId++;
    pending.set(id, { resolve: resolve as (v: unknown) => void, reject, req });
    w.postMessage({ id, req });
  });
}

export function disposeAI() {
  worker?.terminate();
  worker = null;
  pending.clear();
}
