import { geminiOn } from './ai/limit';
import type { Ctx } from './data';
import { db, today } from './data';
import {
  addDays, computeDay, dayOfMonth, isEligible, lastPlanChange, monthEnd, monthHistory, offerBudgetReview, savedLike, spendingEffect,
  tomorrowEstimate, unpaidBills, vnDate, weekday, RANGE_MIDPOINT,
} from './engine';
import { reversedBy } from './ledger';
import type { Visitor } from './visitor';

export function overview(ctx: Ctx) {
  const t = today(ctx);
  const monthTx = ctx.txs.filter((x) => vnDate(x.occurredAt).slice(0, 7) === ctx.today.slice(0, 7));
  const spentMonth = monthTx.reduce((s, x) => s + spendingEffect(x), 0);
  // Monday-first week around today.
  const wd = (weekday(ctx.today) + 6) % 7;
  const monday = addDays(ctx.today, -wd);
  const week = Array.from({ length: 7 }, (_, i) => {
    const date = addDays(monday, i);
    const known = ctx.plan && date <= ctx.today && date.slice(0, 7) === ctx.plan.month && date >= (ctx.plan.startedOn ?? '');
    const r = known ? computeDay(ctx.plan, ctx.txs, ctx.estimates, date) : null;
    return { date, day: dayOfMonth(date), label: ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'][i], allowance: r?.allowance ?? null, today: date === ctx.today };
  });
  const upcoming = ctx.plan ? unpaidBills(ctx.plan, ctx.txs, addDays(ctx.today, 1)) : [];
  // A reversal is not listed by itself: the row it cancels says so.
  const undone = new Set(ctx.txs.map((x) => reversedBy(x.id)));
  const recent = ctx.txs.filter((x) => !reversedBy(x.id)).slice(-5).reverse().map((x) => ({
    id: x.id, merchant: x.merchant || 'Giao dịch', amount: x.amount, type: x.type, at: x.occurredAt,
    counted: spendingEffect(x) !== 0 && !undone.has(x.id), notSpending: !!x.notSpending, undone: undone.has(x.id),
    canUndo: x.type === 'manual' && x.source === 'manual' && vnDate(x.occurredAt) === ctx.today && !undone.has(x.id),
  }));
  const isSunday = weekday(ctx.today) === 0;
  const hour = Number(new Date(ctx.now.getTime() + 7 * 3600000).toISOString().slice(11, 13));
  const answeredToday = ctx.estimates.some((e) => e.answeredOn === ctx.today);
  return {
    user: { id: ctx.visitor.persona, name: ctx.name, note: ctx.note },
    now: ctx.now.toISOString(),
    todayDate: ctx.today,
    card: {
      ...t,
      tomorrow: t.state === 'usedup' ? tomorrowEstimate(ctx.plan, ctx.txs, ctx.estimates, ctx.today) : null,
      reviewOffer: !!ctx.plan && t.state !== 'exhausted' && offerBudgetReview(monthHistory(ctx.plan, ctx.txs, ctx.estimates, ctx.today), ctx.today, lastPlanChange(ctx.plan)),
    },
    notify: { goodNews: !ctx.goodnewsOptOut, sunday: !ctx.sundayOptOut },
    carry: carryOver(ctx),
    ai: geminiOn(),
    eligible: isEligible(ctx.txs, ctx.today),
    month: ctx.plan ? { budget: ctx.plan.budget, goal: ctx.plan.goal, spent: spentMonth + t.estimated, estimated: t.estimated } : null,
    upcoming: upcoming.map((b) => ({
      ...b, id: b.billId, // the engine matches bills in the browser too, so it gets the whole bill
      found: savedLike(b, ctx.txs, ctx.today.slice(0, 7)).filter((x) => !undone.has(x.id)).map((x) => ({ id: x.id, merchant: x.merchant, amount: x.amount, at: x.occurredAt })),
    })),
    paidBills: ctx.plan ? monthTx.filter((x) => x.linked && !undone.has(x.id)).map((x) => ({ id: x.id, name: ctx.plan!.bills.find((b) => b.billId === x.billId)?.name ?? x.merchant, amount: x.amount, at: x.occurredAt })) : [],
    week,
    recent,
    sundayPrompt: !!ctx.plan && isSunday && hour >= 19 && !answeredToday && !ctx.sundayOptOut,
    goodNews: ctx.goodNews.find((n) => n.date === ctx.today)?.saved ?? null,
  };
}

/** The first days of a month without a plan: what last month was set to, and how it ended. */
function carryOver(ctx: Ctx) {
  const p = ctx.previous;
  if (!p) return null;
  return { from: p.month, budget: p.budget, goal: p.goal, left: monthEnd(p, ctx.txs, ctx.estimates) };
}

export function monthView(ctx: Ctx) {
  if (!ctx.plan) return { days: [], today: ctx.today, month: ctx.today.slice(0, 7) };
  const days = monthHistory(ctx.plan, ctx.txs, ctx.estimates, ctx.today).map((r) => ({
    date: r.date, allowance: r.allowance, spent: r.spentToday, covered: r.covered, state: r.state,
  }));
  return { days, today: ctx.today, month: ctx.plan.month };
}

export function explainView(ctx: Ctx) {
  const t = today(ctx);
  const monthTx = ctx.txs.filter((x) => x.occurredAt && vnDate(x.occurredAt) < ctx.today && vnDate(x.occurredAt).slice(0, 7) === ctx.today.slice(0, 7));
  const viaMomo = monthTx.filter((x) => x.source === 'momo').reduce((s, x) => s + spendingEffect(x), 0);
  const added = monthTx.filter((x) => x.source === 'manual').reduce((s, x) => s + spendingEffect(x), 0);
  const est = ctx.estimates.filter((e) => e.answeredOn < ctx.today).sort((a, b) => (a.answeredOn < b.answeredOn ? 1 : -1))[0];
  return {
    ...t,
    viaMomo, added,
    upcoming: ctx.plan ? unpaidBills(ctx.plan, ctx.txs, ctx.today).map((b) => ({ name: b.name, dueDay: b.dueDay, amount: b.amount })) : [],
    estimate: est ? { range: est.range, weekly: RANGE_MIDPOINT[est.range], answeredOn: est.answeredOn } : null,
  };
}

/** Totals of every visitor, and the latest events of this one only. */
export async function funnel(who: Visitor) {
  const d = await db();
  const rows = await d.query<{ name: string; users: number; events: number }>(
    'SELECT name, count(DISTINCT user_id)::int AS users, count(*)::int AS events FROM events GROUP BY name ORDER BY name');
  const recent = who.uid ? await d.query<{ name: string; props: unknown; at: string }>(
    'SELECT name, props, at FROM events WHERE user_id = $1 ORDER BY id DESC LIMIT 30', [who.uid]) : [];
  return { rows, recent };
}
