import { dayRow, eventRow, type Ctx } from './data';
import type { Stmt } from './db/client';
import { addDays, computeDay, goodNews } from './engine';

export interface NightResult { date: string; allowance: number; goodNews: number | null }

/**
 * The midnight job (BPMN TO-BE timer at 00:00) for one user, on every day after today up to `until`:
 * compute the day and decide whether to send the good-news message (FR14). Works on data already
 * loaded and returns what to store, so walking twenty days costs one write.
 */
export function nights(ctx: Ctx, until: string): { stmts: Stmt[]; results: NightResult[] } {
  const stmts: Stmt[] = [], results: NightResult[] = [];
  const { uid } = ctx.visitor, sent = ctx.goodNews.map((n) => n.date);
  for (let date = addDays(ctx.today, 1); date <= until; date = addDays(date, 1)) {
    if (ctx.plan?.month !== date.slice(0, 7)) continue;
    const r = computeDay(ctx.plan, ctx.txs, ctx.estimates, date);
    const msg = goodNews(computeDay(ctx.plan, ctx.txs, ctx.estimates, addDays(date, -1)), sent, date, ctx.goodnewsOptOut);
    if (uid) {
      stmts.push(dayRow(uid, ctx.plan.month, r));
      if (msg) stmts.push(eventRow(uid, 'allowance_goodnews_sent', { amount_saved: msg.saved, demo_date: date }));
    }
    if (msg) sent.push(date);
    results.push({ date, allowance: r.allowance, goodNews: msg?.saved ?? null });
  }
  return { stmts, results };
}
