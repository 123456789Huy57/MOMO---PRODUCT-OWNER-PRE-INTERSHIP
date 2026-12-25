import { currentUserId, db, loadCtx, logEvent, persistDay, today } from '@/lib/data';
import { fail } from '@/lib/api/errors';
import { readBody } from '@/lib/api/input';
import { route } from '@/lib/api/route';

/** FR12: mark a transfer to another person as "not spending" (BR03). */
export const PATCH = route('transactions/[id]', async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const { id } = await params;
  const body = await readBody(req);
  if (typeof body.notSpending !== 'boolean') fail('bad_action');
  const uid = await currentUserId();
  const d = await db();
  const rows = await d.query<{ type: string; amount: string }>('SELECT type, amount FROM transactions WHERE id = $1 AND user_id = $2', [id, uid]);
  if (!rows.length) fail('not_found');
  if (rows[0].type !== 'transfer_out') fail('not_transfer');
  await d.query('UPDATE transactions SET not_spending = $3 WHERE id = $1 AND user_id = $2', [id, uid, body.notSpending]);
  const ctx = await loadCtx(uid);
  await logEvent(uid, 'allowance_not_spending', { amount: Number(rows[0].amount), value: body.notSpending, demo_date: ctx.today });
  await persistDay(ctx);
  return today(ctx);
});
