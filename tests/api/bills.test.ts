import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { getDb, type Db, type Stmt } from '@/lib/db/client';
import { call, jar, settle } from '../next-stub';
import * as clock from '@/app/api/demo/clock/route';
import * as explain from '@/app/api/allowance/explain/route';
import * as mark from '@/app/api/transactions/[id]/route';
import * as quick from '@/app/api/transactions/quick-add/route';
import * as reverse from '@/app/api/transactions/reverse/route';
import * as setup from '@/app/api/setup/route';
import * as state from '@/app/api/state/route';

let db: Db;
beforeAll(async () => { process.env.PGLITE_DIR = 'memory'; db = await getDb(); });
afterEach(settle);

interface Home { card: { allowance: number; remaining: number; spentToday: number }; upcoming: { id: string }[] }
const home = async () => (await call<Home>(state.GET)).json;
const why = async () => (await call<{ S: number; R: number; allowance: number; upcoming: { name: string }[] }>(explain.GET)).json;
const go = (action: string) => call(clock.POST, { action });
const pay = (item: Record<string, unknown> = {}, key?: string) => call<{ ids: string[]; code?: string }>(quick.POST, { items: [{ label: 'tiền nhà', amount: 3_000_000, method: 'bank', ...item }] }, { headers: key ? { 'idempotency-key': key } : {} });
const link = (id: string, body: Record<string, unknown>) => call<{ code?: string }>(mark.PATCH, body, { params: { id }, method: 'PATCH' });

/** Trang on 5 December, last month's budget used again: the case of the review. */
beforeEach(async () => {
  jar.clear(); jar.set('uid', 'trang');
  await go('next-month'); await call(setup.POST, { from: 'previous', consent: true });
  for (let i = 0; i < 4; i++) await go('next-day');
});

describe('BR05 a bill paid outside MoMo', () => {
  it('linked: day 5 does not change, day 6 is 130,000đ and the rent leaves the list', async () => {
    const before = (await home()).card;
    expect(before.allowance).toBe(125_000);
    await pay({ billId: 'rent' });
    expect((await home()).card).toMatchObject({ allowance: 125_000, remaining: 125_000, spentToday: 0 });
    await go('next-day');
    const w = await why();
    expect([w.allowance, w.S, w.R]).toEqual([130_000, 3_000_000, 600_000]); // (8,000 - 1,000 - 3,000 - 600) / 26
    expect(w.upcoming.map((b) => b.name)).toEqual(['Điện', 'Internet']);
  });
  it('not linked: it is deducted and the rent is still held', async () => {
    await pay(); await go('next-day');
    expect((await why()).allowance).toBe(15_000);
  });
  it('another amount than the one kept: the difference is spread from tomorrow', async () => {
    await pay({ billId: 'power', label: 'tiền điện', amount: 437_000 }); await go('next-day');
    expect((await why()).allowance).toBe(129_000); // (7,000 - 437 - 3,200) / 26 = 129.3
  });
  it('sending it again saves it once; a second payment of the same bill is refused', async () => {
    const k = crypto.randomUUID();
    const a = await pay({ billId: 'rent' }, k), b = await pay({ billId: 'rent' }, k);
    expect([a.status, b.status, b.json.ids]).toEqual([200, 200, a.json.ids]);
    expect((await pay({ billId: 'rent' })).json.code).toBe('bad_bill');
  });
  it('refuses an unknown bill and two items for one bill, and saves nothing', async () => {
    expect((await pay({ billId: 'school' })).json.code).toBe('bad_bill');
    const item = { label: 'tiền nhà', amount: 3_000_000, billId: 'rent' };
    expect((await call<{ code: string }>(quick.POST, { items: [item, item] })).json.code).toBe('bad_bill');
    expect((await home()).card.spentToday).toBe(0);
  });
  it('much less than kept: asks; "more to come" keeps the bill held', async () => {
    expect((await pay({ billId: 'rent', amount: 1_500_000 })).json.code).toBe('bill_partial');
    await pay({ amount: 1_500_000 });
    expect((await home()).upcoming.map((b) => b.id)).toContain('rent');
    expect((await pay({ billId: 'rent', amount: 1_500_000, paidInFull: true })).status).toBe(200);
    await go('next-day');
    expect((await why()).allowance).toBe(130_000);
  });
  it('undone the same day: the rent is held again and can be paid again', async () => {
    const { ids } = (await pay({ billId: 'rent' })).json;
    expect((await call(reverse.POST, { ids })).status).toBe(200);
    expect((await home()).upcoming.map((b) => b.id)).toContain('rent');
    expect((await pay({ billId: 'rent' })).status).toBe(200);
  });
});

