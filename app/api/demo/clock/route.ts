import { fail } from '@/lib/api/errors';
import { readBody } from '@/lib/api/input';
import { route } from '@/lib/api/route';
import { setClock } from '@/lib/clock';
import { openForWrite, save } from '@/lib/data';
import { addDays, addMonths, weekday } from '@/lib/engine';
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
  const { action } = body;
  if (action !== 'next-day' && action !== 'sunday-evening' && action !== 'next-month') fail('bad_action');
  const ctx = await openForWrite(req);
  const wd = weekday(ctx.today);
  const [date, time] = action === 'next-day' ? [addDays(ctx.today, 1), '08:00']
    : action === 'next-month' ? [`${addMonths(ctx.today.slice(0, 7), 1)}-01`, '08:00']
    : [addDays(ctx.today, wd === 0 ? 0 : 7 - wd), '19:00'];
  // Every midnight on the way runs its job, as it would in production.
  const { stmts, results } = nights(ctx, date);
  await save(ctx, [...stmts, setClock(ctx.uid, vnInstant(date, time))]);
  return { ok: true, date, job: results };
});
