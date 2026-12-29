import { describe, expect, it } from 'vitest';
import { addDays, computeDay, daysInMonth, reserveOf, weekday, type EstimateRange, type Plan, type Transaction, type WeeklyEstimate } from '../../lib/engine';
import { tx } from './helpers';

/**
 * The promise of the app: spend exactly what the card says every day, and the month stays in the budget.
 * It holds when (1) real cash spending is the midpoint of the chosen range, (2) the first answer covers
 * the weeks since day 1, and (3) that cash fits in the budget after savings and bills. The last block
 * records how far off the month ends when a condition is not met.
 */
interface Case { month: string; budget: number; goal?: number; range: EstimateRange; before?: boolean; answers?: (sunday: string) => boolean; cash?: number; bill?: { day: number; amount: number }; note?: (day: number) => boolean }

function live(c: Case) {
  const real = c.cash ?? reserveOf(c.range), bills = c.bill ? [{ billId: 'b', name: 'Hóa đơn', dueDay: 5, amount: c.bill.amount, kept: true }] : [];
  const plan: Plan = { month: c.month, budget: c.budget, goal: c.goal ?? 0, bills };
  const txs: Transaction[] = [], est: WeeklyEstimate[] = [], amounts: number[] = [], states: string[] = [];
  let spent = 0;
  if (c.before) for (let i = 1; i <= 7; i++) { const d = addDays(`${c.month}-01`, -i); if (weekday(d) === 0) est.push({ answeredOn: d, range: c.range }); }
  for (let i = 1; i <= daysInMonth(c.month); i++) {
    const day = `${c.month}-${String(i).padStart(2, '0')}`;
    const morning = computeDay(plan, txs, est, day);
    amounts.push(morning.allowance); states.push(morning.state);
    if (c.bill?.day === i) { txs.push(tx(day, c.bill.amount, 'manual', { billId: 'b' })); spent += c.bill.amount; }
    spent += real;
    if (real && c.note?.(i)) txs.push(tx(day, real, 'manual', {}, '09:00'));
    const pay = Math.max(0, computeDay(plan, txs, est, day).remaining);
    if (pay) txs.push(tx(day, pay)); spent += pay;
    if (weekday(day) === 0 && (c.answers?.(day) ?? true)) est.push({ answeredOn: day, range: c.range });
  }
  return { amounts, states, spent, over: spent - (c.budget - (c.goal ?? 0)) };
}
const pct = (c: Case) => { const r = live(c); return Math.round((r.over / (c.budget - (c.goal ?? 0))) * 1000) / 10 + 0; };

describe('spending exactly the amount shown every day', () => {
  it('worked example, December 2026: 193 for six days, 131 for eight, 132 for seventeen, 6,000,000 in total', () => {
    const r = live({ month: '2026-12', budget: 6_000_000, range: '200to500' });
    expect(r.amounts).toEqual([...Array(6).fill(193_000), ...Array(8).fill(131_000), ...Array(17).fill(132_000)]);
    expect(r.spent).toBe(6_000_000);
  });

  let seed = 7;
  const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
  const months = ['2027-02', '2028-02', '2026-11', '2026-12', '2027-01', '2027-03', '2027-05', '2027-08']; // 28, 29, 30, 31 days, every first weekday that matters
  it.each(months)('%s stays in the budget: every range, answers skipped at random, bills, savings, notes on some days', (month) => {
    for (const range of ['none', 'under200', '200to500', '500to1000'] as const) for (let k = 0; k < 40; k++) {
      const pick = Array.from({ length: 32 }, () => rnd() < 0.5), miss = Array.from({ length: 32 }, () => rnd() < 0.4);
      const before = rnd() < 0.5, first = 7 - ((weekday(`${month}-01`) + 6) % 7); // the first Sunday
      const c: Case = {
        month, range, before, budget: 6_000_000 + Math.floor(rnd() * 80) * 100_000, goal: Math.floor(rnd() * 10) * 100_000,
        bill: { day: 1 + Math.floor(rnd() * 28), amount: 1_000_000 }, note: (d) => pick[d],
        // condition (2): the first Sunday is answered; any other may be skipped
        answers: (s) => Number(s.slice(8)) === first || !miss[Number(s.slice(8))],
      };
      expect(live(c).over, JSON.stringify(c)).toBeLessThanOrEqual(0);
    }
  });
  it('answering once, or every other week, is enough', () => {
    const c: Case = { month: '2026-12', budget: 6_000_000, range: '500to1000' };
    expect(pct({ ...c, answers: (s) => s === '2026-12-06' })).toBe(0);
    expect(pct({ ...c, answers: (s) => ['2026-12-06', '2026-12-20'].includes(s) })).toBe(0);
  });
});

describe('where the promise does not hold, and by how much', () => {
  it('cash at the top of the range: 11.1% over for 200-500, 18.4% for 500-1,000', () => {
    const c: Case = { month: '2026-12', budget: 6_000_000, range: '200to500' };
    expect(pct({ ...c, cash: Math.floor(500_000 / 7) })).toBe(11.1);
    expect(pct({ ...c, range: '500to1000', cash: Math.floor(1_000_000 / 7) })).toBe(18.4);
  });
  it('first answer in the middle of the month: the weeks before it are unknown', () => {
    expect(pct({ month: '2026-11', budget: 6_000_000, range: '200to500', answers: (s) => s >= '2026-11-15' })).toBe(6.7);
  });
  it('cash larger than the budget: the card says the budget is used up instead of giving an amount', () => {
    const r = live({ month: '2026-12', budget: 3_000_000, range: '500to1000', before: true });
    expect(r.over).toBeGreaterThan(0);
    expect(new Set(r.states)).toEqual(new Set(['exhausted']));
    expect(new Set(r.amounts)).toEqual(new Set([0]));
    const late = (budget: number) => pct({ month: '2026-12', budget, range: '500to1000' });
    expect([late(3_000_000), late(4_000_000), late(4_200_000)]).toEqual([29.9, 2.4, 0]);
  });
});
