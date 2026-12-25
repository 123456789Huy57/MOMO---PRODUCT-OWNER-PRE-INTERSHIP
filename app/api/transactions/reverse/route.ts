import { MAX_ITEMS } from '@/lib/ai/types';
import { fail } from '@/lib/api/errors';
import { readBody } from '@/lib/api/input';
import { route } from '@/lib/api/route';
import { currentUserId, db, loadCtx, persistDay, today, type Ctx } from '@/lib/data';
import { codeOf } from '@/lib/db/setup';
import { vnDate } from '@/lib/engine';
import { insertRows, reversalId } from '@/lib/ledger';

/**
 * Undo spending the user typed in, on the same day. The original row stays; an opposite row dated at
 * the same moment brings the day back to where it was (BR02). Undoing twice has the effect of once.
 */
export const POST = route('transactions/reverse', async (req: Request) => {
  const { ids } = await readBody(req);
  if (!Array.isArray(ids) || ids.length === 0 || ids.length > MAX_ITEMS || !ids.every((x) => typeof x === 'string')) fail('bad_items');
  const wanted = [...new Set(ids as string[])];
  const uid = await currentUserId();
  const left = (ctx: Ctx) => wanted.filter((id) => !ctx.txs.some((t) => t.id === reversalId(uid, id)));
  const ctx = await loadCtx(uid);
  const rows = left(ctx).map((id) => {
    const t = ctx.txs.find((x) => x.id === id) ?? fail('not_found');
    if (t.type !== 'manual' || t.source !== 'manual' || t.billId) fail('not_reversible');
    if (vnDate(t.occurredAt) !== ctx.today) fail('too_late');
    return { ...t, id: reversalId(uid, id), type: 'refund' as const, merchant: `Hoàn tác: ${t.merchant}` };
  });
  if (rows.length) {
    try { await (await db()).batch([insertRows(uid, rows)]); } catch (e) {
      if (codeOf(e) !== '23505' || left(await loadCtx(uid)).length) throw e; // someone else undid the same rows
    }
  }
  const after = await loadCtx(uid);
  await persistDay(after);
  return today(after);
});
