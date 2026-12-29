import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { getDb } from '@/lib/db/client';
import { call, jar, settle } from '../next-stub';
import * as clock from '@/app/api/demo/clock/route';
import * as month from '@/app/api/allowance/month/route';
import * as plan from '@/app/api/plan/route';
import * as setup from '@/app/api/setup/route';
import * as state from '@/app/api/state/route';
import * as suggestion from '@/app/api/setup/suggestion/route';
import * as payments from '@/app/api/payments/route';

beforeAll(async () => { process.env.PGLITE_DIR = 'memory'; await getDb(); });
beforeEach(() => { jar.clear(); jar.set('uid', 'trang'); });
afterEach(settle);

const days = async () => (await call<{ days: { allowance: number }[] }>(month.GET)).json.days.map((d) => d.allowance);
const bills = (...off: string[]) => ['rent', 'power', 'net'].map((id) => ({ id, kept: !off.includes(id) }));

describe('BR10 when the feature is turned off and set up again in the same month', () => {
  it.each([
    ['another budget', { budget: 10_000_000, goal: 1_000_000, bills: bills() }, 190_000],
    ['two bills unticked', { budget: 8_000_000, goal: 1_000_000, bills: bills('power', 'net') }, 90_000],
    ['the rent unticked', { budget: 8_000_000, goal: 1_000_000, bills: bills('rent') }, 90_000],
  ])('%s: the ten days already gone keep their amounts', async (_, body, today) => {
    const before = await days();
    expect(before[0]).toBe(113_000);
    await call(plan.PATCH, { off: true });
    expect(await days()).toEqual([]);
    const s = (await call<{ billsLocked: boolean; bills: { kept: boolean }[] }>(suggestion.GET)).json;
    expect(s.billsLocked).toBe(true);
    expect((await call(setup.POST, { ...body, consent: true })).status).toBe(200);
    const after = await days();
    expect(after.slice(0, 10)).toEqual(before.slice(0, 10));
    expect(after[10]).toBe(today);
  });
  it('a first set-up in the month still chooses its bills', async () => {
    jar.set('uid', 'khoa');
    expect((await call<{ billsLocked: boolean }>(suggestion.GET)).json.billsLocked).toBe(false);
    await call(setup.POST, { budget: 3_100_000, goal: 0, consent: true, bills: [{ id: 'phone', kept: false }] });
    expect((await call<{ bills: { kept: boolean }[] }>(suggestion.GET)).json.bills[0].kept).toBe(false);
  });
});

describe('a new month', () => {
  interface Home { todayDate: string; eligible: boolean; card: { state: string; allowance: number }; carry: { from: string; budget: number; goal: number; left: number } | null }
  const home = async () => (await call<Home>(state.GET)).json;
  const go = (action: string) => call(clock.POST, { action });
  const again = () => call(setup.POST, { from: 'previous', consent: true });

  it.each(['trang', 'hanh'])('%s is offered last month’s amounts and starts with one request', async (who) => {
    jar.set('uid', who);
    expect((await home()).carry).toBeNull();
    await go('next-month');
    const h = await home();
    expect(h.todayDate).toBe('2026-12-01');
    expect(h.card.state).toBe('notsetup');
    expect(h.carry?.from).toBe('2026-11');
    expect((await again()).status).toBe(200);
    const now = await home();
    expect(now.carry).toBeNull();
    // 1 December: nothing spent yet, 31 days left. Hạnh's latest answer (8 November, 500-1,000) still holds: 107,142đ a day
    expect(now.card.allowance).toBe(Math.floor(((h.carry!.budget - h.carry!.goal - (who === 'trang' ? 3_600_000 : 3_200_000)) / 31 - (who === 'hanh' ? 107_142 : 0)) / 1000) * 1000);
  });
  it('says how last month ended', async () => {
    // Trang: 8,000,000 − 1,000,000 − 4,600,000 spent − 600,000 bills not paid yet
    await go('next-month');
    expect((await home()).carry?.left).toBe(1_800_000);
    jar.delete('sid');
    await call(payments.POST, { amount: 2_000_000 });
    await go('next-month');
    expect((await home()).carry?.left).toBe(-200_000);
  });
  it('BR12 does not lock out someone who had a plan last month; it still holds for a newcomer', async () => {
    jar.set('uid', 'hanh');
    await go('next-month');
    expect((await home()).eligible).toBe(false); // fewer than 15 MoMo payments in 30 days
    expect((await again()).status).toBe(200);
    jar.clear(); jar.set('uid', 'khoa'); // never set up; by January the last payment is 50 days old
    await go('next-month'); await go('next-month');
    expect((await home()).carry).toBeNull();
    expect((await again()).json.code).toBe('no_previous');
    expect((await call(setup.POST, { budget: 3_000_000, goal: 0, consent: true, bills: [] })).json.code).toBe('not_eligible');
  });
  it('is not offered after the feature was turned off, last month or this month', async () => {
    await call(plan.PATCH, { off: true });
    await go('next-month');
    expect((await home()).carry).toBeNull();
    jar.delete('sid');
    await go('next-month'); await again(); await call(plan.PATCH, { off: true });
    expect((await home()).carry).toBeNull();
  });
  it('needs consent, and works across the new year', async () => {
    await go('next-month');
    expect((await call(setup.POST, { from: 'previous' })).json.code).toBe('no_consent');
    await again(); await go('next-month');
    const h = await home();
    expect(h.todayDate).toBe('2027-01-01');
    expect(h.carry?.from).toBe('2026-12');
    expect((await again()).status).toBe(200);
    await go('next-month');
    expect((await home()).todayDate).toBe('2027-02-01');
  });
});
