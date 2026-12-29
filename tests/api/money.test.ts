import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { getDb, type Db, type Stmt } from '@/lib/db/client';
import { call, jar, settle } from '../next-stub';
import * as clock from '@/app/api/demo/clock/route';
import * as explain from '@/app/api/allowance/explain/route';
import * as inputs from '@/app/api/allowance/inputs/route';
import * as month from '@/app/api/allowance/month/route';
import * as payments from '@/app/api/payments/route';
import * as quick from '@/app/api/transactions/quick-add/route';
import * as reverse from '@/app/api/transactions/reverse/route';
import * as state from '@/app/api/state/route';

let db: Db;
const key = () => crypto.randomUUID();
const send = (h: Parameters<typeof call>[0], body: unknown, k?: string) => call<Record<string, never>>(h, body, { headers: k ? { 'idempotency-key': k } : {} });
interface State { card: { remaining: number; allowance: number }; now: string; recent: { id: string; merchant: string; undone: boolean; canUndo: boolean }[] }
const home = async () => (await call<State>(state.GET)).json;
const left = async () => (await home()).card.remaining;
const money = async () => (await db.query<{ id: string }>(`SELECT id FROM transactions WHERE id LIKE '%:p:%' OR id LIKE '%:m:%' OR id LIKE '%:r:%'`)).length;

beforeAll(async () => { process.env.PGLITE_DIR = 'memory'; db = await getDb(); });
beforeEach(async () => { await settle(); jar.clear(); jar.set('uid', 'trang'); await call(clock.POST, { action: 'reset' }); });

describe('a payment is saved once', () => {
  it('the same key sent ten times at once makes one row and the same answer', async () => {
    await send(payments.POST, { amount: 1000, merchant: 'mở đầu' }); // the visitor exists from here on
    const k = key(), n = await money();
    const r = await Promise.all(Array.from({ length: 10 }, () => send(payments.POST, { amount: 45_000, merchant: 'Trà sữa' }, k)));
    expect(r.map((x) => x.status)).toEqual(Array(10).fill(200));
    expect(new Set(r.map((x) => x.json.id)).size).toBe(1);
    expect(await money()).toBe(n + 1);
    expect(await left()).toBe(90_000 - 46_000);
  });
  it('ten different payments at once make ten rows', async () => {
    await send(payments.POST, { amount: 1000 });
    const r = await Promise.all(Array.from({ length: 10 }, () => send(payments.POST, { amount: 1000 }, key())));
    expect(r.every((x) => x.status === 200)).toBe(true);
    expect(await left()).toBe(90_000 - 11_000);
  });
  it('sending again does not move the clock a second time', async () => {
    const k = key();
    await send(payments.POST, { amount: 45_000 }, k);
    const t = (await home()).now;
    const again = await send(payments.POST, { amount: 45_000 }, k);
    expect(again.json.replayed).toBe(true);
    expect((await home()).now).toBe(t);
  });
  it('a used key with another amount is refused and changes nothing', async () => {
    const k = key();
    await send(payments.POST, { amount: 45_000 }, k);
    expect((await send(payments.POST, { amount: 50_000 }, k)).json.code).toBe('key_reused');
    expect(await left()).toBe(45_000);
  });
  it('a key must be a UUID; an old tab without one still works', async () => {
    expect((await send(payments.POST, { amount: 1000 }, 'abc')).json.code).toBe('bad_key');
    expect((await send(payments.POST, { amount: 1000 })).status).toBe(200);
  });
  it('a failing event does not turn a saved payment into an error', async () => {
    const real = db.query;
    const spy = vi.spyOn(db, 'query').mockImplementation(((q: string, p?: unknown[]) => (/INSERT INTO events/.test(q) ? Promise.reject(new Error('events down')) : real(q, p))) as Db['query']);
    const r = await send(payments.POST, { amount: 45_000 });
    await settle(); spy.mockRestore();
    expect(r.status).toBe(200);
    expect(await left()).toBe(45_000);
  });
});

