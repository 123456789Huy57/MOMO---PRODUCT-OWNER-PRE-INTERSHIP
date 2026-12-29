import type { CardState, DayResult, Plan, Transaction, WeeklyEstimate } from './types';
import { floor1000 } from './money';
import { addDays, daysInMonth, daysLeft, monthOf, vnDate } from './time';
import { isOwnNote, offMomo } from './offmomo';
import { isKeptBillPayment, spendingEffect } from './rules';

/** Share of today's allowance under which the card turns "low". */
export const LOW_SHARE = 0.2;

/**
 * Today's Allowance: A = max(0, (B − G − S − R) ÷ D − E), rounded down to 1,000đ.
 * BR06: never negative. BR07: rounded down. BR08 follows from S: spending above or
 * below the allowance on one day changes S, so it is spread over the days left.
 */
export function allowanceFormula(B: number, G: number, S: number, R: number, D: number, E: number) {
  const left = B - G - S - R;
  if (left <= 0 || D <= 0) return { left, allowance: 0 };
  return { left, allowance: Math.max(0, floor1000(left / D - E)) };
}

export function cardState(left: number, allowance: number, remaining: number): CardState {
  if (left <= 0 || allowance <= 0) return 'exhausted'; // BR09: also when the cash estimate takes all that is left
  if (remaining <= 0) return 'usedup'; // BR06: show "used up", never a negative number
  if (remaining < LOW_SHARE * allowance) return 'low';
  return 'normal';
}

function inMonth(tx: Transaction, month: string) {
  return monthOf(vnDate(tx.occurredAt)) === month;
}

/**
 * BR10: a change applies from the day it is saved. Earlier days keep the budget and
 * goal they had, so the Calendar and BR14 never rewrite the past.
 */
export function planOn(plan: Plan, date: string): Plan {
  const v = (plan.past ?? []).filter((p) => p.changedOn > date).sort((a, b) => (a.changedOn < b.changedOn ? -1 : 1))[0];
  return v ? { ...plan, budget: v.budget, goal: v.goal } : plan;
}

/** Day of the latest budget or goal change, if any. */
export function lastPlanChange(plan: Plan): string | undefined {
  return (plan.past ?? []).map((p) => p.changedOn).sort().at(-1);
}

/** Kept bills that have not been paid before the given date. */
export function unpaidBills(plan: Plan, txs: Transaction[], before: string) {
  const paid = new Set(
    txs.filter((t) => t.billId && vnDate(t.occurredAt) < before && inMonth(t, plan.month)).map((t) => t.billId),
  );
  return plan.bills.filter((b) => b.kept && !paid.has(b.billId));
}

/**
 * One day's transactions in the order they happened. BR02: money coming back first cancels what was
 * spent earlier the same day; the rest goes to the month and is spread over the days left, today
 * included. Spending after a refund counts in full, so one large refund never becomes one day's amount.
 */
function dayMoves(txs: Transaction[], cover: number, plan: Plan) {
  const effect = (t: Transaction) => spendingEffect(t);
  const ordered = [...txs].sort((a, b) => (a.occurredAt < b.occurredAt ? -1 : a.occurredAt > b.occurredAt ? 1 : effect(b) - effect(a)));
  let spentToday = 0, refunded = 0, own = 0;
  for (const t of ordered) {
    let e = effect(t);
    if (isOwnNote(t, plan)) { // BR11: the estimate holds the first `cover` đồng of what the user writes down
      const before = Math.max(0, own - cover);
      own += e;
      e = Math.max(0, own - cover) - before;
    }
    if (e >= 0) spentToday += e;
    else { const back = Math.min(spentToday, -e); spentToday -= back; refunded += -e - back; }
  }
  return { spentToday, refunded, covered: Math.min(own, cover) };
}

/**
 * Computes the card for one day. Only transactions before `date` enter S; the
 * day's own transactions reduce the remaining amount (FR06).
 */
