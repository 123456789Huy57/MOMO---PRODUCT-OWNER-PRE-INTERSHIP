import { fail } from './api/errors';
import { db, loadCtx, type Ctx, type LedgerTx } from './data';
import type { Stmt } from './db/client';
import { codeOf } from './db/setup';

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
    params.push(r.id, uid, r.amount, r.type, r.source, r.merchant, r.category, r.occurredAt);
    const n = params.length - 8;
    return `($${n + 1},$${n + 2},$${n + 3},$${n + 4},$${n + 5},$${n + 6},$${n + 7},$${n + 8})`;
  });
  return { sql: `INSERT INTO transactions (id,user_id,amount,type,source,merchant,category,occurred_at) VALUES ${tuples.join(',')}`, params };
}

const same = (a: LedgerTx, b: LedgerTx) => a.id === b.id && a.amount === b.amount && a.type === b.type && a.source === b.source && a.merchant === b.merchant && a.category === b.category;

/** What an earlier request with the same key stored: nothing, the same rows, or something else (refused). */
function earlier(ctx: Ctx, prefix: string, rows: LedgerTx[]): boolean {
  const stored = ctx.txs.filter((t) => t.id.startsWith(prefix));
  if (stored.length === 0) return false;
  if (stored.length !== rows.length || !rows.every((r) => stored.some((s) => same(s, r)))) fail('key_reused');
  return true;
}

/** Saves the rows together with `also` in one transaction. A repeated request changes nothing and reports `replayed`. */
export async function saveOnce(ctx: Ctx, prefix: string, rows: LedgerTx[], also: Stmt[]): Promise<{ replayed: boolean }> {
  if (earlier(ctx, prefix, rows)) return { replayed: true };
  try {
    await (await db()).batch([insertRows(ctx.uid, rows), ...also]);
    return { replayed: false };
  } catch (e) {
    if (codeOf(e) !== '23505') throw e;
    if (earlier(await loadCtx(ctx.uid), prefix, rows)) return { replayed: true };
    throw e;
  }
}
