'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { api, ApiFail } from './client';

/**
 * One payment, or one list of items, that the user asked for. It keeps its key until the server has
 * said yes or no, so asking again can never save it twice. While the answer is unknown the amount
 * must not change: the screen shows `pending` and offers only "check again". It survives a reload.
 */
export interface Intent<B> { key: string; body: B }

const read = <B,>(name: string): Intent<B> | null => { try { return JSON.parse(sessionStorage.getItem(name) ?? 'null'); } catch { return null; } };
const write = (name: string, v: unknown) => { try { if (v) sessionStorage.setItem(name, JSON.stringify(v)); else sessionStorage.removeItem(name); } catch { /* private mode: the key still lives in memory */ } };

export function useIntent<B, R>(path: string, done: (r: R, body: B) => void) {
  const store = `intent:${path}`;
  const [pending, setPending] = useState<Intent<B> | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const running = useRef(false), finish = useRef(done);
  finish.current = done;
  useEffect(() => { setPending(read<B>(store)); }, [store]);

  const run = useCallback(async (it: Intent<B>) => {
    if (running.current) return;
    running.current = true; setBusy(true); setErr('');
    write(store, it); // before sending: a closed tab or a reload must not lose the key
    try {
      const r = await api<R>(path, { method: 'POST', json: it.body, key: it.key });
      write(store, null); setPending(null); finish.current(r, it.body);
    } catch (e) {
      const f = e as ApiFail;
      if (f.unknown) setPending(it); else { write(store, null); setPending(null); setErr(f.message); }
    } finally { running.current = false; setBusy(false); }
  }, [path, store]);

  return {
    pending, busy, err, setErr,
    send: (body: B) => run({ key: crypto.randomUUID(), body }),
    again: () => pending && run(pending),
  };
}