describe('a list is saved whole or not at all', () => {
  const items = [{ label: 'phở', amount: 50_000 }, { label: 'gửi xe', amount: 5_000 }];
  it('an error half way leaves nothing behind', async () => {
    const real = db.batch, n = await money();
    const spy = vi.spyOn(db, 'batch').mockImplementation((l: Stmt[]) => real([...l, { sql: 'SELECT 1/0' }]));
    expect((await send(quick.POST, { items })).status).toBe(500);
    spy.mockRestore();
    expect(await money()).toBe(n);
    expect(await left()).toBe(90_000);
  });
  it('the same key with one more item is refused, also when both arrive together', async () => {
    await send(payments.POST, { amount: 1000 });
    const k = key();
    const r = await Promise.all([send(quick.POST, { items }, k), send(quick.POST, { items: [...items, { label: 'chợ', amount: 9_000 }] }, k)]);
    expect(r.map((x) => x.status).sort()).toEqual([200, 422]);
    const spent = 89_000 - await left();
    expect([55_000, 64_000]).toContain(spent);
  });
  it('sending it again gives the same rows', async () => {
    const k = key();
    const a = await send(quick.POST, { items }, k), b = await send(quick.POST, { items }, k);
    expect(b.json.ids).toEqual(a.json.ids);
    expect(await left()).toBe(35_000);
  });
});

describe('undo', () => {
  const add = async () => (await send(quick.POST, { items: [{ label: 'phở', amount: 50_000 }, { label: 'gửi xe', amount: 5_000 }] })).json.ids as string[];
  it('brings every screen back and keeps both rows', async () => {
    const views = async () => JSON.stringify([(await home()).card, (await call(month.GET)).json, (await call(explain.GET)).json]);
    const before = await views();
    const ids = await add();
    expect(await views()).not.toBe(before);
    expect((await call(reverse.POST, { ids })).status).toBe(200);
    expect(await views()).toBe(before);
    const { txs } = (await call<{ txs: { id: string; type: string }[] }>(inputs.GET)).json; // what /try calculates with
    expect(txs.filter((t) => t.id.includes(':r:')).map((t) => t.type)).toEqual(['refund', 'refund']);
    const list = (await home()).recent;
    expect(list.slice(0, 2).map((t) => [t.undone, t.canUndo])).toEqual([[true, false], [true, false]]);
    expect(list.some((t) => t.merchant.startsWith('Hoàn tác'))).toBe(false);
  });
  it('twice, or five times at once, has the effect of once', async () => {
    const ids = await add();
    const r = await Promise.all(Array.from({ length: 5 }, () => call(reverse.POST, { ids })));
    expect(r.every((x) => x.status === 200)).toBe(true);
    expect(await left()).toBe(90_000);
  });
  it('refuses a MoMo payment, a reversal, a row of another person and a row of yesterday', async () => {
    const paid = (await send(payments.POST, { amount: 1000 })).json.id as string;
    expect((await call(reverse.POST, { ids: [paid] })).json.code).toBe('not_reversible');
    const ids = await add();
    await call(reverse.POST, { ids: [ids[0]] });
    expect((await call(reverse.POST, { ids: [(await home()).recent[0].id.replace(':m:', ':x:')] })).json.code).toBe('not_found');
    await call(clock.POST, { action: 'next-day' });
    expect((await call(reverse.POST, { ids: [ids[1]] })).json.code).toBe('too_late');
    jar.set('uid', 'khoa');
    expect((await call(reverse.POST, { ids: [ids[1]] })).json.code).toBe('not_found');
  });
  it.each([[{}], [{ ids: [] }], [{ ids: [1] }], [{ ids: Array(11).fill('x') }]])('refuses %j', async (body) => {
    expect((await call(reverse.POST, body)).json.code).toBe('bad_items');
  });
});

describe('NFR03 the success screen waits 300 ms for the amount, no longer', () => {
  it('a slow calculation: the payment is saved, the line is left out', async () => {
    const slow = await send(payments.POST, { amount: 45_000, simulateSlowEngine: true }); // the calculation takes 600 ms
    expect(slow.json).toMatchObject({ amount: 45_000, line: null, timedOut: true });
    expect((slow.json as unknown as { timing: { engineMs: number } }).timing.engineMs).toBeGreaterThanOrEqual(290);
    expect(await left()).toBe(45_000);
    expect((await send(payments.POST, { amount: 5_000 })).json).toMatchObject({ timedOut: false, line: { remaining: 40_000 } });
  });
});
