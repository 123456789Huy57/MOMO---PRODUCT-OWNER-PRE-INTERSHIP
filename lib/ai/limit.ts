import type { Db } from '../db/client';

/**
 * Limits how often /api/ai/parse may call Gemini. The endpoint is public and every call uses the
 * project's quota, so there is a limit per caller and one for the whole app. When either is used up
 * the sentence is read by the rules instead: the user still gets an answer, never an error.
 * Counters live in Postgres because serverless instances do not share memory.
 */
export interface Limits { callerMinute: number; callerDay: number; appMinute: number; appDay: number }

const env = (name: string, fallback: number) => {
  const raw = process.env[name]?.trim();
  const v = Number(raw);
  return raw && Number.isInteger(v) && v >= 0 ? v : fallback;
};

/** Read on every call, so a changed variable applies without a code change. AI_LIMIT_APP_DAY=0 turns Gemini off. */
export const limits = (): Limits => ({
  callerMinute: env('AI_LIMIT_CALLER_MINUTE', 6),
  callerDay: env('AI_LIMIT_CALLER_DAY', 60),
  appMinute: env('AI_LIMIT_APP_MINUTE', 12), // eval:ai already spaces calls 4.5 s apart, about 13 a minute
  appDay: env('AI_LIMIT_APP_DAY', 400),
});

/** Whether a sentence may be sent to Google at all. The quick-add screen tells the user. */
export const geminiOn = () => !!process.env.GEMINI_API_KEY && limits().appDay > 0 && limits().appMinute > 0;

export type LimitReason = 'limit_caller' | 'limit_app' | 'limit_unavailable';

/** Counter key for a caller: a hash that changes every day, so no IP address is stored. */
async function callerKey(ip: string, day: string) {
  const data = new TextEncoder().encode(`${day}|${process.env.CRON_SECRET ?? ''}|${ip}`);
  const hash = await crypto.subtle.digest('SHA-256', data);
  return [...new Uint8Array(hash)].slice(0, 12).map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** Vercel sets x-real-ip itself; the first x-forwarded-for entry is the fallback for other hosts. */
export function callerIp(headers: Headers): string {
  return headers.get('x-real-ip')?.trim() || headers.get('x-forwarded-for')?.split(',')[0].trim() || 'local';
}

/** New sets of demo data that one address may start in a day. A class or an office shares one address. */
export async function takeSet(open: () => Promise<Db>, ip: string, now = new Date(), max = env('DEMO_NEW_SETS_PER_DAY', 100)): Promise<boolean> {
  const day = now.toISOString().slice(0, 10);
  const [r] = await (await open()).query<{ used: number }>(
    'INSERT INTO ai_usage (slot, used) VALUES ($1, 1) ON CONFLICT (slot) DO UPDATE SET used = ai_usage.used + 1 RETURNING used', [`${day}|set|${await callerKey(ip, day)}`]);
  return Number(r.used) <= max;
}

/** Takes one turn. Returns null when Gemini may be called, or the reason it may not. */
export async function takeTurn(open: () => Promise<Db>, ip: string, now = new Date(), max = limits()): Promise<LimitReason | null> {
  try {
    const db = await open();
    const minute = now.toISOString().slice(0, 16), day = minute.slice(0, 10);
    const who = await callerKey(ip, day);
    const slots: { key: string; max: number; reason: LimitReason }[] = [
      { key: `${minute}|${who}`, max: max.callerMinute, reason: 'limit_caller' },
      { key: `${day}|${who}`, max: max.callerDay, reason: 'limit_caller' },
      { key: `${minute}|app`, max: max.appMinute, reason: 'limit_app' },
      { key: `${day}|app`, max: max.appDay, reason: 'limit_app' },
    ];
    const keys = slots.map((s) => s.key);
    // Look first: a refused call must not use up the turns left for the day.
    const seen = await db.query<{ slot: string; used: number }>('SELECT slot, used FROM ai_usage WHERE slot IN ($1,$2,$3,$4)', keys);
    const used = new Map(seen.map((r) => [r.slot, Number(r.used)]));
    const full = slots.find((s) => (used.get(s.key) ?? 0) >= s.max);
    if (full) return full.reason;
    // One atomic statement; two calls racing for the last turn get different counts back.
    const taken = await db.query<{ slot: string; used: number }>(
      `INSERT INTO ai_usage (slot) VALUES ($1),($2),($3),($4)
       ON CONFLICT (slot) DO UPDATE SET used = ai_usage.used + 1 RETURNING slot, used`, keys);
    const after = new Map(taken.map((r) => [r.slot, Number(r.used)]));
    return slots.find((s) => (after.get(s.key) ?? 0) > s.max)?.reason ?? null;
  } catch {
    return 'limit_unavailable'; // without a count the key is unprotected, so read with rules
  }
}
