'use client';

const TIMEOUT_MS = 10_000;

/** `unknown` is true when the request may have reached the server: nobody knows yet whether it was carried out. */
export class ApiFail extends Error {
  constructor(message: string, readonly status: number, readonly code: string, readonly unknown: boolean) { super(message); }
}

type Init = Omit<RequestInit, 'body'> & { json?: unknown; key?: string };

export async function api<T>(path: string, { json, key, ...init }: Init = {}): Promise<T> {
  const stop = new AbortController(), timer = setTimeout(() => stop.abort(), TIMEOUT_MS);
  let res: Response, data: unknown;
  try {
    res = await fetch(path, {
      cache: 'no-store', ...init, signal: stop.signal,
      headers: { 'content-type': 'application/json', ...(key ? { 'idempotency-key': key } : {}) },
      body: json !== undefined ? JSON.stringify(json) : undefined,
    });
    data = await res.json().catch(() => null);
  } catch {
    const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
    throw new ApiFail(offline ? 'Bạn đang mất mạng.' : 'Máy chủ chưa trả lời. Bạn thử lại nhé.', 0, offline ? 'offline' : 'no_answer', true);
  } finally { clearTimeout(timer); }
  const d = data as { error?: string; code?: string } | null;
  if (!res.ok || d === null) throw new ApiFail(d?.error ?? 'Máy chủ đang gặp lỗi. Bạn thử lại sau ít phút nhé.', res.status, d?.code ?? 'server_error', res.status >= 500 || res.ok);
  return data as T;
}

/** Counting an event never gets in the user's way. */
export function track(name: string, props: Record<string, unknown> = {}) {
  api('/api/events', { method: 'POST', json: { name, props } }).catch(() => {});
}
