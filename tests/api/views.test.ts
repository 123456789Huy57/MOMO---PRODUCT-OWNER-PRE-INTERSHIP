import { afterEach, beforeAll, beforeEach, expect, it } from 'vitest';
import { loadCtx } from '@/lib/data';
import { getDb } from '@/lib/db/client';
import { overview } from '@/lib/views';
import { call, jar, settle } from '../next-stub';
import * as clock from '@/app/api/demo/clock/route';
import * as explain from '@/app/api/allowance/explain/route';
import * as payments from '@/app/api/payments/route';
import * as setup from '@/app/api/setup/route';

beforeAll(async () => { process.env.PGLITE_DIR = 'memory'; await getDb(); });
beforeEach(() => { jar.clear(); jar.set('uid', 'trang'); });
afterEach(settle);
const go = (action: string) => call(clock.POST, { action });

it.each([['2026-11-15T18:59:00+07:00', false], ['2026-11-15T19:00:00+07:00', true], ['2026-11-15T23:59:00+07:00', true], ['2026-11-14T19:00:00+07:00', false]])('the Sunday question at %s: %s', async (at, shown) => {
  const ctx = await loadCtx(), now = new Date(at);
  expect(overview({ ...ctx, now, today: at.slice(0, 10) }).sundayPrompt).toBe(shown);
});

it('"Vì sao" lists this month only', async () => {
  await go('next-month'); await call(setup.POST, { from: 'previous', consent: true });
  await call(payments.POST, { amount: 45_000 });
  await go('next-day');
  expect((await call<{ viaMomo: number; added: number; S: number }>(explain.GET)).json).toMatchObject({ viaMomo: 45_000, added: 0, S: 45_000 });
});
