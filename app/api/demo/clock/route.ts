import { cookies } from 'next/headers';
import { currentUserId, db, loadCtx, PERSONAS } from '@/lib/data';
import { runNightly } from '@/lib/jobs';
import { seed } from '@/lib/seed';
import { addDays, weekday } from '@/lib/engine';
import { fail } from '@/lib/api/errors';
import { readBody } from '@/lib/api/input';
import { route } from '@/lib/api/route';

const vnInstant = (date: string, time: string) => new Date(`${date}T${time}:00+07:00`).toISOString();

/** Demo tools only: switch persona, move the clock, reset the data. */
export const POST = route('demo/clock', async (req: Request) => {
  if (process.env.DEMO_TOOLS === 'off') fail('demo_off');
  const body = await readBody(req);
  const d = await db();
  if (body.action === 'persona') {
    if (!(PERSONAS as readonly string[]).includes(String(body.persona))) fail('bad_action');
    (await cookies()).set('uid', String(body.persona), { path: '/', sameSite: 'lax' });
    return { ok: true };
  }
  if (body.action === 'reset') {
    await seed(d);
    return { ok: true };
  }
  const uid = await currentUserId();
  const ctx = await loadCtx(uid);
  if (body.action === 'next-day') {
    const next = addDays(ctx.today, 1);
    await d.query('UPDATE users SET demo_now = $2 WHERE id = $1', [uid, vnInstant(next, '08:00')]);
    const job = await runNightly(uid);
    return { ok: true, date: next, job };
  }
  if (body.action === 'sunday-evening') {
    const wd = weekday(ctx.today);
    const sunday = addDays(ctx.today, wd === 0 ? 0 : 7 - wd);
    // Walk day by day so each midnight job runs, as it would in production.
    for (let day = addDays(ctx.today, 1); day <= sunday; day = addDays(day, 1)) {
      await d.query('UPDATE users SET demo_now = $2 WHERE id = $1', [uid, vnInstant(day, '08:00')]);
      await runNightly(uid);
    }
    await d.query('UPDATE users SET demo_now = $2 WHERE id = $1', [uid, vnInstant(sunday, '19:00')]);
    return { ok: true, date: sunday };
  }
  return fail('bad_action');
});
