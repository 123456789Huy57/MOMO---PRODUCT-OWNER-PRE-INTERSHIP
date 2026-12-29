import { CATEGORIES, CATEGORY_LABEL, MAX_AMOUNT, MAX_ITEMS, type Category } from '@/lib/ai/types';
import { fail } from '@/lib/api/errors';
import { amount, idempotencyKey, isInt, isObject, readBody, text } from '@/lib/api/input';
import { route } from '@/lib/api/route';
import { background, storeDay } from '@/lib/background';
import { advanceClock } from '@/lib/clock';
import { logEvent, openForWrite, today, type Ctx, type LedgerTx } from '@/lib/data';
import { checkBill, itemId, saveOnce } from '@/lib/ledger';

const count = (v: unknown) => (isInt(v) && v >= 0 && v <= 100 ? v : null);

/**
 * FR11: add off-MoMo spending. Accepts one amount (manual form) or a confirmed list from the
 * typed-sentence flow. Only items the user confirmed reach this endpoint. The list is saved whole or not at all.
 */
export const POST = route('transactions/quick-add', async (req: Request) => {
  const body = await readBody(req);
  const key = idempotencyKey(req);
  const raw = Array.isArray(body.items) ? body.items : [{ amount: body.amount, method: body.method, billId: body.billId, paidInFull: body.paidInFull }];
  if (raw.length === 0 || raw.length > MAX_ITEMS) fail('bad_items');
  const items = raw.map((it) => {
    if (!isObject(it)) fail('bad_items');
    const method = it.method === 'bank' ? 'Chuyển khoản ngân hàng' : 'Tiền mặt', label = text(it.label, 60, '');
    if (it.billId !== undefined && it.billId !== null && typeof it.billId !== 'string') fail('bad_items');
    return {
      billId: (it.billId as string | null | undefined) ?? null, inFull: it.paidInFull === true, amount: amount(it.amount, MAX_AMOUNT), merchant: label ? `${label} (${method.toLowerCase()})` : method,
      category: CATEGORIES.includes(it.category as Category) ? CATEGORY_LABEL[it.category as Category] : 'Khác',
    };
  });
  const ctx = await openForWrite(req, items.length), { uid } = ctx;
  const bills = items.filter((it) => it.billId !== null);
  if (new Set(bills.map((it) => it.billId)).size < bills.length) fail('bad_bill'); // one payment settles one bill
  // BR05: checked again right before writing, on data nobody changed in between.
  const check = bills.length ? (c: Ctx) => bills.forEach((it) => checkBill(c, it.billId!, it.amount, it.inFull)) : undefined;
  const rows: LedgerTx[] = items.map(({ inFull: _, ...it }, i) => ({ ...it, id: itemId(uid, key, i), type: 'manual', source: 'manual', occurredAt: ctx.now.toISOString() }));
  const { ctx: after, replayed } = await saveOnce(ctx, itemId(uid, key, 0).slice(0, -1), rows, [advanceClock(uid, ctx.now, 60_000)], check);
  const total = items.reduce((s, it) => s + it.amount, 0);
  if (!replayed) {
    storeDay(after);
    background('quick_add_event', () => (body.flow === 'sentence'
      ? logEvent(ctx, 'allowance_ai_confirmed', {
        items: items.length, total, bills: bills.length, proposed: count(body.proposed), edited: count(body.edited) ?? 0, removed: count(body.removed) ?? 0,
        source: body.source === 'gemini' || body.source === 'rules' ? body.source : null,
      })
      : logEvent(ctx, 'allowance_quick_add', { amount: total, method: body.method === 'bank' ? 'bank' : 'cash', bills: bills.length })));
  }
  const now = today(after);
  return { ...now, ids: rows.map((r) => r.id), total, replayed, inReserve: now.state !== 'notsetup' && !replayed && bills.length === 0 && now.spentToday === today(ctx).spentToday }; // BR11
});
