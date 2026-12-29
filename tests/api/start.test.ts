import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { getDb } from '@/lib/db/client';
import { call, jar, settle } from '../next-stub';
import * as clock from '@/app/api/demo/clock/route';
import * as month from '@/app/api/allowance/month/route';
import * as payments from '@/app/api/payments/route';
import * as plan from '@/app/api/plan/route';
import * as setup from '@/app/api/setup/route';
import * as state from '@/app/api/state/route';

beforeAll(async () => { process.env.PGLITE_DIR = 'memory'; await getDb(); });
beforeEach(() => { jar.clear(); jar.set('uid', 'khoa'); });
afterEach(settle);

interface Home { card: { reviewOffer: boolean }; week: { date: string; allowance: number | null }[] }
const home = async () => (await call<Home>(state.GET)).json;
const dates = async () => (await call<{ days: { date: string }[] }>(month.GET)).json.days.map((d) => d.date);
const start = () => call(setup.POST, { budget: 3_100_000, goal: 500_000, consent: true, bills: [{ id: 'phone', kept: true }] });

describe('BR14 and the Calendar begin on the day of set-up', () => {
  it('Khoa sets up on day 11: no amount for days 1 to 10, no reminder before four real days', async () => {
    await start();
    expect((await home()).card.reviewOffer).toBe(false);
    expect(await dates()).toEqual(['2026-11-11']);
    expect((await home()).week.filter((d) => d.allowance !== null).map((d) => d.date)).toEqual(['2026-11-11']);
    const offers: boolean[] = [];
    for (let i = 0; i < 4; i++) { // spends over the amount on days 11, 12, 13 and 14
      await call(payments.POST, { amount: 100_000 });
      await call(clock.POST, { action: 'next-day' });
      offers.push((await home()).card.reviewOffer);
    }
    expect(offers).toEqual([false, false, false, true]); // the morning of day 15
  });
  it('off and on again: the first set-up still counts', async () => {
    await start(); await call(clock.POST, { action: 'next-day' });
    await call(plan.PATCH, { off: true }); await start();
    expect(await dates()).toEqual(['2026-11-11', '2026-11-12']);
  });
  it('without the event (rows of an older version) the day of consent is used', async () => {
    await start();
    await (await getDb()).query(`UPDATE events SET props = '{}' WHERE name = 'allowance_setup_completed'`);
    expect(await dates()).toEqual(['2026-11-11']);
  });
});
