import { after } from 'next/server';
import { dayRow, db, today, type Writer } from './data';
import { errorKind, log } from './log';

/** Work the user does not wait for, such as counting an event. A failure is logged and changes nothing else. */
export function background(task: string, run: () => Promise<unknown>) {
  after(async () => {
    try { await run(); } catch (e) { log('error', { event: 'background', task, kind: errorKind(e) }); }
  });
}

/** Keeps the day's row in D2 Daily allowances in step with what was just saved. */
export function storeDay(ctx: Writer) {
  const { plan, uid } = ctx;
  if (!plan) return;
  const s = dayRow(uid, plan.month, today(ctx));
  background('day_row', async () => (await db()).query(s.sql, s.params));
}
