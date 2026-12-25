import { fail } from '@/lib/api/errors';
import { readBody } from '@/lib/api/input';
import { route } from '@/lib/api/route';
import { background, storeDay } from '@/lib/background';
import { logEvent, openForWrite, save, today } from '@/lib/data';

/** FR12: mark a transfer to another person as "not spending" (BR03). The mark is stored as a copy of the row, see lib/data.ts. */
export const PATCH = route('transactions/[id]', async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const id = decodeURIComponent((await params).id);
  const { notSpending } = await readBody(req);
  if (typeof notSpending !== 'boolean') fail('bad_action');
  const ctx = await openForWrite(req, 1);
  const t = ctx.txs.find((x) => x.id === id) ?? fail('not_found');
  if (t.type !== 'transfer_out') fail('not_transfer');
  const after = await save(ctx, [{
    sql: `INSERT INTO transactions (id,user_id,amount,type,source,merchant,category,not_spending,occurred_at) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
      ON CONFLICT (id) DO UPDATE SET not_spending = EXCLUDED.not_spending`,
    params: [`${ctx.uid}:o:${t.id}`, ctx.uid, t.amount, t.type, t.source, t.merchant, t.category, notSpending, t.occurredAt],
  }]);
  storeDay(after);
  background('mark_event', () => logEvent(ctx, 'allowance_not_spending', { amount: t.amount, value: notSpending }));
  return today(after);
});