describe('BR05 linking a row that is already saved', () => {
  it('saved without a link on day 5, linked on day 6: 15,000đ becomes 130,000đ; taken off, 15,000đ again', async () => {
    const [id] = (await pay()).json.ids; await go('next-day');
    expect((await home()).card.allowance).toBe(15_000);
    expect((await link(id, { billId: 'rent' })).status).toBe(200);
    expect((await home()).card.allowance).toBe(130_000);
    expect((await link(id, { billId: null })).status).toBe(200);
    expect((await home()).card.allowance).toBe(15_000);
    expect((await link(id, { billId: 'rent' })).status).toBe(200);
    expect((await link(id, { billId: 'power', paidInFull: true })).json.code).toBe('bill_linked');
  });
  it('a row linked while it was added can be taken off too', async () => {
    const [id] = (await pay({ billId: 'rent' })).json.ids; await go('next-day');
    await link(id, { billId: null });
    expect((await home()).card.allowance).toBe(15_000);
  });
  it('a reversal without a bill, as the older version wrote it, still frees the bill', async () => {
    const [id] = (await pay({ billId: 'rent' })).json.ids;
    await call(reverse.POST, { ids: [id] });
    await db.query(`UPDATE transactions SET bill_id = NULL WHERE type = 'refund' AND merchant LIKE 'Hoàn tác%'`);
    await go('next-day');
    expect((await why()).R).toBe(3_600_000);
    expect((await link(id, { billId: 'rent' })).json.code).toBe('not_linkable'); // an undone row is no payment
  });
  it('a row of last month, a refund and an unlinked row are refused', async () => {
    expect((await link('trang-1', { billId: 'rent' })).json.code).toBe('not_linkable');
    const [id] = (await pay()).json.ids;
    expect((await link(id, { billId: null })).json.code).toBe('not_linkable');
    expect((await link(id, { billId: 7 })).json.code).toBe('bad_action');
  });
  it('a transfer marked "not spending" loses the mark when linked, and cannot be marked again', async () => {
    jar.clear(); jar.set('uid', 'hanh'); // 500,000đ to "chị Lan" on 10 November; the power bill is 700,000đ
    const id = (await call<{ recent: { id: string; type: string }[] }>(state.GET)).json.recent.find((t) => t.type === 'transfer_out')!.id;
    const R = async () => { const w = await why(); return [w.S, w.R]; };
    const [S0, R0] = await R();
    await link(id, { notSpending: true });
    expect(await R()).toEqual([S0 - 500_000, R0]);
    await link(id, { billId: 'power2', paidInFull: true });
    expect(await R()).toEqual([S0, R0 - 700_000]);
    expect((await link(id, { notSpending: true })).json.code).toBe('bill_linked');
    await link(id, { billId: null });
    expect(await R()).toEqual([S0, R0]);
  });
});

describe('BR05 two tabs pay the same bill', () => {
  // PGlite runs one transaction at a time, so this checks the decision after a change, not the row lock itself.
  it('the one that comes second is refused, although it saw the bill unpaid', async () => {
    const real = db.batch; let first = true;
    const spy = vi.spyOn(db, 'batch').mockImplementation(async (list: Stmt[]) => {
      if (first && list.some((s) => /FOR UPDATE/.test(s.sql))) { first = false; expect((await pay({ billId: 'rent' })).status).toBe(200); }
      return real(list);
    });
    const late = await pay({ billId: 'rent' });
    spy.mockRestore();
    expect(late.json.code).toBe('bad_bill');
    await go('next-day');
    expect((await why()).allowance).toBe(130_000);
  });
  it('five at once: one is saved', async () => {
    const r = await Promise.all(Array.from({ length: 5 }, () => pay({ billId: 'rent' })));
    expect(r.map((x) => x.status).sort()).toEqual([200, 409, 409, 409, 409]);
  });
  it('another change in between does not lose the payment', async () => {
    const real = db.batch; let first = true;
    const spy = vi.spyOn(db, 'batch').mockImplementation(async (list: Stmt[]) => {
      if (first && list.some((s) => /FOR UPDATE/.test(s.sql))) { first = false; await pay({ label: 'phở', amount: 50_000 }); }
      return real(list);
    });
    expect((await pay({ billId: 'rent' })).status).toBe(200);
    spy.mockRestore();
  });
});
