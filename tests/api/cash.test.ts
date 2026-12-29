import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { getDb } from '@/lib/db/client';
import { addDays, computeDay, type Plan, type Transaction, type WeeklyEstimate } from '@/lib/engine';
import { call, jar, settle } from '../next-stub';
import * as clock from '@/app/api/demo/clock/route';
import * as estimates from '@/app/api/estimates/route';
import * as explain from '@/app/api/allowance/explain/route';
import * as inputs from '@/app/api/allowance/inputs/route';
import * as quick from '@/app/api/transactions/quick-add/route';
import * as state from '@/app/api/state/route';

beforeAll(async () => { process.env.PGLITE_DIR = 'memory'; await getDb(); });
beforeEach(() => { jar.clear(); jar.set('uid', 'trang'); });
afterEach(settle);

interface Card { allowance: number; remaining: number; E: number; S: number; cover: number }
interface Explain extends Card { viaMomo: number; added: number; estimated: number; estimate: { weekly: number } | null }
interface Inputs { today: string; plan: Plan; txs: Transaction[]; estimates: WeeklyEstimate[] }
const go = (action: string) => call(clock.POST, { action });
const card = async () => (await call<{ card: Card }>(state.GET)).json.card;
const why = async () => (await call<Explain>(explain.GET)).json;

describe('BR11 through the API', () => {
  it('Monday shows the amount the Sunday sheet announced, and the explanation adds up', async () => {
    await go('sunday-evening'); // 15 November
    const x = (await call<Inputs>(inputs.GET)).json;
    const told = computeDay(x.plan, x.txs, [...x.estimates, { answeredOn: x.today, range: '200to500' }], addDays(x.today, 1)).allowance;
    await call(estimates.POST, { range: '200to500' });
    await go('next-day');
    const w = await why();
    // (8,000 - 1,000 - 4,600 - 350 - 600) / 15 - 50 = 46.7 thousand
    expect([w.allowance, told]).toEqual([46_000, 46_000]);
    expect(w.estimated).toBe(350_000);
    expect(w.viaMomo + w.added + w.estimated).toBe(w.S);
  });
  it('cash inside the reserve leaves today unchanged, and is not deducted again the next day', async () => {
    await go('sunday-evening'); await call(estimates.POST, { range: '200to500' }); await go('next-day');
    const before = await card();
    const saved = (await call<{ inReserve: boolean }>(quick.POST, { items: [{ label: 'chợ', amount: 50_000 }] })).json;
    expect(saved.inReserve).toBe(true);
    expect((await card()).remaining).toBe(before.remaining);
    expect((await call<{ inReserve: boolean }>(quick.POST, { items: [{ label: 'chợ', amount: 20_000 }] })).json.inReserve).toBe(false);
    expect((await card()).remaining).toBe(before.remaining - 20_000);
    await go('next-day');
    const w = await why();
    expect(w.viaMomo + w.added + w.estimated).toBe(w.S);
    expect(w.S).toBe(before.S + 70_000);
  });
  it('skipping the next question keeps the reserve', async () => {
    await go('sunday-evening'); await call(estimates.POST, { range: '200to500' }); await go('next-day');
    await go('sunday-evening');
    expect((await call<{ reserve: number }>(estimates.POST, { skipped: true })).json.reserve).toBe(50_000);
    await go('next-day');
    expect((await card()).E).toBe(50_000);
  });
});
