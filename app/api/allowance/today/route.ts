import { route } from '@/lib/api/route';
import { loadCtx, today } from '@/lib/data';
import { tomorrowEstimate } from '@/lib/engine';
export const dynamic = 'force-dynamic';

export const GET = route('allowance/today', async () => {
  const ctx = await loadCtx();
  const t = today(ctx);
  return { ...t, tomorrow: t.state === 'usedup' ? tomorrowEstimate(ctx.plan, ctx.txs, ctx.estimates, ctx.today) : null };
});
