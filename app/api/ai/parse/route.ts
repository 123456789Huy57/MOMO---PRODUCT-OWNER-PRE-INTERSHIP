import { fail } from '@/lib/api/errors';
import { readBody } from '@/lib/api/input';
import { route } from '@/lib/api/route';
import { callerIp, takeTurn } from '@/lib/ai/limit';
import { parseSpending } from '@/lib/ai/parse';
import { currentUserId, db, loadCtx, logEvent } from '@/lib/data';

/** Turns a typed sentence into proposed transactions. Nothing is saved here (the user confirms first). */
export const POST = route('ai/parse', async (req: Request) => {
  const body = await readBody(req);
  if (typeof body.text !== 'string' || !body.text.trim()) fail('bad_text');
  const text = body.text as string;
  const result = await parseSpending(text, body.mode === 'rules' ? 'rules' : 'auto', () => takeTurn(db, callerIp(req.headers)));
  try {
    const uid = await currentUserId();
    const ctx = await loadCtx(uid);
    await logEvent(uid, 'allowance_ai_parsed', {
      source: result.source, fallback: result.fallbackReason ?? null, items: result.items.length,
      warnings: result.warnings.length, latency_ms: result.latencyMs, chars: Math.min(text.length, 500), demo_date: ctx.today,
    });
  } catch { /* the user still gets the parsed items when logging fails */ }
  return result;
});
