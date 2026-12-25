import { describe, expect, it } from 'vitest';
import { addDays, addMonths, computeDay, daysInMonth, daysLeft, vnDate } from '../../lib/engine';
import { part2Plan, tx } from './helpers';

describe('days and months in Vietnam time', () => {
  it('a payment at 23:59 belongs to that day, one at 00:00 to the next', () => {
    const plan = part2Plan();
    const txs = [tx('2026-11-10', 10_000, 'payment', {}, '23:59'), tx('2026-11-11', 20_000, 'payment', {}, '00:00')];
    expect(computeDay(plan, txs, [], '2026-11-10').spentToday).toBe(10_000);
    expect(computeDay(plan, txs, [], '2026-11-11').spentToday).toBe(20_000);
    expect(computeDay(plan, txs, [], '2026-11-11').S).toBe(10_000);
    expect(vnDate('2026-11-30T17:00:00Z')).toBe('2026-12-01');
    expect(vnDate('2026-11-30T16:59:59Z')).toBe('2026-11-30');
  });
  it('a payment at the first minute of a month is not counted in the month before', () => {
    const txs = [tx('2026-12-01', 500_000, 'payment', {}, '00:00')];
    expect(computeDay(part2Plan(), txs, [], '2026-11-30').spentToday).toBe(0);
    expect(computeDay(part2Plan('2026-12'), txs, [], '2026-12-01').spentToday).toBe(500_000);
  });
  it('the days left count today, on the first, the last and in February', () => {
    expect([daysLeft('2026-11-01'), daysLeft('2026-11-30'), daysLeft('2026-12-31'), daysLeft('2027-02-28'), daysLeft('2028-02-28')]).toEqual([30, 1, 1, 1, 2]);
  });
  it('steps over the end of a month and of a year', () => {
    expect([addDays('2026-12-31', 1), addDays('2028-02-28', 1), addMonths('2026-12', 1), addMonths('2027-01', -1)]).toEqual(['2027-01-01', '2028-02-29', '2027-01', '2026-12']);
    expect(daysInMonth('2028-02')).toBe(29);
  });
});
