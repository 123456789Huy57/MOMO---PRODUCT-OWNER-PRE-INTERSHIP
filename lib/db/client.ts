import { AsyncLocalStorage } from 'node:async_hooks';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { seedStatements } from '../seed';
import { ensureTables, statementsOf } from './setup';

// One SQL interface over two PostgreSQL drivers:
// - DATABASE_URL set  -> Neon serverless Postgres (production on Vercel)
// - otherwise         -> PGlite, Postgres compiled to WebAssembly, stored in ./.pglite (local dev, tests)

export type Row = Record<string, unknown>;
export interface Stmt { sql: string; params?: unknown[] }
export interface Db {
  query<T = Row>(sql: string, params?: unknown[]): Promise<T[]>;
  /** Runs the statements in one transaction and one round trip: all of them or none. */
  batch(list: Stmt[]): Promise<Row[][]>;
}

const meter = new AsyncLocalStorage<{ calls: number; ms: number }>();
async function timed<T>(run: () => Promise<T>): Promise<T> {
  const m = meter.getStore(), t = performance.now();
  try { return await run(); } finally { if (m) { m.calls++; m.ms += performance.now() - t; } }
}
/** Runs a request and reports how many times it went to the database, and for how long. */
export async function measure(run: () => Promise<void>): Promise<{ db: { calls: number; ms: number }; error?: unknown }> {
  const db = { calls: 0, ms: 0 };
  try { await meter.run(db, run); return { db }; } catch (error) { return { db, error }; }
}

const DATE_OID = 1082; // a DATE is a calendar day: keep the text, a JS Date would move with the server's time zone

async function open(): Promise<Db> {
  const url = process.env.DATABASE_URL;
  if (url) {
    const { neon, types } = await import('@neondatabase/serverless');
    const sql = neon(url, {
      types: { getTypeParser: ((oid: number, format?: 'text' | 'binary') => (oid === DATE_OID ? (v: string) => v : types.getTypeParser(oid, format as 'text'))) as typeof types.getTypeParser },
    });
    return {
      query: <T,>(q: string, p: unknown[] = []) => timed(async () => (await sql.query(q, p)) as T[]),
      batch: (list) => timed(async () => (await sql.transaction(list.map((s) => sql.query(s.sql, s.params ?? [])))) as Row[][]),
    };
  }
  return openPglite(process.env.PGLITE_DIR ?? path.join(process.cwd(), '.pglite'));
}

/** `memory` gives a database that lives only as long as the process (tests). */
export async function openPglite(dir: string): Promise<Db> {
  const { PGlite } = await import('@electric-sql/pglite');
  const pg = new PGlite({ dataDir: dir === 'memory' ? undefined : dir, parsers: { [DATE_OID]: (v: string) => v } });
  await pg.waitReady;
  return {
    query: <T,>(q: string, p: unknown[] = []) => timed(async () => (await pg.query(q, p)).rows as T[]),
    batch: (list) => timed(() => pg.transaction(async (tx) => {
      const out: Row[][] = [];
      for (const s of list) out.push((await tx.query(s.sql, s.params ?? [])).rows as Row[]);
      return out;
    }) as Promise<Row[][]>),
  };
}

export const schemaStatements = () => statementsOf(readFileSync(path.join(process.cwd(), 'lib', 'db', 'schema.sql'), 'utf8'));

/** Keeps the result of `make`, but not a failure: the next call tries again. */
export function once<T>(make: () => Promise<T>): () => Promise<T> {
  let kept: Promise<T> | null = null;
  return () => {
    if (!kept) {
      const mine = make();
      kept = mine;
      mine.catch(() => { if (kept === mine) kept = null; });
    }
    return kept;
  };
}

const connection = once(open);

export const getDb = once(async () => {
  const db = await connection();
  await ensureTables(db, schemaStatements(), seedStatements());
  return db;
});
