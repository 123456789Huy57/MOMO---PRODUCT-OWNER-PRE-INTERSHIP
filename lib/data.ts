import { callerIp, takeSet } from './ai/limit';
import { fail } from './api/errors';
import { getDb, type Row, type Stmt } from './db/client';
import { addMonths, computeDay, monthOf, reserveOf, vnDate, type DayResult, type Plan, type WeeklyEstimate, type EstimateRange } from './engine';
import { persona, type Bill, type LedgerTx, type StoredPlan } from './personas';
import { anonymous, currentVisitor, writingVisitor, type Visitor } from './visitor';

export type { LedgerTx } from './personas';
export const db = getDb;

/** Rows one visitor may add. Far above what a demo needs, low enough that nobody can fill the database. */
export const MAX_ROWS = 500;

export interface Ctx {
  visitor: Visitor;
  /** Whether this visitor already has a row in the database. */
  stored: boolean;
  /** Transactions this visitor added, and how many of the rows name a bill. */
  added: number; linked: number;
  name: string; note: string;
  goodnewsOptOut: boolean; sundayOptOut: boolean;
  now: Date;
  today: string;
  plan: Plan | null;
  /** Last month's plan, when this month has none yet and it was not turned off. */
  previous: Plan | null;
  plans: StoredPlan[];
  txs: LedgerTx[];
  estimates: WeeklyEstimate[];
  bills: Bill[];
  /** Good-news messages already sent (FR14). */
  goodNews: { date: string; saved: number }[];
}

// ---------- reading: the persona in code, plus what the visitor added ----------

const MINE = 'plan_id IN (SELECT id FROM allowance_plans WHERE user_id = $1)';
const reads = (uid: string): Stmt[] => [
  'SELECT consent_at, goodnews_opt_out, sunday_opt_out, demo_now FROM users WHERE id = $1',
  'SELECT id, month, budget_b, goal_g, status FROM allowance_plans WHERE user_id = $1',
  `SELECT plan_id, bill_id, amount, kept FROM planned_bills WHERE ${MINE}`,
  `SELECT plan_id, changed_on, budget_b, goal_g FROM plan_versions WHERE ${MINE}`,
  'SELECT id, amount, type, source, merchant, category, not_spending, bill_id, occurred_at FROM transactions WHERE user_id = $1',
  'SELECT answered_on, range FROM weekly_estimates WHERE user_id = $1',
  `SELECT name, props->>'demo_date' AS date, props->>'amount_saved' AS saved FROM events WHERE user_id = $1 AND name IN ('allowance_goodnews_sent', 'allowance_setup_completed')`,
].map((sql) => ({ sql, params: [uid] }));
const READS = 7;

const num = (v: unknown) => Number(v);
const byTime = (a: LedgerTx, b: LedgerTx) => (a.occurredAt === b.occurredAt ? 0 : a.occurredAt < b.occurredAt ? -1 : 1);

