import { loadCtx } from '@/lib/data';
import { vnDate } from '@/lib/engine';
import { ok } from '@/lib/http';
export const dynamic = 'force-dynamic';

/** What the engine needs for this month, so /try can run it in the browser while the user types. Read only. */
export async function GET() {
  const { plan, txs, estimates, today } = await loadCtx();
  return ok({
    today, estimates,
    plan: plan && { month: plan.month, budget: plan.budget, goal: plan.goal, bills: plan.bills, past: plan.past },
    txs: txs.filter((t) => vnDate(t.occurredAt).slice(0, 7) === today.slice(0, 7))
      .map(({ id, amount, type, source, occurredAt, notSpending, billId }) => ({ id, amount, type, source, occurredAt, notSpending, billId })),
  });
}
