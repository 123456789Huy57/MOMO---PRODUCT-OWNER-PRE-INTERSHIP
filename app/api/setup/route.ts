import { currentUserId, db, loadCtx, logEvent, persistDay } from '@/lib/data';
import { isEligible, validateGoal } from '@/lib/engine';
import { fail } from '@/lib/api/errors';
import { isInt, isObject, readBody } from '@/lib/api/input';
import { route } from '@/lib/api/route';

export const POST = route('setup', async (req: Request) => {
  const body = await readBody(req);
  if (!isInt(body.budget) || !isInt(body.goal) || !Array.isArray(body.bills) || body.bills.length > 50) fail('bad_setup');
  const bills = (body.bills as unknown[]).map((b) => (isObject(b) && typeof b.id === 'string' && typeof b.kept === 'boolean' ? { id: b.id, kept: b.kept } : fail('bad_setup')));
  if (body.consent !== true) fail('no_consent'); // NFR06
  const err = validateGoal(body.budget, body.goal); // BR13
  if (err) fail('bad_plan', err);
  const uid = await currentUserId();
  const ctx = await loadCtx(uid);
  if (!isEligible(ctx.txs, ctx.today)) fail('not_eligible'); // BR12
  const d = await db();
  const month = ctx.today.slice(0, 7);
  const [{ id }] = await d.query<{ id: number }>(
    `INSERT INTO allowance_plans (user_id, month, budget_b, goal_g, status) VALUES ($1,$2,$3,$4,'active')
     ON CONFLICT (user_id, month) DO UPDATE SET budget_b = EXCLUDED.budget_b, goal_g = EXCLUDED.goal_g, status = 'active' RETURNING id`,
    [uid, month, body.budget, body.goal]);
  await d.query('DELETE FROM planned_bills WHERE plan_id = $1', [id]);
  for (const b of ctx.bills) {
    const kept = bills.find((x) => x.id === b.id)?.kept ?? true;
    await d.query('INSERT INTO planned_bills (plan_id, bill_id, amount, kept) VALUES ($1,$2,$3,$4)', [id, b.id, b.amount, kept]);
  }
  await d.query('UPDATE users SET consent_at = $2 WHERE id = $1', [uid, ctx.now.toISOString()]);
  await logEvent(uid, 'allowance_setup_completed', {
    budget: body.budget, goal: body.goal, bills_kept: bills.filter((x) => x.kept).length,
    edited: body.edited === true, demo_date: ctx.today,
  });
  await persistDay(await loadCtx(uid));
  return { ok: true };
});
