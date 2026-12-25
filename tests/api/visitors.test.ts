import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { getDb, type Db } from '@/lib/db/client';
import { loadCtx, MAX_ROWS } from '@/lib/data';
import { computeDay, monthHistory } from '@/lib/engine';
import { persona, PERSONAS } from '@/lib/personas';
import { call, jar, settle } from '../next-stub';
import * as clock from '@/app/api/demo/clock/route';
import * as estimates from '@/app/api/estimates/route';
import * as explain from '@/app/api/allowance/explain/route';
import * as funnel from '@/app/api/admin/funnel/route';
import * as month from '@/app/api/allowance/month/route';
import * as payments from '@/app/api/payments/route';
import * as plan from '@/app/api/plan/route';
import * as setup from '@/app/api/setup/route';
import * as state from '@/app/api/state/route';
import * as tx from '@/app/api/transactions/[id]/route';

let db: Db;
interface State { user: { id: string }; todayDate: string; goodNews: number | null; card: { remaining: number; allowance: number; state: string; E: number }; recent: { id: string; counted: boolean }[]; notify: { goodNews: boolean } }
const home = async () => (await call<State>(state.GET)).json;
const pay = (amount: number) => call(payments.POST, { amount });
/** Switches between browsers, each with its own cookies. */
const browsers = new Map<string, [string, string][]>();
let current = '';
function as(name: string) { browsers.set(current, [...jar]); jar.clear(); for (const [k, v] of browsers.get(name) ?? [['uid', 'trang']]) jar.set(k, v); current = name; }

beforeAll(async () => { process.env.PGLITE_DIR = 'memory'; db = await getDb(); });
beforeEach(async () => { await settle(); browsers.clear(); jar.clear(); jar.set('uid', 'trang'); current = 'a'; });
afterEach(async () => { await settle(); vi.unstubAllEnvs(); vi.restoreAllMocks(); });

describe('the personas in code', () => {
  it('are the rows that the version before 25/12/2026 stored', () => {
    // sha256 of the transactions table of a database created by commit 6ab8742
    const lines = PERSONAS.flatMap((p) => persona(p).txs.map((t) => [p, t.id, t.amount, t.type, t.source, t.merchant, t.category, 'f', t.billId ?? '', t.occurredAt.slice(0, 16).replace('T', ' ')].join('|')))
      .sort((a, b) => Number(a.split('|')[1].split('-')[1]) - Number(b.split('|')[1].split('-')[1]));
    expect(lines).toHaveLength(734);
    expect(createHash('sha256').update(lines.join('\n') + '\n').digest('hex')).toBe('f69a5dc60375893eae181917d198925f1f73a2a8720d09d797627241da47fce3');
  });
  it.each(PERSONAS)('%s: every day is the same before and after the visitor is stored', async (who) => {
    jar.set('uid', who);
    const days = async () => { const c = await loadCtx(); return [c.today, c.plan ? monthHistory(c.plan, c.txs, c.estimates, c.today) : computeDay(null, c.txs, c.estimates, c.today), c.plan?.bills]; };
    const before = await days();
    expect((await call(plan.PATCH, { goodnewsOptOut: false })).status).toBe(200); // stores the visitor, changes no amount
    expect(jar.has('sid')).toBe(true);
    expect((await loadCtx()).stored).toBe(true);
    expect(await days()).toEqual(before);
  });
});

describe('someone who only looks', () => {
  it('is answered without a query, also when the shared rows in the database were changed', async () => {
    const query = vi.spyOn(db, 'query'), batch = vi.spyOn(db, 'batch');
    expect((await home()).card.remaining).toBe(90_000);
    await call(month.GET); await call(explain.GET);
    expect(query).not.toHaveBeenCalled();
    expect(batch).not.toHaveBeenCalled();
    await db.query(`INSERT INTO transactions (id,user_id,amount,type,source,occurred_at) VALUES ('trang-p1','trang',70000,'payment','momo','2026-11-11T00:30:00Z')`);
    expect((await home()).card.remaining).toBe(90_000);
    await db.query(`DELETE FROM transactions WHERE id = 'trang-p1'`);
  });
});

describe('two visitors', () => {
  it('do not see each other; starting over touches nobody and sends no query', async () => {
    await pay(45_000);
    as('b'); expect((await home()).card.remaining).toBe(90_000);
    await pay(130_000); expect((await home()).card.state).toBe('usedup');
    as('a'); expect((await home()).card.remaining).toBe(45_000);
    await settle();
    const query = vi.spyOn(db, 'query'), batch = vi.spyOn(db, 'batch');
    expect((await call(clock.POST, { action: 'reset' })).status).toBe(200);
    expect(query).not.toHaveBeenCalled(); expect(batch).not.toHaveBeenCalled();
    expect((await home()).card.remaining).toBe(90_000);
    as('b'); expect((await home()).card.state).toBe('usedup');
  });
  it('reading while others start over never fails', async () => {
    await pay(1000);
    const r = await Promise.all(Array.from({ length: 40 }, (_, i) => (i % 5 === 4 ? call(clock.POST, { action: 'reset' }) : call(state.GET))));
    expect(r.every((x) => x.status === 200)).toBe(true);
  });
  it('good news of the first run does not come back after starting over', async () => {
    await call(clock.POST, { action: 'next-day' });
    expect((await home()).goodNews).toBe(90_000);
    await call(clock.POST, { action: 'reset' });
    await pay(130_000);
    await call(clock.POST, { action: 'next-day' });
    expect((await home()).goodNews).toBeNull();
  });
  it('the list of latest events shows only one’s own, without any id', async () => {
    await pay(45_000); await settle();
    as('b');
    const seen = (await call<{ rows: { name: string; events: number }[]; recent: unknown[] }>(funnel.GET)).json;
    expect(seen.recent).toEqual([]);
    expect(seen.rows.find((x) => x.name === 'allowance_success_line_viewed')?.events).toBeGreaterThan(0);
    as('a');
    expect(JSON.stringify((await call<{ recent: unknown[] }>(funnel.GET)).json.recent)).toContain('allowance_success_line_viewed');
  });
});

