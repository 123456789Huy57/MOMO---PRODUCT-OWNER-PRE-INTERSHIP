import { fail } from '@/lib/api/errors';
import { isInt, readBody } from '@/lib/api/input';
import { route } from '@/lib/api/route';
import { background, storeDay } from '@/lib/background';
import { logEvent, openForWrite, save, today, versionRow } from '@/lib/data';
import type { Stmt } from '@/lib/db/client';
import { validateGoal } from '@/lib/engine';

/** FR15 / BR10: change budget or goal; also notification switches and turning the feature off. */
export const PATCH = route('plan', async (req: Request) => {
  const body = await readBody(req);
  const ctx = await openForWrite(req), { uid, plan } = ctx;
  const stmts: Stmt[] = [], changes: Record<string, unknown> = {};
  if (typeof body.goodnewsOptOut === 'boolean') {
    stmts.push({ sql: 'UPDATE users SET goodnews_opt_out = $2 WHERE id = $1', params: [uid, body.goodnewsOptOut] });
    changes.goodnews_opt_out = body.goodnewsOptOut;
  }
  if (typeof body.sundayOptOut === 'boolean') {
    stmts.push({ sql: 'UPDATE users SET sunday_opt_out = $2 WHERE id = $1', params: [uid, body.sundayOptOut] });
    changes.sunday_opt_out = body.sundayOptOut;
  }
  if (body.budget !== undefined || body.goal !== undefined) {
    if (!plan) fail('not_set_up');
    const budget = body.budget ?? plan.budget, goal = body.goal ?? plan.goal;
    if (!isInt(budget) || !isInt(goal)) fail('bad_amount');
    const err = validateGoal(budget, goal);
    if (err) fail('bad_plan', err);
    if (budget !== plan.budget || goal !== plan.goal) {
      stmts.push(versionRow(uid, ctx.today, plan));
      stmts.push({ sql: 'UPDATE allowance_plans SET budget_b = $3, goal_g = $4 WHERE user_id = $1 AND month = $2', params: [uid, plan.month, budget, goal] });
    }
    Object.assign(changes, { old: { budget: plan.budget, goal: plan.goal }, new: { budget, goal } });
  }
  if (body.off === true && plan) {
    stmts.push({ sql: `UPDATE allowance_plans SET status = 'off' WHERE user_id = $1 AND month = $2`, params: [uid, plan.month] });
    stmts.push({ sql: 'UPDATE users SET consent_at = NULL WHERE id = $1', params: [uid] });
    changes.off = true;
  }
  const after = await save(ctx, stmts);
  storeDay(after);
  background('settings_event', () => logEvent(ctx, 'allowance_settings_changed', changes));
  return { ok: true, today: today(after), goodnewsOptOut: after.goodnewsOptOut, sundayOptOut: after.sundayOptOut };
});
