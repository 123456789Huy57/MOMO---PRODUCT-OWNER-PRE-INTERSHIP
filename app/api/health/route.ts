import { fail } from '@/lib/api/errors';
import { route } from '@/lib/api/route';
import { db } from '@/lib/data';
import { errorKind, log } from '@/lib/log';
export const dynamic = 'force-dynamic';

/** 200 means the tables are there and the database answers; 503 means it does not. */
export const GET = route('health', async () => {
  const t = performance.now();
  try {
    await (await db()).query('SELECT 1');
  } catch (e) {
    log('error', { event: 'background', task: 'health', kind: errorKind(e) });
    fail('db_down');
  }
  return { ok: true, dbMs: Math.round(performance.now() - t), driver: process.env.DATABASE_URL ? 'neon' : 'pglite' };
});
