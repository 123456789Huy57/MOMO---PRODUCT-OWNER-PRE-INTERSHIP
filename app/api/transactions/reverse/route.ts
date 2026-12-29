import { MAX_ITEMS } from '@/lib/ai/types';
import { fail } from '@/lib/api/errors';
import { readBody } from '@/lib/api/input';
import { route } from '@/lib/api/route';
import { storeDay } from '@/lib/background';
import { loadCtx, openForWrite, save, today, type Ctx } from '@/lib/data';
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
  const ctx = await openForWrite(req, wanted.length), { uid } = ctx;
  const left = (ctx: Ctx) => wanted.filter((id) => !ctx.txs.some((t) => t.id === reversalId(uid, id)));
  const rows = left(ctx).map((id) => {
    const t = ctx.txs.find((x) => x.id === id) ?? fail('not_found');
    if (t.type !== 'manual' || t.source !== 'manual') fail('not_reversible');
    if (vnDate(t.occurredAt) !== ctx.today) fail('too_late');
    return { ...t, id: reversalId(uid, id), type: 'refund' as const, merchant: `Hoàn tác: ${t.merchant}`, notSpending: false };
  });
  if (rows.length === 0) return today(ctx);
  try {
    const after = await save(ctx, [insertRows(uid, rows)]);
    storeDay(after);
    return today(after);
  } catch (e) { // another request may have undone the same rows a moment earlier
    const now = await loadCtx(ctx.visitor);
    if (codeOf(e) !== '23505' || left(now).length) throw e;
    return today(now);
  }
});
