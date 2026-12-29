import { route } from '@/lib/api/route';
import { background } from '@/lib/background';
import { loadCtx, logEvent } from '@/lib/data';
import { daysLeft, isEligible, spendingEffect, suggestBudget, vnDate, PRESET_BUDGETS } from '@/lib/engine';
export const dynamic = 'force-dynamic';

export const GET = route('setup/suggestion', async () => {
  const ctx = await loadCtx();
  const month = ctx.today.slice(0, 7);
  const before = ctx.txs.filter((t) => vnDate(t.occurredAt) < ctx.today && vnDate(t.occurredAt).slice(0, 7) === month);
  const paidBills = new Set(ctx.bills.filter((b) => before.filter((t) => t.billId === b.id).reduce((s, t) => s + spendingEffect(t), 0) > 0).map((b) => b.id));
  const old = ctx.plans.find((p) => p.month === month);
  const last = ctx.previous;
  const suggested = suggestBudget(ctx.txs, ctx.today);
  background('setup_viewed_event', () => logEvent(ctx, 'allowance_setup_viewed', { suggested, entry: 'card' }));
  return {
    month,
    suggested, // FR01; null means FR02 presets
    presets: PRESET_BUDGETS,
    spentBefore: before.reduce((s, t) => s + spendingEffect(t), 0),
    daysLeft: daysLeft(ctx.today),
    eligible: !!ctx.previous || isEligible(ctx.txs, ctx.today),
    bills: ctx.bills.map((b) => ({ id: b.id, payee: b.payee, dueDay: b.due_day, amount: b.amount, paid: paidBills.has(b.id), kept: (old?.bills.find((x) => x.id === b.id) ?? last?.bills.find((x) => x.billId === b.id))?.kept ?? true })),
    previous: last && { month: last.month, budget: last.budget, goal: last.goal },
    billsLocked: !!old, // set up before in this month: the bills keep that choice (BR10)
  };
});
