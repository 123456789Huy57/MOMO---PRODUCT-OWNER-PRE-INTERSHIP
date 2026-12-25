import type { Stmt } from './db/client';
import { RANGE_MIDPOINT } from './engine';
import { persona, PERSONAS } from './personas';

/**
 * Rows of the three personas for a brand-new database. The app itself reads them from
 * lib/personas.ts; the version before 25/12/2026 reads them from here, so a new database keeps them
 * in case that version has to come back.
 */
export function seedStatements(): Stmt[] {
  const out: Stmt[] = [];
  const insert = (table: string, columns: string[], rows: unknown[][]) => {
    for (let i = 0; i < rows.length; i += 200) {
      const params: unknown[] = [];
      const tuples = rows.slice(i, i + 200).map((r) => `(${r.map((v) => `$${params.push(v)}`).join(',')})`);
      out.push({ sql: `INSERT INTO ${table} (${columns.join(',')}) VALUES ${tuples.join(',')}`, params });
    }
  };
  const people = PERSONAS.map(persona);
  insert('users', ['id', 'display_name', 'persona_note', 'consent_at', 'demo_now'], people.map((p) => [p.id, p.name, p.note, p.consentAt, p.now]));
  insert('recurring_bills', ['id', 'user_id', 'payee', 'due_day', 'amount'], people.flatMap((p) => p.bills.map((b) => [b.id, p.id, b.payee, b.due_day, b.amount])));
  for (const p of people) for (const plan of p.plans) {
    insert('allowance_plans', ['user_id', 'month', 'budget_b', 'goal_g'], [[p.id, plan.month, plan.budget, plan.goal]]);
    for (const b of plan.bills) out.push({ sql: `INSERT INTO planned_bills (plan_id,bill_id,amount,kept) SELECT id, $2::text, $3::bigint, $4::boolean FROM allowance_plans WHERE user_id = $1`, params: [p.id, b.id, b.amount, b.kept] });
  }
  insert('transactions', ['id', 'user_id', 'amount', 'type', 'source', 'merchant', 'category', 'bill_id', 'occurred_at'],
    people.flatMap((p) => p.txs.map((t) => [t.id, p.id, t.amount, t.type, t.source, t.merchant, t.category, t.billId, t.occurredAt])));
  insert('weekly_estimates', ['user_id', 'answered_on', 'range', 'reserve_e'], people.flatMap((p) => p.estimates.map((e) => [p.id, e.answeredOn, e.range, Math.floor(RANGE_MIDPOINT[e.range] / 7)])));
  return out;
}
