import { fail } from '@/lib/api/errors';
import { readBody } from '@/lib/api/input';
import { route } from '@/lib/api/route';
import { setClock } from '@/lib/clock';
import { openForWrite, save } from '@/lib/data';
import { addDays, weekday } from '@/lib/engine';
import { nights } from '@/lib/jobs';
import { isPersona } from '@/lib/personas';
import { choosePersona, startOver } from '@/lib/visitor';

const vnInstant = (date: string, time: string) => new Date(`${date}T${time}:00+07:00`).toISOString();

/** Demo tools only: switch persona, move the clock, start over. They change the data of this visitor and nobody else's. */
export const POST = route('demo/clock', async (req: Request) => {
  if (process.env.DEMO_TOOLS === 'off') fail('demo_off');
  const body = await readBody(req);
  if (body.action === 'persona') {
    if (!isPersona(body.persona)) fail('bad_action');
    await choosePersona(body.persona);
    return { ok: true };
  }
  if (body.action === 'reset') {
    await startOver();
    return { ok: true };
  }
  if (body.action !== 'next-day' && body.action !== 'sunday-evening') fail('bad_action');
  const ctx = await openForWrite(req);
  const wd = weekday(ctx.today);
  const [date, time] = body.action === 'next-day' ? [addDays(ctx.today, 1), '08:00'] : [addDays(ctx.today, wd === 0 ? 0 : 7 - wd), '19:00'];
  // Every midnight on the way runs its job, as it would in production.
  const { stmts, results } = nights(ctx, date);
  await save(ctx, [...stmts, setClock(ctx.uid, vnInstant(date, time))]);
  return { ok: true, date, job: results };
});
