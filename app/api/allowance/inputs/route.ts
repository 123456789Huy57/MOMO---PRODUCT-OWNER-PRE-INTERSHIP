import { route } from '@/lib/api/route';
import { loadCtx } from '@/lib/data';
import { vnDate } from '@/lib/engine';
export const dynamic = 'force-dynamic';

/** What the engine needs for this month, so /try can run it in the browser while the user types. Read only. */
export const GET = route('allowance/inputs', async () => {
  const { plan, txs, estimates, today } = await loadCtx();
  return {
    today, estimates,
    plan: plan && { month: plan.month, budget: plan.budget, goal: plan.goal, bills: plan.bills, past: plan.past },
    txs: txs.filter((t) => vnDate(t.occurredAt).slice(0, 7) === today.slice(0, 7))
      .map(({ id, amount, type, source, occurredAt, notSpending, billId }) => ({ id, amount, type, source, occurredAt, notSpending, billId })),
  };
});
