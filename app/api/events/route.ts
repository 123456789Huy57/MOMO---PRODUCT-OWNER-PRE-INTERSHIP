import { fail } from '@/lib/api/errors';
import { readBody } from '@/lib/api/input';
import { route } from '@/lib/api/route';
import { currentUserId, loadCtx, logEvent } from '@/lib/data';
import { clientEvent } from '@/lib/events';

export const POST = route('events', async (req: Request) => {
  const body = await readBody(req);
  const e = clientEvent(body.name, body.props) ?? fail('bad_event');
  const uid = await currentUserId();
  const ctx = await loadCtx(uid);
  await logEvent(uid, e.name, { ...e.props, demo_date: ctx.today });
  return { ok: true };
});
