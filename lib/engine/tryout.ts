import type { Plan, Transaction, WeeklyEstimate } from './types';
import { computeDay, tomorrowEstimate } from './allowance';
import { vnMidnight } from './time';

/** today: fits in today's part. over_today: goes over it. over_month: more than what is left after savings and bills. */
export type TryOutcome = 'today' | 'over_today' | 'over_month';

export interface TryResult {
  outcome: TryOutcome;
  /** Left today without and with the purchase; below zero means over (the screen never shows it as a negative number, BR06). */
  todayBefore: number;
  todayAfter: number;
  /** Amount per day from tomorrow, if nothing else is bought today. Null on the last day of the month. */
  nextBefore: number | null;
  nextAfter: number | null;
  daysAfterToday: number;
  /** Left for the month after savings, kept bills and this purchase. */
  monthLeft: number;
}

/**
 * "Try a purchase first" (added on 25 December 2026, not part of the case spec). It runs the normal
 * engine twice, once with one more payment today. Nothing is stored and no rule is changed.
 */
export function tryPurchase(plan: Plan, txs: Transaction[], estimates: WeeklyEstimate[], date: string, amount: number): TryResult {
  const bought: Transaction[] = [...txs, { id: 'try', amount, type: 'payment', source: 'momo', occurredAt: vnMidnight(date).toISOString() }];
  const before = computeDay(plan, txs, estimates, date);
  const after = computeDay(plan, bought, estimates, date);
  const monthLeft = after.left - after.spentToday;
  return {
    outcome: monthLeft < 0 ? 'over_month' : after.remaining < 0 ? 'over_today' : 'today',
    todayBefore: before.remaining,
    todayAfter: after.remaining,
    nextBefore: tomorrowEstimate(plan, txs, estimates, date),
    nextAfter: tomorrowEstimate(plan, bought, estimates, date),
    daysAfterToday: after.D - 1,
    monthLeft,
  };
}
