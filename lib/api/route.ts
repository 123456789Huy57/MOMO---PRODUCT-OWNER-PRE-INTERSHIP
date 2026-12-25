import { NextResponse } from 'next/server';
import { measure } from '../db/client';
import { errorKind, log } from '../log';
import { ApiError, ERRORS } from './errors';

type Handler<A extends unknown[]> = (req: Request, ...rest: A) => Promise<unknown>;

/**
 * Wraps every API handler: the return value becomes JSON, any error becomes
 * { error, code, requestId } with a sentence for the user, and one line goes to the log.
 */
export function route<A extends unknown[]>(name: string, handler: Handler<A>) {
  return async (req: Request, ...rest: A): Promise<Response> => {
    const requestId = crypto.randomUUID().slice(0, 8), t0 = performance.now();
    let status = 200, code: string | undefined, kind: string | undefined, body: unknown;
    const { db, error } = await measure(async () => { body = await handler(req, ...rest); });
    if (error !== undefined) {
      if (error instanceof ApiError) { status = error.status; code = error.code; body = { error: error.message, code, requestId }; }
      else { status = 500; code = 'server_error'; kind = errorKind(error); body = { error: ERRORS.server_error[1], code, requestId }; }
    }
    const ms = Math.round(performance.now() - t0);
    log(status >= 500 ? 'error' : 'info', { event: 'request', requestId, method: req.method, route: name, status, code, kind, ms, dbCalls: db.calls, dbMs: Math.round(db.ms) });
    const headers = { 'cache-control': 'no-store', 'x-request-id': requestId, 'server-timing': `db;dur=${Math.round(db.ms)};desc="${db.calls} calls", total;dur=${ms}` };
    return NextResponse.json(body, { status, headers });
  };
}
