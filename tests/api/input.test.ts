import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { getDb } from '@/lib/db/client';
import { ERRORS } from '@/lib/api/errors';
import { MAX_BODY } from '@/lib/api/input';
import { call, jar } from '../next-stub';
import * as clock from '@/app/api/demo/clock/route';
import * as estimates from '@/app/api/estimates/route';
import * as events from '@/app/api/events/route';
import * as explain from '@/app/api/allowance/explain/route';
import * as funnel from '@/app/api/admin/funnel/route';
import * as health from '@/app/api/health/route';
import * as inputs from '@/app/api/allowance/inputs/route';
import * as month from '@/app/api/allowance/month/route';
import * as parse from '@/app/api/ai/parse/route';
import * as payments from '@/app/api/payments/route';
import * as plan from '@/app/api/plan/route';
import * as quick from '@/app/api/transactions/quick-add/route';
import * as recompute from '@/app/api/jobs/recompute/route';
import * as setup from '@/app/api/setup/route';
import * as state from '@/app/api/state/route';
import * as suggestion from '@/app/api/setup/suggestion/route';
import * as today from '@/app/api/allowance/today/route';
import * as tx from '@/app/api/transactions/[id]/route';

beforeAll(async () => { process.env.PGLITE_DIR = 'memory'; await getDb(); });
beforeEach(() => { jar.clear(); jar.set('uid', 'trang'); });
afterEach(() => { vi.unstubAllEnvs(); });

const WRITES: [string, Parameters<typeof call>[0]][] = [
  ['demo/clock', clock.POST], ['estimates', estimates.POST], ['events', events.POST], ['ai/parse', parse.POST], ['payments', payments.POST],
  ['plan', plan.PATCH], ['quick-add', quick.POST], ['setup', setup.POST], ['transactions/[id]', tx.PATCH as never],
];

describe('every route that takes data', () => {
  it.each(WRITES)('%s refuses what is not an object, with a sentence and a code', async (_, handler) => {
    for (const raw of ['null', '[]', '"x"', '12', '{', '']) {
      const r = await call(handler, undefined, { raw, method: 'POST', params: { id: 'x' } });
      expect(r.status, raw).toBe(400);
      expect(r.json).toMatchObject({ code: 'bad_json', error: ERRORS.bad_json[1] });
      expect(r.json.requestId).toBe(r.headers.get('x-request-id'));
    }
  });
  it.each(WRITES)('%s refuses a long body, also when it comes in pieces without a length', async (_, handler) => {
    const long = JSON.stringify({ x: 'a'.repeat(MAX_BODY) });
    expect((await call(handler, undefined, { raw: long, params: { id: 'x' } })).status).toBe(413);
    let sent = 0;
    const pieces = new ReadableStream<Uint8Array>({ pull(c) { sent++; c.enqueue(new TextEncoder().encode('a'.repeat(1024))); if (sent > 5000) c.close(); } });
    expect((await call(handler, undefined, { raw: pieces, params: { id: 'x' } })).status).toBe(413);
    expect(sent).toBeLessThan(40); // stopped reading soon after the limit
  });
});

describe('fields', () => {
  const bad: [string, Parameters<typeof call>[0], unknown, string][] = [
    ['amount 0', payments.POST, { amount: 0 }, 'bad_amount'], ['amount as text', payments.POST, { amount: '45000' }, 'bad_amount'],
    ['amount with a fraction', payments.POST, { amount: 0.5 }, 'bad_amount'], ['amount too large', payments.POST, { amount: 50_000_001 }, 'bad_amount'],
    ['no amount', quick.POST, {}, 'bad_amount'], ['no items', quick.POST, { items: [] }, 'bad_items'], ['null item', quick.POST, { items: [null] }, 'bad_items'],
    ['11 items', quick.POST, { items: Array.from({ length: 11 }, () => ({ amount: 1000 })) }, 'bad_items'], ['negative item', quick.POST, { items: [{ amount: -1 }] }, 'bad_amount'],
    ['inherited name as a range', estimates.POST, { range: 'toString' }, 'bad_range'], ['unknown range', estimates.POST, { range: 'lots' }, 'bad_range'],
    ['null bill', setup.POST, { budget: 3_000_000, goal: 0, consent: true, bills: [null] }, 'bad_setup'], ['no consent', setup.POST, { budget: 3_000_000, goal: 0, bills: [] }, 'no_consent'],
    ['goal over half', plan.PATCH, { budget: 8_000_000, goal: 5_000_000 }, 'bad_plan'], ['unknown action', clock.POST, { action: 'x' }, 'bad_action'],
    ['unknown persona', clock.POST, { action: 'persona', persona: 'admin' }, 'bad_action'], ['unknown event', events.POST, { name: 'allowance_goodnews_sent' }, 'bad_event'],
    ['inherited name as an event', events.POST, { name: 'constructor' }, 'bad_event'], ['empty sentence', parse.POST, { text: '  ' }, 'bad_text'],
  ];
  it.each(bad)('%s', async (_, handler, body, code) => {
    const r = await call(handler, body);
    expect(r.json.code).toBe(code);
    expect(r.status).toBe(ERRORS[code as keyof typeof ERRORS][0]);
  });
  it('an unknown transaction is 404', async () => {
    expect((await call(tx.PATCH as never, { notSpending: true }, { params: { id: 'nope' } })).status).toBe(404);
  });
  it('an event keeps only the fields it is allowed to carry', async () => {
    expect((await call(events.POST, { name: 'allowance_tried', props: { outcome: 'today'.repeat(20), amount: 45_000, note: 'x' } })).status).toBe(200);
    const [e] = await (await getDb()).query<{ props: Record<string, unknown> }>(`SELECT props FROM events WHERE name = 'allowance_tried' ORDER BY id DESC LIMIT 1`);
    expect(Object.keys(e.props).sort()).toEqual(['demo_date', 'outcome']);
    expect(String(e.props.outcome)).toHaveLength(40);
  });
});

describe('every route that only reads', () => {
  it.each([['state', state.GET], ['today', today.GET], ['month', month.GET], ['explain', explain.GET], ['inputs', inputs.GET], ['suggestion', suggestion.GET], ['funnel', funnel.GET], ['health', health.GET]] as const)('%s answers', async (_, handler) => {
    const r = await call(handler);
    expect(r.status).toBe(200);
    expect(r.headers.get('server-timing')).toMatch(/^db;dur=/);
  });
});

describe('nightly job address', () => {
  it('needs the secret when one is set', async () => {
    vi.stubEnv('CRON_SECRET', 'abc');
    expect((await call(recompute.GET)).status).toBe(401);
    expect((await call(recompute.GET, undefined, { headers: { authorization: 'Bearer abc' } })).status).toBe(200);
  });
  it('is closed on the deployed app when nobody set a secret; the health check stays open', async () => {
    vi.stubEnv('CRON_SECRET', ''); vi.stubEnv('VERCEL_ENV', 'production');
    expect((await call(recompute.GET)).status).toBe(401);
    expect((await call(health.GET)).status).toBe(200);
  });
});
