import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { getDb } from '@/lib/db/client';
import { call, jar, settle } from '../next-stub';
import * as month from '@/app/api/allowance/month/route';
import * as plan from '@/app/api/plan/route';
import * as setup from '@/app/api/setup/route';
import * as suggestion from '@/app/api/setup/suggestion/route';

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