/** `rows` is what the database holds for this visitor. Empty rows are a normal start, not an error. */
function assemble(visitor: Visitor, rows: Row[][] | null): Ctx {
  const base = persona(visitor.persona);
  const [users, plans, kept, versions, own, answers, news] = rows ?? Array.from({ length: READS }, () => [] as Row[]);
  const user = users[0];
  const now = new Date((user?.demo_now as string | undefined) ?? base.now);
  const today = vnDate(now);

  const strip = (id: unknown) => String(id).slice(String(visitor.uid).length + 1);
  const mine: StoredPlan[] = plans.map((p) => ({
    month: String(p.month), budget: num(p.budget_b), goal: num(p.goal_g), status: p.status as StoredPlan['status'],
    bills: kept.filter((b) => b.plan_id === p.id).map((b) => ({ id: strip(b.bill_id), amount: num(b.amount), kept: b.kept === true })),
    past: versions.filter((v) => v.plan_id === p.id).map((v) => ({ changedOn: String(v.changed_on), budget: num(v.budget_b), goal: num(v.goal_g) })),
  }));
  const all = [...base.plans.filter((p) => !mine.some((m) => m.month === p.month)), ...mine];
  const current = all.find((p) => p.month === monthOf(today) && p.status === 'active');

  const before = all.some((p) => p.month === monthOf(today)) ? undefined : all.find((p) => p.month === addMonths(monthOf(today), -1) && p.status === 'active');

  const added = own.map((r): LedgerTx => ({
    id: String(r.id), amount: num(r.amount), type: r.type as LedgerTx['type'], source: r.source as LedgerTx['source'],
    merchant: String(r.merchant), category: String(r.category), notSpending: r.not_spending === true, billId: r.bill_id ? strip(r.bill_id) : null, occurredAt: new Date(r.occurred_at as string).toISOString(),
  })).sort((a, b) => byTime(a, b) || (a.id < b.id ? -1 : 1));
  // A mark on a row (not spending, or paid a bill) is stored as a copy named <uid>:o:<id>, which stands in for it.
  const mark = markId(visitor.uid ?? '', '');
  const marks = new Map(added.filter((t) => t.id.startsWith(mark)).map((t) => [t.id.slice(mark.length), t]));
  const marked = [...base.txs, ...added.filter((t) => !t.id.startsWith(mark))].map((t) => {
    const m = marks.get(t.id);
    return m ? { ...t, notSpending: m.notSpending, billId: m.billId, linked: !!m.billId } : t.billId && t.id.startsWith(`${visitor.uid}:`) ? { ...t, linked: true } : t;
  });
  // A reversal belongs to the bill of the row it cancels, whatever its own bill_id says: the version before
  // 29/12/2026 wrote reversals without one, and a bill whose payment was undone must be held again.
  const billOf = new Map(marked.map((t) => [t.id, t.billId ?? null]));
  const txs = marked.map((t) => { const undone = visitor.uid && t.id.startsWith(`${visitor.uid}:r:`) ? t.id.slice(visitor.uid.length + 3) : null; return undone ? { ...t, billId: billOf.get(undone) ?? null, linked: false } : t; });

  // The first set-up of a month. A plan that comes with the persona started when the persona agreed to it.
  const consent = user ? user.consent_at : base.consentAt;
  const startedOn = (month: string) => {
    if (base.plans.some((p) => p.month === month)) return base.consentAt ? vnDate(base.consentAt) : undefined;
    const days = news.filter((e) => e.name === 'allowance_setup_completed' && String(e.date).startsWith(month)).map((e) => String(e.date)).sort();
    return days[0] ?? (consent ? vnDate(new Date(consent as string)) : undefined);
  };
  const planOf = (p: StoredPlan): Plan => ({
    month: p.month, budget: p.budget, goal: p.goal, past: p.past, startedOn: startedOn(p.month),
    bills: p.bills.flatMap((b) => { const rb = base.bills.find((x) => x.id === b.id); return rb ? [{ billId: b.id, name: rb.payee, dueDay: rb.due_day, amount: b.amount, kept: b.kept }] : []; }),
  });

  const answered = answers.map((e) => ({ answeredOn: String(e.answered_on), range: e.range as EstimateRange }));
  return {
    visitor, stored: !!user, added: own.length, linked: own.filter((r) => r.bill_id !== null && r.bill_id !== undefined).length, name: base.name, note: base.note,
    goodnewsOptOut: user?.goodnews_opt_out === true, sundayOptOut: user?.sunday_opt_out === true,
    now, today, plans: all, bills: base.bills,
    plan: current ? planOf(current) : null,
    previous: before ? planOf(before) : null,
    // Only transactions up to "now" exist from the user's point of view (demo clock).
    txs: txs.filter((t) => t.occurredAt <= now.toISOString()).sort(byTime),
    estimates: [...base.estimates.filter((e) => !answered.some((a) => a.answeredOn === e.answeredOn)), ...answered],
    goodNews: news.filter((e) => e.name === 'allowance_goodnews_sent').map((e) => ({ date: String(e.date), saved: num(e.saved) })),
  };
}

/** Someone who has not changed anything is answered from code: no query at all. */
export async function loadCtx(who?: Visitor): Promise<Ctx> {
  const v = who ?? (await currentVisitor());
  return assemble(v, v.uid ? await (await db()).batch(reads(v.uid)) : null);
}

// ---------- writing ----------

/** A visitor who may store something: has an id, and is within the limits. */
export type Writer = Ctx & { uid: string };

/** `rows` is how many transactions the request wants to add. */
export async function openForWrite(req: Request, rows = 0): Promise<Writer> {
  const known = (await currentVisitor()).uid !== null;
  const v = await writingVisitor();
  const ctx = known ? await loadCtx(v) : assemble(v, null);
  if (!ctx.stored && !(await takeSet(db, callerIp(req.headers)))) fail('too_many_sets');
  if (ctx.added + rows > MAX_ROWS) fail('set_full');
  return { ...ctx, uid: v.uid };
}

