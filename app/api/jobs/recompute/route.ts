import { fail } from '@/lib/api/errors';
import { route } from '@/lib/api/route';
import { loadCtx } from '@/lib/data';
import { addDays } from '@/lib/engine';
import { nights } from '@/lib/jobs';
import { PERSONAS } from '@/lib/personas';
export const dynamic = 'force-dynamic';

/**
 * Vercel Cron calls GET at 17:00 UTC = 00:00 Asia/Ho_Chi_Minh (see vercel.json). Every visitor has a
 * demo clock and runs this job with the "next day" button, so the scheduled call computes the three
 * personas as a check and stores nothing.
 */
export const GET = route('jobs/recompute', async (req: Request) => {
  const secret = process.env.CRON_SECRET;
  // Without a secret the address is open only on a developer's machine, never on the deployed app.
  if (secret ? req.headers.get('authorization') !== `Bearer ${secret}` : process.env.VERCEL_ENV === 'production') fail('unauthorized');
  const result = await Promise.all(PERSONAS.map(async (persona) => {
    const ctx = await loadCtx({ persona, uid: null });
    return { user: persona, nights: nights(ctx, addDays(ctx.today, 1)).results };
  }));
  return { result };
});
