import type { Stmt } from './db/client';

/** Moves the demo clock forward so successive demo actions keep their order. */
export const advanceClock = (uid: string, from: Date, ms: number): Stmt =>
  ({ sql: 'UPDATE users SET demo_now = $2 WHERE id = $1 AND demo_now IS NOT NULL', params: [uid, new Date(from.getTime() + ms).toISOString()] });
