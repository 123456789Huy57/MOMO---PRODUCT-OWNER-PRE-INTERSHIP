import { currentUserId, db, loadCtx, logEvent, persistDay, today } from '@/lib/data';
import { validateGoal } from '@/lib/engine';
import { fail } from '@/lib/api/errors';
import { isInt, readBody } from '@/lib/api/input';
import { route } from '@/lib/api/route';

/** FR15 / BR10: change budget or goal; also notification switches and turning the feature off. */
export const PATCH = route('plan', async (req: Request) => {
  const body = await readBody(req);
  const uid = await currentUserId();
  const ctx = await loadCtx(uid);
  const d = await db();
  const changes: Record<string, unknown> = {};
  if (typeof body.goodnewsOptOut === 'boolean') {
    await d.query('UPDATE users SET goodnews_opt_out = $2 WHERE id = $1', [uid, body.goodnewsOptOut]);
    changes.goodnews_opt_out = body.goodnewsOptOut;
  }
  if (typeof body.sundayOptOut === 'boolean') {
    await d.query('UPDATE users SET sunday_opt_out = $2 WHERE id = $1', [uid, body.sundayOptOut]);
    changes.sunday_opt_out = body.sundayOptOut;
  }
  if (body.off === true && ctx.plan) {
    await d.query(`UPDATE allowance_plans SET status = 'off' WHERE id = $1`, [ctx.plan.id]);
    await d.query('UPDATE users SET consent_at = NULL WHERE id = $1', [uid]);
    changes.off = true;
  }
  if (body.budget !== undefined || body.goal !== undefined) {
    if (!ctx.plan) fail('not_set_up');
    const budget = body.budget ?? ctx.plan.budget;
    const goal = body.goal ?? ctx.plan.goal;
    if (!isInt(budget) || !isInt(goal)) fail('bad_amount');
    const err = validateGoal(budget, goal);
    if (err) fail('bad_plan', err);
    if (budget !== ctx.plan.budget || goal !== ctx.plan.goal) {
      // BR10: keep what applied until yesterday. A second change on the same day keeps the first row.
      await d.query(
        `INSERT INTO plan_versions (plan_id, changed_on, budget_b, goal_g) VALUES ($1,$2,$3,$4)
         ON CONFLICT (plan_id, changed_on) DO NOTHING`,
        [ctx.plan.id, ctx.today, ctx.plan.budget, ctx.plan.goal]);
    }
    await d.query('UPDATE allowance_plans SET budget_b = $2, goal_g = $3 WHERE id = $1', [ctx.plan.id, budget, goal]);
    Object.assign(changes, { old: { budget: ctx.plan.budget, goal: ctx.plan.goal }, new: { budget, goal } });
  }
  await logEvent(uid, 'allowance_settings_changed', { ...changes, demo_date: ctx.today });
  const after = await loadCtx(uid);
  await persistDay(after);
  return { ok: true, today: today(after), goodnewsOptOut: after.user.goodnews_opt_out, sundayOptOut: after.user.sunday_opt_out };
});
