import { fail } from '@/lib/api/errors';
import { isKeyOf, readBody } from '@/lib/api/input';
import { route } from '@/lib/api/route';
import { background, storeDay } from '@/lib/background';
import { estimateRow, loadCtx, logEvent, openForWrite, save } from '@/lib/data';
import { addDays, RANGE_MIDPOINT, reserveFor, reserveOf } from '@/lib/engine';

/** FR13 / BR11: weekly estimate of off-MoMo spending. */
export const POST = route('estimates', async (req: Request) => {
  const { range, skipped } = await readBody(req);
  if (skipped === true) {
    const ctx = await loadCtx();
    background('estimate_event', () => logEvent(ctx, 'allowance_estimate_answered', { range: 'skipped' }));
    return { ok: true, reserve: reserveFor(addDays(ctx.today, 1), ctx.estimates) }; // the latest answer stays (BR11)
  }
  if (!isKeyOf(RANGE_MIDPOINT, range)) fail('bad_range');
  const ctx = await openForWrite(req);
  storeDay(await save(ctx, [estimateRow(ctx.uid, ctx.today, range)]));
  background('estimate_event', () => logEvent(ctx, 'allowance_estimate_answered', { range }));
  return { ok: true, reserve: reserveOf(range) };
});
