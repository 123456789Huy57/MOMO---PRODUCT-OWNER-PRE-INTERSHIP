import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { callerIp, geminiOn, limits, takeTurn, type Limits } from '../../lib/ai/limit';
import { parseSpending } from '../../lib/ai/parse';
import { getDb, type Db } from '../../lib/db/client';

let db: Db;
const open = async () => db;
const at = (s: string) => new Date(`2026-12-25T${s}Z`);
const MAX: Limits = { callerMinute: 2, callerDay: 4, appMinute: 3, appDay: 6 };

beforeAll(async () => { process.env.PGLITE_DIR = 'memory'; db = await getDb(); }, 30_000);
beforeEach(async () => { await db.query('DELETE FROM ai_usage'); });
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

describe('limit on Gemini calls', () => {
  it('stops one caller at the minute limit; others and the next minute still go through', async () => {
    expect(await takeTurn(open, 'a', at('09:00:01'), MAX)).toBeNull();
    expect(await takeTurn(open, 'a', at('09:00:02'), MAX)).toBeNull();
    expect(await takeTurn(open, 'a', at('09:00:03'), MAX)).toBe('limit_caller');
    expect(await takeTurn(open, 'b', at('09:00:04'), MAX)).toBeNull();
    expect(await takeTurn(open, 'a', at('09:01:00'), MAX)).toBeNull();
  });
  it('a refused call does not use up the day', async () => {
    for (let i = 0; i < 10; i++) await takeTurn(open, 'a', at('09:00:00'), MAX);
    expect(await takeTurn(open, 'a', at('09:01:00'), MAX)).toBeNull();
    expect(await takeTurn(open, 'a', at('09:01:01'), MAX)).toBeNull();
    expect(await takeTurn(open, 'a', at('09:02:00'), MAX)).toBe('limit_caller'); // 4 a day
  });
  it('stops the whole app per minute and per day, whoever calls', async () => {
    for (const ip of ['a', 'b', 'c']) expect(await takeTurn(open, ip, at('09:00:00'), MAX)).toBeNull();
    expect(await takeTurn(open, 'd', at('09:00:30'), MAX)).toBe('limit_app');
    for (const ip of ['d', 'e', 'f']) expect(await takeTurn(open, ip, at('09:01:00'), MAX)).toBeNull();
    expect(await takeTurn(open, 'g', at('09:02:00'), MAX)).toBe('limit_app'); // 6 a day
  });
  it('calls at the same moment never pass the limit together', async () => {
    const r = await Promise.all(Array.from({ length: 12 }, () => takeTurn(open, 'a', at('09:00:00'), { ...MAX, appMinute: 99, appDay: 99 })));
    expect(r.filter((x) => x === null).length).toBeLessThanOrEqual(2);
  });
  it('stores no IP address, and the same address gets another name the next day', async () => {
    await takeTurn(open, '203.0.113.7', new Date('2026-12-24T09:00:00Z'), MAX);
    await takeTurn(open, '203.0.113.7', at('09:00:00'), MAX);
    const slots = (await db.query<{ slot: string }>('SELECT slot FROM ai_usage')).map((r) => r.slot);
    expect(slots).toHaveLength(8);
    expect(slots.join()).not.toContain('203.0.113.7');
    const names = slots.map((s) => s.split('|')[1]).filter((s) => s !== 'app');
    expect(new Set(names).size).toBe(2);
  });
  it('takes the caller from the proxy headers and the limits from the environment', () => {
    expect(callerIp(new Headers({ 'x-real-ip': '1.1.1.1', 'x-forwarded-for': '2.2.2.2' }))).toBe('1.1.1.1');
    expect(callerIp(new Headers({ 'x-forwarded-for': '2.2.2.2, 3.3.3.3' }))).toBe('2.2.2.2');
    vi.stubEnv('AI_LIMIT_APP_DAY', '0'); vi.stubEnv('AI_LIMIT_CALLER_DAY', 'abc');
    expect(limits().appDay).toBe(0);
    expect(limits().callerDay).toBe(60);
  });
});

describe('out of turns: the rules read the sentence, Gemini is not called', () => {
  it.each(['limit_caller', 'limit_app', 'limit_unavailable'] as const)('%s', async (reason) => {
    const fetch = vi.fn(); vi.stubGlobal('fetch', fetch); vi.stubEnv('GEMINI_API_KEY', 'test');
    const r = await parseSpending('phở 50, gửi xe 5k', 'auto', async () => reason);
    expect(fetch).not.toHaveBeenCalled();
    expect(r).toMatchObject({ source: 'rules', fallbackReason: reason });
    expect(r.items.map((i) => i.amount)).toEqual([50_000, 5_000]);
  });
  it('a database error counts as out of turns', async () => {
    expect(await takeTurn(async () => { throw new Error('down'); }, 'a')).toBe('limit_unavailable');
  });
});

describe('whether a sentence may go to Google', () => {
  afterEach(() => vi.unstubAllEnvs());
  it('needs a key and a limit above zero', () => {
    vi.stubEnv('GEMINI_API_KEY', ''); expect(geminiOn()).toBe(false);
    vi.stubEnv('GEMINI_API_KEY', 'x'); expect(geminiOn()).toBe(true);
    vi.stubEnv('AI_LIMIT_APP_DAY', '0'); expect(geminiOn()).toBe(false);
  });
});
