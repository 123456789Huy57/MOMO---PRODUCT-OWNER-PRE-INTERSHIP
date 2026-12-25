import { currentUserId, db, loadCtx, logEvent, persistDay, today } from '@/lib/data';
import { advanceClock } from '@/lib/clock';
import { fail } from '@/lib/api/errors';
import { amount, isInt, isObject, readBody, text } from '@/lib/api/input';
import { route } from '@/lib/api/route';
import { CATEGORIES, CATEGORY_LABEL, MAX_AMOUNT, MAX_ITEMS, type Category } from '@/lib/ai/types';

interface Item { amount: number; label?: unknown; category?: unknown; method?: unknown }

const count = (v: unknown) => (isInt(v) && v >= 0 && v <= 100 ? v : null);

/**
 * FR11: add off-MoMo spending. Accepts one amount (manual form) or a confirmed list from the
 * typed-sentence flow. Only items the user confirmed reach this endpoint.
 */
export const POST = route('transactions/quick-add', async (req: Request) => {
  const body = await readBody(req);
  const raw = Array.isArray(body.items) ? body.items : [{ amount: body.amount, method: body.method }];
  if (raw.length === 0 || raw.length > MAX_ITEMS) fail('bad_items');
  const items: Item[] = raw.map((it) => (isObject(it) ? { ...it, amount: amount(it.amount, MAX_AMOUNT) } : fail('bad_items')));
  const uid = await currentUserId();
  const ctx = await loadCtx(uid);
  const d = await db();
  const stamp = Date.now();
  for (const [i, it] of items.entries()) {
    const method = it.method === 'bank' ? 'Chuyển khoản ngân hàng' : 'Tiền mặt';
    const cat = CATEGORIES.includes(it.category as Category) ? CATEGORY_LABEL[it.category as Category] : 'Khác';
    const label = text(it.label, 60, '') ? `${text(it.label, 60, '')} (${method.toLowerCase()})` : method;
    await d.query(
      `INSERT INTO transactions (id,user_id,amount,type,source,merchant,category,occurred_at) VALUES ($1,$2,$3,'manual','manual',$4,$5,$6)`,
      [`${uid}-m${stamp}-${i}`, uid, it.amount, label, cat, ctx.now.toISOString()]);
  }
  await advanceClock(uid, ctx.now, 60_000);
  const total = items.reduce((s, it) => s + it.amount, 0);
  if (body.flow === 'sentence') {
    await logEvent(uid, 'allowance_ai_confirmed', {
      items: items.length, total, proposed: count(body.proposed), edited: count(body.edited) ?? 0, removed: count(body.removed) ?? 0,
      source: body.source === 'gemini' || body.source === 'rules' ? body.source : null, demo_date: ctx.today,
    });
  } else {
    await logEvent(uid, 'allowance_quick_add', { amount: total, method: items[0].method === 'bank' ? 'bank' : 'cash', demo_date: ctx.today });
  }
  const after = await loadCtx(uid);
  await persistDay(after);
  return today(after);
});