export function computeDay(
  plan: Plan | null,
  txs: Transaction[],
  estimates: WeeklyEstimate[],
  date: string,
): DayResult {
  const D = daysLeft(date);
  if (!plan || plan.month !== monthOf(date)) {
    return { date, B: 0, G: 0, S: 0, R: 0, D, E: 0, left: 0, allowance: 0, spentToday: 0, remaining: 0, refunded: 0, estimated: 0, covered: 0, cover: 0, state: 'notsetup' };
  }
  const { budget: B, goal: G } = planOn(plan, date);
  const monthTx = txs.filter((t) => inMonth(t, plan.month));
  const off = offMomo(plan, monthTx, estimates, date);
  const S = monthTx.filter((t) => vnDate(t.occurredAt) < date && !isOwnNote(t, plan)).reduce((s, t) => s + spendingEffect(t), 0) + off.counted;
  const R = unpaidBills(plan, monthTx, date).reduce((s, b) => s + b.amount, 0);
  const E = off.reserve;
  const { spentToday, refunded, covered } = dayMoves(monthTx.filter((t) => vnDate(t.occurredAt) === date && !isKeptBillPayment(t, plan)), off.cover, plan);
  const { left, allowance } = allowanceFormula(B, G, S - refunded, R, D, E);
  const remaining = allowance - spentToday;
  return { date, B, G, S, R, D, E, left, allowance, spentToday, remaining, refunded, estimated: off.estimated, covered, cover: off.cover - covered, state: cardState(left, allowance, remaining) };
}

/** What is left of the budget once the plan's month is over: goal, bills and all spending taken out. */
export function monthEnd(plan: Plan, txs: Transaction[], estimates: WeeklyEstimate[]): number {
  const after = addDays(`${plan.month}-${daysInMonth(plan.month)}`, 1);
  const monthTx = txs.filter((t) => inMonth(t, plan.month));
  const spent = monthTx.filter((t) => !isOwnNote(t, plan)).reduce((s, t) => s + spendingEffect(t), 0) + offMomo(plan, monthTx, estimates, after).counted;
  return plan.budget - plan.goal - spent - unpaidBills(plan, monthTx, after).reduce((s, b) => s + b.amount, 0);
}

/** Tomorrow's amount if nothing else is spent today, for the "used up" card. */
export function tomorrowEstimate(plan: Plan | null, txs: Transaction[], estimates: WeeklyEstimate[], date: string): number | null {
  const next = addDays(date, 1);
  if (!plan || monthOf(next) !== plan.month) return null;
  return computeDay(plan, txs, estimates, next).allowance;
}

/** Day-by-day allowances from the day the plan started up to `until` (for the Calendar, FR08, and BR14). */
export function monthHistory(plan: Plan, txs: Transaction[], estimates: WeeklyEstimate[], until: string) {
  const out: DayResult[] = [];
  const first = `${plan.month}-01`;
  for (let d = plan.startedOn && plan.startedOn > first ? plan.startedOn : first; d <= until && monthOf(d) === plan.month; d = addDays(d, 1)) {
    out.push(computeDay(plan, txs, estimates, d));
  }
  return out;
}

/**
 * FR14: after a day under the allowance, a good-news message with the amount saved,
 * at most twice per 7 days (the caller passes the dates already sent).
 */
export function goodNews(yesterday: DayResult, sentDates: string[], today: string, optedOut: boolean) {
  if (optedOut || yesterday.state === 'notsetup' || yesterday.allowance <= 0) return null;
  const saved = yesterday.allowance - yesterday.spentToday;
  if (saved <= 0) return null;
  const recent = sentDates.filter((d) => d > addDays(today, -7) && d <= today).length;
  if (recent >= 2) return null;
  return { saved: floor1000(saved) };
}

/**
 * BR14 (added in Part 3): when the card was "used up" (or the budget exhausted) on at least
 * four of the last seven days, offer a budget review. `history` is monthHistory up to today.
 * Days before `changedOn` (the latest plan change) do not count: the user has just reviewed it.
 */
export function offerBudgetReview(history: DayResult[], today: string, changedOn = ''): boolean {
  const week = addDays(today, -7);
  const from = changedOn > week ? changedOn : week;
  const past = history.filter((d) => d.date >= from && d.date < today);
  return past.filter((d) => d.state === 'usedup' || d.state === 'exhausted').length >= 4;
}
