import type { Plan, Transaction, WeeklyEstimate } from './types';
import { addDays, monthOf, vnDate, weekday } from './time';
import { isKeptBillPayment, reserveFor, reserveOf, spendingEffect } from './rules';

/** Spending the user types in, apart from kept bills: the part a weekly answer is an estimate of. */
export const isOwnNote = (t: Transaction, plan: Plan) => t.source === 'manual' && !isKeptBillPayment(t, plan);

/**
 * BR11, estimate for one day, using only answers given before `asOf`. The answer on a Sunday is about
 * the week it closes. Until it comes, that week uses the latest earlier answer.
 */
export function rateFor(day: string, asOf: string, estimates: WeeklyEstimate[]): number {
  const about = estimates.filter((e) => e.answeredOn >= day && e.answeredOn < asOf && e.answeredOn < addDays(day, 7))
    .sort((a, b) => (a.answeredOn < b.answeredOn ? -1 : 1))[0];
  return about ? reserveOf(about.range) : reserveFor(day, estimates);
}

export interface OffMomo {
  counted: number; // off-MoMo spending of the days before `date`
  estimated: number; // the part of `counted` that the user did not write down
  reserve: number; // kept out of today's amount
  cover: number; // spending written down today that the estimate already holds
}

/**
 * BR11 (changed on 29 December 2026). For each week from Monday to Sunday, off-MoMo spending is the
 * larger of what the user estimated for the days gone by and what the user wrote down. Before the
 * change the reserve only lowered today's amount and came back the next day, so cash was never deducted.
 */
export function offMomo(plan: Plan, txs: Transaction[], estimates: WeeklyEstimate[], date: string): OffMomo {
  const noted = new Map<string, number>();
  for (const t of txs) {
    if (!isOwnNote(t, plan)) continue;
    const d = vnDate(t.occurredAt);
    if (d < date && monthOf(d) === plan.month) noted.set(d, (noted.get(d) ?? 0) + spendingEffect(t));
  }
  let counted = 0, written = 0, est = 0, own = 0;
  const closeWeek = () => { counted += Math.max(est, own); est = own = 0; };
  for (let d = `${plan.month}-01`; d < date && monthOf(d) === plan.month; d = addDays(d, 1)) {
    if (weekday(d) === 1) closeWeek();
    est += rateFor(d, date, estimates);
    own += noted.get(d) ?? 0;
    written += noted.get(d) ?? 0;
  }
  if (weekday(date) === 1) closeWeek();
  const rate = rateFor(date, date, estimates), cover = Math.max(0, est + rate - own);
  closeWeek();
  return { counted, estimated: counted - written, reserve: Math.min(rate, cover), cover };
}
