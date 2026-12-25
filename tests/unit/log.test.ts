import { afterEach, expect, it, vi } from 'vitest';
import { route } from '../../lib/api/route';
import { call } from '../next-stub';

afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); });

it('an unexpected error gives a plain sentence to the user and a line without secrets to the log', async () => {
  vi.stubEnv('APP_LOG', 'on');
  const lines: string[] = [];
  vi.spyOn(console, 'error').mockImplementation((x) => { lines.push(String(x)); });
  const boom = route('payments', async () => { throw Object.assign(new Error('connect postgresql://me:pw@host/db failed for 45000 "phở 50"'), { name: 'NeonDbError', code: '57P01' }); });
  const r = await call(boom, { amount: 45_000, text: 'phở 50' }, { headers: { 'x-real-ip': '203.0.113.7' } });
  expect(r.status).toBe(500);
  expect(r.json).toEqual({ error: 'Máy chủ đang gặp lỗi. Bạn thử lại sau ít phút nhé.', code: 'server_error', requestId: r.headers.get('x-request-id') });
  expect(lines).toHaveLength(1);
  expect(JSON.parse(lines[0])).toMatchObject({ level: 'error', event: 'request', route: 'payments', status: 500, kind: 'NeonDbError 57P01', dbCalls: 0 });
  expect(lines[0]).not.toMatch(/postgresql|45000|phở|203\.0\.113/);
});
