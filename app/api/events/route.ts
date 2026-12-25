import { fail } from '@/lib/api/errors';
import { readBody } from '@/lib/api/input';
import { route } from '@/lib/api/route';
import { loadCtx, logEvent } from '@/lib/data';
import { clientEvent } from '@/lib/events';

export const POST = route('events', async (req: Request) => {
  const body = await readBody(req);
  const e = clientEvent(body.name, body.props) ?? fail('bad_event');
  await logEvent(await loadCtx(), e.name, e.props);
  return { ok: true };
});
