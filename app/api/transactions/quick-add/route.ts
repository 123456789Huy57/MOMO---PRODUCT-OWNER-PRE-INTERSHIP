import { CATEGORIES, CATEGORY_LABEL, MAX_AMOUNT, MAX_ITEMS, type Category } from '@/lib/ai/types';
import { fail } from '@/lib/api/errors';
import { amount, idempotencyKey, isInt, isObject, readBody, text } from '@/lib/api/input';
import { route } from '@/lib/api/route';
import { background, storeDay } from '@/lib/background';
import { advanceClock } from '@/lib/clock';
import { logEvent, openForWrite, today, type LedgerTx } from '@/lib/data';
import { itemId, saveOnce } from '@/lib/ledger';

const count = (v: unknown) => (isInt(v) && v >= 0 && v <= 100 ? v : null);

/**
 * FR11: add off-MoMo spending. Accepts one amount (manual form) or a confirmed list from the
 * typed-sentence flow. Only items the user confirmed reach this endpoint. The list is saved whole or not at all.
 */
export const POST = route('transactions/quick-add', async (req: Request) => {
  const body = await readBody(req);
  const key = idempotencyKey(req);
  const raw = Array.isArray(body.items) ? body.items : [{ amount: body.amount, method: body.method }];
  if (raw.length === 0 || raw.length > MAX_ITEMS) fail('bad_items');
  const items = raw.map((it) => {
    if (!isObject(it)) fail('bad_items');
    const method = it.method === 'bank' ? 'Chuyển khoản ngân hàng' : 'Tiền mặt', label = text(it.label, 60, '');
    return {
      amount: amount(it.amount, MAX_AMOUNT), merchant: label ? `${label} (${method.toLowerCase()})` : method,
      category: CATEGORIES.includes(it.category as Category) ? CATEGORY_LABEL[it.category as Category] : 'Khác',
    };
  });
  const ctx = await openForWrite(req, items.length), { uid } = ctx;
  const rows: LedgerTx[] = items.map((it, i) => ({ ...it, id: itemId(uid, key, i), type: 'manual', source: 'manual', occurredAt: ctx.now.toISOString() }));
  const { ctx: after, replayed } = await saveOnce(ctx, itemId(uid, key, 0).slice(0, -1), rows, [advanceClock(uid, ctx.now, 60_000)]);
  const total = items.reduce((s, it) => s + it.amount, 0);
  if (!replayed) {
    storeDay(after);
    background('quick_add_event', () => (body.flow === 'sentence'
      ? logEvent(ctx, 'allowance_ai_confirmed', {
        items: items.length, total, proposed: count(body.proposed), edited: count(body.edited) ?? 0, removed: count(body.removed) ?? 0,
        source: body.source === 'gemini' || body.source === 'rules' ? body.source : null,
      })
      : logEvent(ctx, 'allowance_quick_add', { amount: total, method: body.method === 'bank' ? 'bank' : 'cash' })));
  }
  const now = today(after);
  return { ...now, ids: rows.map((r) => r.id), total, replayed, inReserve: now.state !== 'notsetup' && !replayed && now.spentToday === today(ctx).spentToday }; // BR11
});
