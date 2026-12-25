import { currentUserId, db, loadCtx, logEvent, persistDay, today } from '@/lib/data';
import { tomorrowEstimate } from '@/lib/engine';
import { amount, readBody, text } from '@/lib/api/input';
import { route } from '@/lib/api/route';
import { advanceClock } from '@/lib/clock';

const LINE_TIMEOUT_MS = 300; // NFR03: past this the success screen shows without the line

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T | 'timeout'> {
  return Promise.race([p, new Promise<'timeout'>((r) => setTimeout(() => r('timeout'), ms))]);
}

export const POST = route('payments', async (req: Request) => {
  const t0 = performance.now();
  const body = await readBody(req);
  const paid = amount(body.amount, 50_000_000);
  const merchant = text(body.merchant, 60, 'Cửa hàng'), category = text(body.category, 40, 'Ăn uống');
  const type = body.type === 'paylater' ? 'paylater' : 'payment';
  const uid = await currentUserId();
  const before = await loadCtx(uid);
  const id = `${uid}-p${Date.now()}`;
  const d = await db();
  // 1. The payment itself (simulated). Nothing below may block or fail it.
  await d.query(
    `INSERT INTO transactions (id,user_id,amount,type,source,merchant,category,occurred_at) VALUES ($1,$2,$3,$4,'momo',$5,$6,$7)`,
    [id, uid, paid, type, merchant, category, before.now.toISOString()]);
  await advanceClock(uid, before.now, 60_000);
  const paidMs = performance.now() - t0;

  // 2. The allowance engine, with a hard time limit (FR06, FR09, NFR02, NFR03).
  const t1 = performance.now();
  const engine = (async () => {
    if (body.simulateSlowEngine === true) await new Promise((r) => setTimeout(r, 600));
    const ctx = await loadCtx(uid);
    if (!ctx.plan) return null;
    await persistDay(ctx);
    const r = today(ctx);
    return { remaining: Math.max(0, r.remaining), allowance: r.allowance, state: r.state, tomorrow: r.state === 'usedup' ? tomorrowEstimate(ctx.plan, ctx.txs, ctx.estimates, ctx.today) : null };
  })();
  const line = await withTimeout(engine, LINE_TIMEOUT_MS).catch(() => 'timeout' as const);
  const engineMs = performance.now() - t1;
  if (line && line !== 'timeout') {
    await logEvent(uid, 'allowance_success_line_viewed', { remaining: line.remaining, state: line.state, payment_amount: paid, demo_date: before.today });
  }
  return {
    id, amount: paid, merchant, at: before.now.toISOString(),
    line: line === 'timeout' ? null : line,
    timedOut: line === 'timeout',
    timing: { paymentMs: Math.round(paidMs), engineMs: Math.round(engineMs) },
  };
});
