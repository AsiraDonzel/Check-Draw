import { handleAIRequest } from './ai';
import type { AIRequest } from './ai';

self.onmessage = (e: MessageEvent<{ id: number; req: AIRequest }>) => {
  const { id, req } = e.data;
  try {
    const result = handleAIRequest(req);
    (self as unknown as Worker).postMessage({ id, result });
  } catch (err) {
    (self as unknown as Worker).postMessage({ id, error: String(err) });
  }
};
