import { fail } from '@/lib/api/errors';
import { readBody } from '@/lib/api/input';
import { route } from '@/lib/api/route';
import { callerIp, takeTurn } from '@/lib/ai/limit';
import { parseSpending } from '@/lib/ai/parse';
import { background } from '@/lib/background';
import { db, loadCtx, logEvent } from '@/lib/data';
import { currentVisitor } from '@/lib/visitor';

/** Turns a typed sentence into proposed transactions. Nothing is saved here (the user confirms first). */
export const POST = route('ai/parse', async (req: Request) => {
  const body = await readBody(req);
  if (typeof body.text !== 'string' || !body.text.trim()) fail('bad_text');
  const text = body.text as string;
  const result = await parseSpending(text, body.mode === 'rules' ? 'rules' : 'auto', () => takeTurn(db, callerIp(req.headers)));
  const who = await currentVisitor(); // cookies cannot be read after the response
  background('parsed_event', async () => logEvent(await loadCtx(who), 'allowance_ai_parsed', {
    source: result.source, fallback: result.fallbackReason ?? null, items: result.items.length,
    warnings: result.warnings.length, latency_ms: result.latencyMs, chars: Math.min(text.length, 500),
  }));
  return result;
});
