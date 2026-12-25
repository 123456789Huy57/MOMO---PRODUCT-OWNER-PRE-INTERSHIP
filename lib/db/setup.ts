import type { Db, Stmt } from './client';

/**
 * Makes sure the tables exist. A database that already has everything gets one SELECT and no DDL,
 * so a normal start never locks a table. Something missing (an empty database, or one created by an
 * older version) runs the whole of schema.sql in one transaction behind an advisory lock: two
 * instances starting together cannot disturb each other. Schema changes on a live database are
 * described in docs/db.md; this file only sends statements that schema.sql has always had.
 */
const LOCK_KEY = 20261225;
/** Another instance was doing the same work: unique violation, duplicate object or table, lock timeout, deadlock. */
const RACED = new Set(['23505', '42710', '42P07', '55P03', '40P01']);

export const codeOf = (e: unknown) => String((e as { code?: unknown } | null)?.code ?? '');

export function statementsOf(file: string): string[] {
  return file.split('\n').map((l) => l.replace(/--.*$/, '')).join('\n').split(';').map((s) => s.trim()).filter(Boolean);
}

/** Names that schema.sql creates, and the events the table must accept. */
function wanted(ddl: string[]) {
  const relations = ddl.flatMap((s) => s.match(/^CREATE (?:TABLE|INDEX) IF NOT EXISTS (\w+)/i)?.[1] ?? []);
  const check = ddl.find((s) => /ADD CONSTRAINT events_name_check/i.test(s)) ?? '';
  return { relations, events: [...check.matchAll(/'(\w+)'/g)].map((m) => m[1]) };
}

export async function missing(db: Db, ddl: string[]): Promise<string[]> {
  const w = wanted(ddl);
  const rows = await db.query<{ name: string; def: string | null }>(
    `SELECT relname::text AS name, NULL AS def FROM pg_class
      WHERE relnamespace = current_schema()::regnamespace AND relname = ANY($1::text[])
     UNION ALL
     SELECT 'events_name_check', pg_get_constraintdef(oid) FROM pg_constraint
      WHERE conname = 'events_name_check' AND connamespace = current_schema()::regnamespace`, [w.relations]);
  const have = new Set(rows.map((r) => r.name));
  const def = rows.find((r) => r.name === 'events_name_check')?.def ?? '';
  return [...w.relations.filter((r) => !have.has(r)), ...w.events.filter((e) => !def.includes(`'${e}'`)).map((e) => `event ${e}`)];
}

/** `first` holds the rows of a brand-new database. They commit together with the tables. */
export async function ensureTables(db: Db, ddl: string[], first: Stmt[] = [], tries = 3): Promise<'ready' | 'created'> {
  for (let i = 1; ; i++) {
    const gaps = await missing(db, ddl);
    if (gaps.length === 0) return i === 1 ? 'ready' : 'created';
    try {
      await db.batch([
        { sql: `SET LOCAL lock_timeout = '3s'` },
        { sql: `SET LOCAL statement_timeout = '15s'` },
        { sql: `SELECT pg_advisory_xact_lock(${LOCK_KEY})` },
        ...ddl.map((sql) => ({ sql })),
        ...(gaps.includes('users') ? first : []),
      ]);
      return 'created';
    } catch (e) {
      if (!RACED.has(codeOf(e)) || i >= tries) throw e;
      await new Promise((r) => setTimeout(r, 150 * i));
    }
  }
}
