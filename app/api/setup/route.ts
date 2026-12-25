import { fail } from '@/lib/api/errors';
import { isInt, isObject, readBody } from '@/lib/api/input';
import { route } from '@/lib/api/route';
import { background, storeDay } from '@/lib/background';
import { keepBill, logEvent, openForWrite, save } from '@/lib/data';
import { isEligible, validateGoal } from '@/lib/engine';

export const POST = route('setup', async (req: Request) => {
  const body = await readBody(req);
  const { budget, goal } = body;
  if (!isInt(budget) || !isInt(goal) || !Array.isArray(body.bills) || body.bills.length > 50) fail('bad_setup');
  const bills = (body.bills as unknown[]).map((b) => (isObject(b) && typeof b.id === 'string' && typeof b.kept === 'boolean' ? { id: b.id, kept: b.kept } : fail('bad_setup')));
  if (body.consent !== true) fail('no_consent'); // NFR06
  const err = validateGoal(budget, goal); // BR13
  if (err) fail('bad_plan', err);
  const ctx = await openForWrite(req), { uid } = ctx, month = ctx.today.slice(0, 7);
  if (!isEligible(ctx.txs, ctx.today)) fail('not_eligible'); // BR12
  const kept = ctx.bills.map((b) => ({ id: b.id, amount: b.amount, kept: bills.find((x) => x.id === b.id)?.kept ?? true }));
  const after = await save(ctx, [
    {
      sql: `INSERT INTO allowance_plans (user_id, month, budget_b, goal_g, status) VALUES ($1,$2,$3,$4,'active')
        ON CONFLICT (user_id, month) DO UPDATE SET budget_b = EXCLUDED.budget_b, goal_g = EXCLUDED.goal_g, status = 'active'`,
      params: [uid, month, budget, goal],
    },
    ...kept.map((b) => { const s = keepBill(uid, month, b); return { ...s, sql: s.sql.replace('DO NOTHING', 'DO UPDATE SET kept = EXCLUDED.kept, amount = EXCLUDED.amount') }; }),
    { sql: 'UPDATE users SET consent_at = $2 WHERE id = $1', params: [uid, ctx.now.toISOString()] },
  ]);
  storeDay(after);
  background('setup_event', () => logEvent(ctx, 'allowance_setup_completed', { budget, goal, bills_kept: bills.filter((x) => x.kept).length, edited: body.edited === true }));
  return { ok: true };
});
