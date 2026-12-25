import { fail } from '@/lib/api/errors';
import { route } from '@/lib/api/route';
import { runNightly } from '@/lib/jobs';
export const dynamic = 'force-dynamic';

// Vercel Cron calls GET at 17:00 UTC = 00:00 Asia/Ho_Chi_Minh (see vercel.json).
export const GET = route('jobs/recompute', async (req: Request) => {
  const secret = process.env.CRON_SECRET;
  // Without a secret the address is open only on a developer's machine, never on the deployed app.
  if (secret ? req.headers.get('authorization') !== `Bearer ${secret}` : process.env.VERCEL_ENV === 'production') fail('unauthorized');
  return { result: await runNightly() };
});
