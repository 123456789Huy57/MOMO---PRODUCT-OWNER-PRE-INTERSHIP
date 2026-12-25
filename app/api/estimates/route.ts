import { fail } from '@/lib/api/errors';
import { isKeyOf, readBody } from '@/lib/api/input';
import { route } from '@/lib/api/route';
import { currentUserId, db, loadCtx, logEvent } from '@/lib/data';
import { RANGE_MIDPOINT } from '@/lib/engine';

/** FR13 / BR11: weekly estimate of off-MoMo spending. */
export const POST = route('estimates', async (req: Request) => {
  const body = await readBody(req);
  const range = body.range;
  if (body.skipped !== true && !isKeyOf(RANGE_MIDPOINT, range)) fail('bad_range');
  const uid = await currentUserId();
  const ctx = await loadCtx(uid);
  if (body.skipped === true || !isKeyOf(RANGE_MIDPOINT, range)) {
    await logEvent(uid, 'allowance_estimate_answered', { range: 'skipped', demo_date: ctx.today });
    return { ok: true, reserve: 0 };
  }
  const reserve = Math.floor(RANGE_MIDPOINT[range] / 7);
  const d = await db();
  await d.query(
    `INSERT INTO weekly_estimates (user_id, answered_on, range, reserve_e) VALUES ($1,$2,$3,$4)
     ON CONFLICT (user_id, answered_on) DO UPDATE SET range = EXCLUDED.range, reserve_e = EXCLUDED.reserve_e`,
    [uid, ctx.today, range, reserve]);
  await logEvent(uid, 'allowance_estimate_answered', { range, demo_date: ctx.today });
  return { ok: true, reserve };
});
