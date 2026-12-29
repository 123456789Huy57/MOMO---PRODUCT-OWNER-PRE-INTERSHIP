import { fail } from '@/lib/api/errors';
import { isInt, isObject, readBody } from '@/lib/api/input';
import { route } from '@/lib/api/route';
import { storeDay } from '@/lib/background';
import { eventRow, keepBill, openForWrite, save, versionRow } from '@/lib/data';
import { isEligible, validateGoal } from '@/lib/engine';

export const POST = route('setup', async (req: Request) => {
  const body = await readBody(req);
  const ctx = await openForWrite(req), { uid, previous } = ctx, month = ctx.today.slice(0, 7);
  // "Use last month again" sends no amounts: the server takes them from last month's plan.
  if (body.from === 'previous') {
    if (!previous) fail('no_previous');
    Object.assign(body, { budget: previous.budget, goal: previous.goal, bills: previous.bills.map((b) => ({ id: b.billId, kept: b.kept })) });
  }
  const { budget, goal } = body;
  if (!isInt(budget) || !isInt(goal) || !Array.isArray(body.bills) || body.bills.length > 50) fail('bad_setup');
  const bills = (body.bills as unknown[]).map((b) => (isObject(b) && typeof b.id === 'string' && typeof b.kept === 'boolean' ? { id: b.id, kept: b.kept } : fail('bad_setup')));
  if (body.consent !== true) fail('no_consent'); // NFR06
  const err = validateGoal(budget, goal); // BR13
  if (err) fail('bad_plan', err);
  // BR12 opens the feature. Someone who had a plan last month keeps it: a quiet month must not lock them out.
  if (!previous && !isEligible(ctx.txs, ctx.today)) fail('not_eligible');
  // Set up before in this month, then turned off: the days already gone keep their budget and goal (BR10), and
  // the bills keep the first choice, because plan_versions has no room for bills and changing them would move those days.
  const old = ctx.plans.find((p) => p.month === month);
  const kept = old?.bills ?? ctx.bills.map((b) => ({ id: b.id, amount: b.amount, kept: bills.find((x) => x.id === b.id)?.kept ?? true }));
  const after = await save(ctx, [
    ...(old && (old.budget !== budget || old.goal !== goal) ? [versionRow(uid, ctx.today, old)] : []),
    {
      sql: `INSERT INTO allowance_plans (user_id, month, budget_b, goal_g, status) VALUES ($1,$2,$3,$4,'active')
        ON CONFLICT (user_id, month) DO UPDATE SET budget_b = EXCLUDED.budget_b, goal_g = EXCLUDED.goal_g, status = 'active'`,
      params: [uid, month, budget, goal],
    },
    ...kept.map((b) => keepBill(uid, month, b)),
    { sql: 'UPDATE users SET consent_at = $2 WHERE id = $1', params: [uid, ctx.now.toISOString()] },
    // Saved together with the plan: it also tells on which day the card started (BR14, Calendar).
    eventRow(uid, 'allowance_setup_completed', { budget, goal, bills_kept: kept.filter((x) => x.kept).length, edited: body.edited === true, from: body.from === 'previous' ? 'previous' : 'form', demo_date: ctx.today }),
  ]);
  storeDay(after);
  return { ok: true };
});
