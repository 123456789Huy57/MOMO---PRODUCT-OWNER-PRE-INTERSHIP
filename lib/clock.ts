import type { Stmt } from './db/client';

/** Moves the demo clock forward so successive demo actions keep their order. */
export const advanceClock = (uid: string, from: Date, ms: number): Stmt =>
  setClock(uid, new Date(from.getTime() + ms).toISOString());
export const setClock = (uid: string, to: string): Stmt => ({ sql: 'UPDATE users SET demo_now = $2 WHERE id = $1', params: [uid, to] });
