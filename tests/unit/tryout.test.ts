import { describe, expect, it } from 'vitest';
import { computeDay, tomorrowEstimate, tryPurchase } from '../../lib/engine';
import { part2Plan, tx } from './helpers';

// Part 2's month on day 11: rent paid, 1,600,000đ day-to-day, so today's allowance is 90,000đ.
const plan = part2Plan();
const txs = [tx('2026-11-05', 3_000_000, 'manual', { billId: 'rent' }), tx('2026-11-09', 1_600_000)];
const run = (amount: number, date = '2026-11-11', more: ReturnType<typeof tx>[] = []) => tryPurchase(plan, [...txs, ...more], [], date, amount);

describe('try a purchase first', () => {
  it('fits in today: 50,000đ leaves 40,000đ', () => {
    expect(run(50_000)).toMatchObject({ outcome: 'today', todayBefore: 90_000, todayAfter: 40_000, daysAfterToday: 19 });
  });
  it('exactly what is left still fits', () => expect(run(90_000).outcome).toBe('today'));
  it('over today: same tomorrow as the "used up" card shows after paying 130,000đ (87,000đ)', () => {
    const r = run(130_000);
    expect(r).toMatchObject({ outcome: 'over_today', todayAfter: -40_000, nextAfter: 87_000 });
    expect(r.nextBefore! > r.nextAfter!).toBe(true);
  });
  it('gives the same numbers as really paying', () => {
    for (const amount of [1_000, 45_000, 90_001, 500_000, 1_799_000]) {
      const paid = [...txs, tx('2026-11-11', amount)];
      const r = run(amount);
      expect(r.todayAfter).toBe(computeDay(plan, paid, [], '2026-11-11').remaining);
      expect(r.nextAfter).toBe(tomorrowEstimate(plan, paid, [], '2026-11-11'));
    }
  });
  it('more than the month has left after savings and bills', () => {
    expect(run(1_800_000)).toMatchObject({ outcome: 'over_today', monthLeft: 0, nextAfter: 0 });
    expect(run(2_000_000)).toMatchObject({ outcome: 'over_month', monthLeft: -200_000, nextAfter: 0 });
  });
  it('counts what was already spent today', () => {
    expect(run(50_000, '2026-11-11', [tx('2026-11-11', 60_000)])).toMatchObject({ outcome: 'over_today', todayBefore: 30_000, todayAfter: -20_000 });
  });
  it('has no "days after" on the last day of the month', () => {
    expect(run(50_000, '2026-11-30')).toMatchObject({ nextBefore: null, nextAfter: null, daysAfterToday: 0 });
  });
  it('does not touch the list of transactions it was given', () => {
    const before = JSON.stringify(txs); run(500_000); expect(JSON.stringify(txs)).toBe(before);
  });
});
