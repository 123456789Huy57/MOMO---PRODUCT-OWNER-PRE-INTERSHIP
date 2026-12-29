import { fail } from './api/errors';
import { billRow, loadCtx, markId, save, type Ctx, type LedgerTx, type Writer } from './data';
import type { Stmt } from './db/client';
import { codeOf } from './db/setup';
import { addDays, isPartial, unpaidBills } from './engine';

/**
 * Writing money once. The id of a row is built from the key the client keeps for one payment, so the
 * primary key itself refuses a second copy. Rows are only ever added: undoing one adds an opposite row.
 */
export const paymentId = (uid: string, key: string) => `${uid}:p:${key}`;
export const itemId = (uid: string, key: string, i: number) => `${uid}:m:${key}:${i}`;
export const reversalId = (uid: string, id: string) => `${uid}:r:${id}`;
/** The row that a reversal cancels, or null for any other row. */
export const reversedBy = (id: string) => (id.includes(':r:') ? id.slice(id.indexOf(':r:') + 3) : null);

/** One statement for all rows and no ON CONFLICT: a repeated id cancels the whole list instead of adding part of it. */
export function insertRows(uid: string, rows: LedgerTx[]): Stmt {
  const params: unknown[] = [];
  const tuples = rows.map((r) => {
    return `(${[r.id, uid, r.amount, r.type, r.source, r.merchant, r.category, r.occurredAt, r.billId ? billRow(uid, r.billId) : null].map((v) => `$${params.push(v)}`).join(',')})`;
  });
  return { sql: `INSERT INTO transactions (id,user_id,amount,type,source,merchant,category,occurred_at,bill_id) VALUES ${tuples.join(',')}`, params };
}

const same = (a: LedgerTx, b: LedgerTx) => a.id === b.id && a.amount === b.amount && a.type === b.type && a.source === b.source && a.merchant === b.merchant && a.category === b.category && (a.billId ?? null) === (b.billId ?? null);

/** What an earlier request with the same key stored: nothing, the same rows, or something else (refused). */
function earlier(ctx: Ctx, prefix: string, rows: LedgerTx[]): boolean {
  const stored = ctx.txs.filter((t) => t.id.startsWith(prefix));
  if (stored.length === 0) return false;
  if (stored.length !== rows.length || !rows.every((r) => stored.some((s) => same(s, r)))) fail('key_reused');
  return true;
}

/**
 * Two requests with different keys may both find a bill unpaid and both pay it. The row of the user is
 * locked first, then the statement fails (division by zero) if rows were added or linked since they
 * were read, and the transaction stores nothing. The caller reads again and decides again.
 */
const unchanged = (ctx: Writer): Stmt[] => [
  { sql: 'SELECT id FROM users WHERE id = $1 FOR UPDATE', params: [ctx.uid] },
  { sql: 'SELECT 1 / CASE WHEN count(*) = $2 AND count(bill_id) = $3 THEN 1 ELSE 0 END AS same FROM transactions WHERE user_id = $1', params: [ctx.uid, ctx.added, ctx.linked] },
];
const CHANGED = '22012';

/** Runs `write` on data that nobody changed in between. `write` checks the bill again on each try. */
export async function onSameData<T>(ctx: Writer, write: (ctx: Writer, guard: Stmt[]) => Promise<T>, tries = 4): Promise<T> {
  for (let i = 1; ; i++) {
    try { return await write(ctx, unchanged(ctx)); } catch (e) {
      if (codeOf(e) !== CHANGED || i >= tries) throw e;
      ctx = { ...(await loadCtx(ctx.visitor)), uid: ctx.uid };
    }
  }
}

/** Refuses a bill that is not kept this month or is already paid, and an unclear part payment. */
export function checkBill(ctx: Ctx, billId: string, amount: number, inFull: boolean): void {
  const bill = ctx.plan && unpaidBills(ctx.plan, ctx.txs, addDays(ctx.today, 1)).find((b) => b.billId === billId);
  if (!bill) fail('bad_bill');
  if (isPartial(amount, bill) && !inFull) fail('bill_partial');
}

/** The mark a user puts on a row that is already saved: a copy of it that stands in for the row, see lib/data.ts. */
export const markRow = (uid: string, t: LedgerTx): Stmt => ({
  sql: `INSERT INTO transactions (id,user_id,amount,type,source,merchant,category,not_spending,occurred_at,bill_id) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
    ON CONFLICT (id) DO UPDATE SET not_spending = EXCLUDED.not_spending, bill_id = EXCLUDED.bill_id`,
  params: [markId(uid, t.id), uid, t.amount, t.type, t.source, t.merchant, t.category, t.notSpending === true, t.occurredAt, t.billId ? billRow(uid, t.billId) : null],
});

/** Saves the rows together with `also` in one transaction. A repeated request changes nothing and reports `replayed`. */
export async function saveOnce(ctx: Writer, prefix: string, rows: LedgerTx[], also: Stmt[], check?: (ctx: Ctx) => void): Promise<{ ctx: Writer; replayed: boolean }> {
  const add = async (c: Writer, guard: Stmt[]) => {
    if (earlier(c, prefix, rows)) return { ctx: c, replayed: true };
    check?.(c);
    return { ctx: await save(c, [...guard, insertRows(c.uid, rows), ...also]), replayed: false };
  };
  try {
    return await (check ? onSameData(ctx, add) : add(ctx, []));
  } catch (e) {
    if (codeOf(e) !== '23505') throw e;
    const now = { ...(await loadCtx(ctx.visitor)), uid: ctx.uid };
    if (earlier(now, prefix, rows)) return { ctx: now, replayed: true };
    throw e;
  }
}
