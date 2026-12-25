import { afterEach, describe, expect, it } from 'vitest';
import { once, openPglite, schemaStatements, type Db, type Stmt } from '../../lib/db/client';
import { ensureTables, missing } from '../../lib/db/setup';
import { seedStatements } from '../../lib/seed';

const ddl = schemaStatements();
/** Counts what a start sends. */
function watched(db: Db) {
  const sent: string[] = []; const batches: Stmt[][] = [];
  return { sent, batches, db: { query: (q: string, p?: unknown[]) => { sent.push(q); return db.query(q, p); }, batch: (l: Stmt[]) => { batches.push(l); return db.batch(l); } } as Db };
}
const people = async (db: Db) => (await db.query<{ n: number }>('SELECT count(*)::int AS n FROM users'))[0].n;

describe('tables at start-up', () => {
  it('an empty database gets the tables and the three personas; the next start sends one SELECT and no DDL', async () => {
    const db = await openPglite('memory');
    expect(await ensureTables(db, ddl, seedStatements())).toBe('created');
    expect(await people(db)).toBe(3);
    const w = watched(db);
    expect(await ensureTables(w.db, ddl, seedStatements())).toBe('ready');
    expect(w.sent).toHaveLength(1);
    expect(w.batches).toHaveLength(0);
  });

  it('three instances starting together all succeed', async () => {
    const db = await openPglite('memory');
    const r = await Promise.allSettled([1, 2, 3].map(() => ensureTables(db, ddl, seedStatements())));
    expect(r.map((x) => x.status)).toEqual(['fulfilled', 'fulfilled', 'fulfilled']);
    expect(await people(db)).toBe(3);
  });

  it('a database made by an older version accepts the newer event and keeps its rows', async () => {
    const db = await openPglite('memory');
    await ensureTables(db, ddl, seedStatements());
    await db.query('ALTER TABLE events DROP CONSTRAINT events_name_check');
    await db.query(`ALTER TABLE events ADD CONSTRAINT events_name_check CHECK (name IN ('allowance_card_viewed'))`);
    await db.query(`INSERT INTO events (user_id, name) VALUES ('trang', 'allowance_card_viewed')`);
    expect(await missing(db, ddl)).toContain('event allowance_tried');
    await ensureTables(db, ddl, seedStatements());
    await db.query(`INSERT INTO events (user_id, name) VALUES ('trang', 'allowance_tried')`);
    expect(await db.query('SELECT 1 FROM events')).toHaveLength(2);
    expect(await people(db)).toBe(3);
  });

  it('sends only DDL that schema.sql contains', async () => {
    const w = watched(await openPglite('memory'));
    await ensureTables(w.db, ddl);
    const changes = w.batches.flat().map((s) => s.sql).filter((s) => /^(CREATE|ALTER|DROP|DELETE|UPDATE|TRUNCATE)/i.test(s));
    expect(changes).toEqual(ddl);
    expect(ddl.join('\n')).not.toMatch(/DROP (TABLE|COLUMN)|DELETE FROM|TRUNCATE/i);
  });

  // A database without a real engine: empty until a batch succeeds.
  const fake = (fail: (n: number) => string | null) => {
    let ready = false, n = 0;
    const names = ddl.flatMap((x) => x.match(/^CREATE (?:TABLE|INDEX) IF NOT EXISTS (\w+)/)?.[1] ?? []);
    return {
      query: async () => (ready ? [...names.map((name) => ({ name, def: null })), { name: 'events_name_check', def: ddl.at(-1) }] : []),
      batch: async () => { const code = fail(++n); if (code) throw Object.assign(new Error(code), { code }); ready = true; return []; },
    } as unknown as Db;
  };
  it.each(['23505', '42710', '42P07', '55P03', '40P01'])('looks again when another instance got there first (%s)', async (code) => {
    expect(await ensureTables(fake((n) => (n === 1 ? code : null)), ddl)).toBe('created');
  });
  it('gives up after three tries, or at once on any other error', async () => {
    let n = 0;
    await expect(ensureTables(fake(() => { n++; return '55P03'; }), ddl)).rejects.toThrow('55P03');
    expect(n).toBe(3);
    n = 0;
    await expect(ensureTables(fake(() => { n++; return '42501'; }), ddl)).rejects.toThrow('42501');
    expect(n).toBe(1);
  });
});

it('a failed start is not remembered: the next call tries again', async () => {
  let n = 0;
  const get = once(async () => { n++; if (n === 1) throw new Error('database asleep'); return 'open'; });
  await expect(get()).rejects.toThrow('database asleep');
  expect(await get()).toBe('open');
  expect(await get()).toBe('open');
  expect(n).toBe(2);
});

it('a batch is all or nothing', async () => {
  const db = await openPglite('memory');
  await ensureTables(db, ddl, seedStatements());
  const before = await db.query('SELECT id FROM transactions');
  const add = (id: string, amount: number) => ({ sql: `INSERT INTO transactions (id,user_id,amount,type,source,occurred_at) VALUES ($1,'trang',$2,'payment','momo',now())`, params: [id, amount] });
  await expect(db.batch([add('x1', 1000), add('x2', -5)])).rejects.toMatchObject({ code: '23514' });
  expect(await db.query('SELECT id FROM transactions')).toHaveLength(before.length);
});

describe('calendar days', () => {
  const tz = process.env.TZ;
  afterEach(() => { process.env.TZ = tz; });
  it('a DATE is the same day whatever the time zone of the server', async () => {
    const db = await openPglite('memory');
    for (const zone of ['UTC', 'Asia/Ho_Chi_Minh', 'America/New_York']) {
      process.env.TZ = zone;
      expect((await db.query<{ d: string }>(`SELECT DATE '2026-11-08' AS d`))[0].d).toBe('2026-11-08');
    }
  });
});
