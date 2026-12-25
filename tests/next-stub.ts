export const jar = new Map<string, string>();
export const later: Promise<unknown>[] = [];
/** Waits for the work that runs after a response. */
export async function settle() { while (later.length) await later.shift(); }

type Params = { params: Promise<Record<string, string>> };
type Handler = (req: Request, ctx: never) => Promise<Response>;
export async function call<T = Record<string, unknown>>(handler: Handler, body?: unknown, o: { params?: Record<string, string>; headers?: Record<string, string>; raw?: BodyInit; method?: string } = {}) {
  const has = body !== undefined || o.raw !== undefined;
  const init: RequestInit & { duplex?: 'half' } = { method: o.method ?? (has ? 'POST' : 'GET'), headers: { 'content-type': 'application/json', ...o.headers }, duplex: 'half' };
  if (has) init.body = o.raw ?? JSON.stringify(body);
  const res = await handler(new Request('http://test.local/api', init), { params: Promise.resolve(o.params ?? {}) } satisfies Params as never);
  return { status: res.status, headers: res.headers, json: (await res.json()) as T };
}
