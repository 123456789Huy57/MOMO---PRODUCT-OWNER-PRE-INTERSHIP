import { fail, type ErrorCode } from './errors';

/** No request of this app needs more than a sentence of 500 characters or 10 items. */
export const MAX_BODY = 16 * 1024;

export type Json = Record<string, unknown>;
export const isObject = (v: unknown): v is Json => typeof v === 'object' && v !== null && !Array.isArray(v);
export const isInt = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v);

/** Counts bytes while reading: Content-Length may be missing or wrong. */
async function readText(req: Request, max: number): Promise<string> {
  if (Number(req.headers.get('content-length') ?? 0) > max) fail('too_large');
  if (!req.body) { // some browsers have no stream on a Request (embedded demo)
    const all = await req.arrayBuffer();
    if (all.byteLength > max) fail('too_large');
    return new TextDecoder().decode(all);
  }
  const reader = req.body.getReader(), decoder = new TextDecoder();
  let size = 0, text = '';
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return text + decoder.decode();
    size += value.byteLength;
    if (size > max) { await reader.cancel().catch(() => {}); fail('too_large'); }
    text += decoder.decode(value, { stream: true });
  }
}

/** The body as an object, or a clear refusal. */
export async function readBody(req: Request, max = MAX_BODY): Promise<Json> {
  const text = await readText(req, max);
  let v: unknown;
  try { v = JSON.parse(text); } catch { fail('bad_json'); }
  return isObject(v) ? v : fail('bad_json');
}

export function amount(v: unknown, max: number, code: ErrorCode = 'bad_amount'): number {
  return isInt(v) && v > 0 && v <= max ? v : fail(code);
}
export const text = (v: unknown, max: number, fallback: string) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : fallback);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** The key a client keeps for one payment. Tabs opened before 25/12/2026 send none and get a new one. */
export function idempotencyKey(req: Request): string {
  const key = req.headers.get('idempotency-key');
  if (key === null) return crypto.randomUUID();
  return UUID.test(key) ? key.toLowerCase() : fail('bad_key');
}

/** `in` also finds inherited names such as "toString", so ask for own keys only. */
export const isKeyOf = <T extends object>(o: T, k: unknown): k is keyof T => typeof k === 'string' && Object.hasOwn(o, k);