const PLAN_ID = '(SELECT id FROM allowance_plans WHERE user_id = $1 AND month = $2)';
/** Id of the copy that carries a mark. */
export const markId = (uid: string, id: string) => `${uid}:o:${id}`;
export const billRow = (uid: string, id: string) => `${uid}:${id}`;

/** The visitor's own copy of the persona's settings, bills and plan. Does nothing when it is already there. */
function ensure(ctx: Writer): Stmt[] {
  const p = persona(ctx.visitor.persona), { uid } = ctx;
  return [
    { sql: 'INSERT INTO users (id, display_name, persona_note, consent_at, demo_now) VALUES ($1,$2,$3,$4,$5) ON CONFLICT (id) DO NOTHING', params: [uid, p.name, p.note, p.consentAt, p.now] },
    ...p.bills.map((b) => ({ sql: 'INSERT INTO recurring_bills (id, user_id, payee, due_day, amount) VALUES ($1,$2,$3,$4,$5) ON CONFLICT (id) DO NOTHING', params: [billRow(uid, b.id), uid, b.payee, b.due_day, b.amount] })),
    ...p.plans.flatMap((plan) => [
      { sql: 'INSERT INTO allowance_plans (user_id, month, budget_b, goal_g) VALUES ($1,$2,$3,$4) ON CONFLICT (user_id, month) DO NOTHING', params: [uid, plan.month, plan.budget, plan.goal] },
      ...plan.bills.map((b) => keepBill(uid, plan.month, b)),
    ]),
  ];
}
export const keepBill = (uid: string, month: string, b: { id: string; amount: number; kept: boolean }): Stmt =>
  ({ sql: `INSERT INTO planned_bills (plan_id, bill_id, amount, kept) VALUES (${PLAN_ID},$3,$4,$5) ON CONFLICT (plan_id, bill_id) DO NOTHING`, params: [uid, month, billRow(uid, b.id), b.amount, b.kept] });

/** Runs the statements and reads the visitor again, in one transaction and one round trip. */
export async function save(ctx: Writer, stmts: Stmt[]): Promise<Writer> {
  const out = await (await db()).batch([...ensure(ctx), ...stmts, ...reads(ctx.uid)]);
  return { ...assemble(ctx.visitor, out.slice(-READS)), uid: ctx.uid };
}

/** One row of D2 Daily allowances. */
export function dayRow(uid: string, month: string, r: DayResult): Stmt {
  return {
    sql: `INSERT INTO daily_allowances (plan_id, date, allowance_a, remaining, state, computed_at) VALUES (${PLAN_ID},$3,$4,$5,$6,$7)
      ON CONFLICT (plan_id, date) DO UPDATE SET allowance_a = EXCLUDED.allowance_a, remaining = EXCLUDED.remaining, state = EXCLUDED.state, computed_at = EXCLUDED.computed_at`,
    params: [uid, month, r.date, r.allowance, r.remaining, r.state, new Date().toISOString()],
  };
}
/** BR10: the values that applied until yesterday. A second change on the same day keeps the first row. */
export function versionRow(uid: string, date: string, old: { month: string; budget: number; goal: number }): Stmt {
  return { sql: `INSERT INTO plan_versions (plan_id, changed_on, budget_b, goal_g) VALUES (${PLAN_ID},$3,$4,$5) ON CONFLICT (plan_id, changed_on) DO NOTHING`, params: [uid, old.month, date, old.budget, old.goal] };
}
export function estimateRow(uid: string, date: string, range: EstimateRange): Stmt {
  return {
    sql: `INSERT INTO weekly_estimates (user_id, answered_on, range, reserve_e) VALUES ($1,$2,$3,$4)
      ON CONFLICT (user_id, answered_on) DO UPDATE SET range = EXCLUDED.range, reserve_e = EXCLUDED.reserve_e`,
    params: [uid, date, range, reserveOf(range)],
  };
}

export function eventRow(userId: string, name: string, props: Record<string, unknown> = {}): Stmt {
  return { sql: 'INSERT INTO events (user_id, name, props, at) VALUES ($1, $2, $3, $4)', params: [userId, name, JSON.stringify(props), new Date().toISOString()] };
}
/** Events of someone without stored data carry the persona only. */
export async function logEvent(ctx: Ctx, name: string, props: Record<string, unknown> = {}) {
  const s = eventRow(ctx.visitor.uid ?? anonymous(ctx.visitor.persona), name, { ...props, demo_date: ctx.today });
  await (await db()).query(s.sql, s.params);
}

export const today = (ctx: Ctx) => computeDay(ctx.plan, ctx.txs, ctx.estimates, ctx.today);
