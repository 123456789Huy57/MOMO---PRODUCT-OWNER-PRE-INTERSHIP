import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { parseSpending } from '../../lib/ai/parse';

beforeEach(() => { vi.useFakeTimers(); vi.stubEnv('GEMINI_API_KEY', 'test'); });
afterEach(() => { vi.useRealTimers(); vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

it('Gemini has five seconds, then the rules read the sentence', async () => {
  vi.stubGlobal('fetch', (_: string, o: RequestInit) => new Promise((_ok, no) => { o.signal!.addEventListener('abort', () => no(Object.assign(new Error('aborted'), { name: 'AbortError' }))); }));
  let done: Awaited<ReturnType<typeof parseSpending>> | null = null;
  const p = parseSpending('phở 50').then((r) => { done = r; });
  await vi.advanceTimersByTimeAsync(4_999);
  expect(done).toBeNull();
  await vi.advanceTimersByTimeAsync(1);
  await p;
  expect(done).toMatchObject({ source: 'rules', fallbackReason: 'timeout', items: [{ amount: 50_000 }] });
});
