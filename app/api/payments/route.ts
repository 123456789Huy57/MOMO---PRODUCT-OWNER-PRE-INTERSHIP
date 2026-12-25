import { amount, idempotencyKey, readBody, text } from '@/lib/api/input';
import { route } from '@/lib/api/route';
import { background } from '@/lib/background';
import { advanceClock } from '@/lib/clock';
import { currentUserId, loadCtx, logEvent, persistDay, today } from '@/lib/data';
import { tomorrowEstimate } from '@/lib/engine';
import { paymentId, saveOnce } from '@/lib/ledger';

const LINE_TIMEOUT_MS = 300; // NFR03: past this the success screen shows without the line

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T | 'timeout'> {
  return Promise.race([p, new Promise<'timeout'>((r) => setTimeout(() => r('timeout'), ms))]);
}

export const POST = route('payments', async (req: Request) => {
  const t0 = performance.now();
  const body = await readBody(req);
  const key = idempotencyKey(req);
  const paid = amount(body.amount, 50_000_000);
  const merchant = text(body.merchant, 60, 'Cửa hàng'), category = text(body.category, 40, 'Ăn uống');
  const type = body.type === 'paylater' ? 'paylater' : 'payment';
  const uid = await currentUserId();
  const before = await loadCtx(uid);
  const id = paymentId(uid, key);
  // 1. The payment itself (simulated), saved once however often the request is sent. Nothing below may block or fail it.
  const { replayed } = await saveOnce(before, id,
    [{ id, amount: paid, type, source: 'momo', merchant, category, occurredAt: before.now.toISOString() }],
    [advanceClock(uid, before.now, 60_000)]);
  const paidMs = performance.now() - t0;

  // 2. The allowance engine, with a hard time limit (FR06, FR09, NFR02, NFR03).
  const t1 = performance.now();
  let at = before.now.toISOString();
  const engine = (async () => {
    if (body.simulateSlowEngine === true) await new Promise((r) => setTimeout(r, 600));
    const ctx = await loadCtx(uid);
    at = ctx.txs.find((t) => t.id === id)?.occurredAt ?? at;
    if (!ctx.plan) return null;
    await persistDay(ctx);
    const r = today(ctx);
    return { remaining: Math.max(0, r.remaining), allowance: r.allowance, state: r.state, tomorrow: r.state === 'usedup' ? tomorrowEstimate(ctx.plan, ctx.txs, ctx.estimates, ctx.today) : null };
  })();
  const line = await withTimeout(engine.catch(() => 'timeout' as const), LINE_TIMEOUT_MS);
  const engineMs = performance.now() - t1;
  if (line && line !== 'timeout' && !replayed) {
    background('success_line_event', () => logEvent(uid, 'allowance_success_line_viewed', { remaining: line.remaining, state: line.state, payment_amount: paid, demo_date: before.today }));
  }
  return {
    id, amount: paid, merchant, at, replayed,
    line: line === 'timeout' ? null : line,
    timedOut: line === 'timeout',
    timing: { paymentMs: Math.round(paidMs), engineMs: Math.round(engineMs) },
  };
});