describe('what a visitor stores', () => {
  it('the database never sees the sid', async () => {
    await pay(1000); await settle();
    const sid = jar.get('sid')!;
    expect(sid).toMatch(/^[0-9a-f]{32}$/);
    for (const t of ['users', 'transactions', 'events', 'allowance_plans', 'recurring_bills', 'ai_usage']) expect(JSON.stringify(await db.query(`SELECT * FROM ${t}`))).not.toContain(sid);
  });
  it('is one user row and the rows they added, not a copy of the persona', async () => {
    const n = async () => (await db.query<{ n: number }>('SELECT count(*)::int AS n FROM transactions'))[0].n;
    const before = await n();
    await pay(1000);
    expect(await n()).toBe(before + 1);
  });
  it('the version before 25/12/2026 can empty the tables at any time: the visitor starts again, no error', async () => {
    await pay(45_000); await settle();
    for (const t of ['events', 'weekly_estimates', 'daily_allowances', 'transactions', 'plan_versions', 'planned_bills', 'recurring_bills', 'allowance_plans', 'users']) await db.query(`DELETE FROM ${t}`);
    expect((await home()).card.remaining).toBe(90_000);
    expect((await pay(45_000)).status).toBe(200);
    expect((await home()).card.remaining).toBe(45_000);
  });
  it('the daily row follows what was saved', async () => {
    await pay(45_000); await settle();
    const [d] = await db.query<{ remaining: unknown }>(`SELECT remaining FROM daily_allowances ORDER BY computed_at DESC LIMIT 1`);
    expect(Number(d.remaining)).toBe(45_000);
  });
});

describe('every kind of change', () => {
  it('a transfer marked as not spending, and back', async () => {
    jar.set('uid', 'hanh');
    const t = (await home()).recent.find((x) => x.id.startsWith('hanh-') && x.counted)!, before = (await home()).card.allowance;
    const mark = (v: boolean) => call(tx.PATCH as never, { notSpending: v }, { params: { id: t.id }, method: 'PATCH' });
    expect((await mark(true)).status).toBe(200);
    expect((await home()).card.allowance).toBeGreaterThan(before);
    expect((await home()).recent.find((x) => x.id === t.id)?.counted).toBe(false);
    await mark(false);
    expect((await home()).card.allowance).toBe(before);
  });
  it('set-up, settings, the Sunday answer and turning the feature off', async () => {
    jar.set('uid', 'khoa');
    expect((await home()).card.state).toBe('notsetup');
    expect((await call(setup.POST, { budget: 3_100_000, goal: 500_000, consent: true, bills: [{ id: 'phone', kept: true }] })).status).toBe(200);
    const first = (await home()).card.allowance;
    expect(first).toBeGreaterThan(0);
    await call(plan.PATCH, { budget: 4_000_000, goodnewsOptOut: true });
    expect((await home()).card.allowance).toBeGreaterThan(first);
    expect((await home()).notify.goodNews).toBe(false);
    await call(clock.POST, { action: 'sunday-evening' });
    expect((await home()).todayDate).toBe('2026-11-15');
    await call(estimates.POST, { range: '200to500' });
    await call(clock.POST, { action: 'next-day' });
    expect((await home()).card.E).toBe(50_000);
    await call(plan.PATCH, { off: true });
    expect((await home()).card.state).toBe('notsetup');
  });
});

describe('limits', () => {
  it('one address starts a limited number of sets a day; looking still works', async () => {
    vi.stubEnv('DEMO_NEW_SETS_PER_DAY', '2');
    const headers = { 'x-real-ip': '203.0.113.99' };
    const codes = [];
    for (let i = 0; i < 3; i++) { jar.delete('sid'); codes.push((await call(payments.POST, { amount: 1000 }, { headers })).status); }
    expect(codes).toEqual([200, 200, 429]);
    expect((await call(state.GET, undefined, { headers })).status).toBe(200);
    // a made-up sid counts as a new set too
    jar.set('sid', 'f'.repeat(32));
    expect((await call(payments.POST, { amount: 1000 }, { headers })).json.code).toBe('too_many_sets');
  });
  it('a full set refuses more rows', async () => {
    await pay(1000);
    const uid = (await loadCtx()).visitor.uid;
    await db.query(`INSERT INTO transactions (id,user_id,amount,type,source,occurred_at) SELECT $1 || ':m:' || i, $1, 1000, 'manual', 'manual', '2026-11-11T01:00:00Z' FROM generate_series(2, ${MAX_ROWS}) i`, [uid]);
    expect((await pay(1000)).json.code).toBe('set_full');
    expect((await call(state.GET)).status).toBe(200);
  });
});

it('no DELETE, TRUNCATE or DROP TABLE anywhere in the app', () => {
  const files = ['app', 'components', 'lib'].flatMap((d) => readdirSync(d, { recursive: true, encoding: 'utf8' }).filter((f) => /\.(tsx?|sql)$/.test(f)).map((f) => path.join(d, f)));
  expect(files.length).toBeGreaterThan(40);
  const found = files.filter((f) => { const s = readFileSync(f, 'utf8'); return /DELETE\s+FROM|DROP\s+(TABLE|COLUMN)/i.test(s) || /\bTRUNCATE\b/.test(s); });
  expect(found).toEqual([]);
});
