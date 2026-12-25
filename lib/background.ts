import { after } from 'next/server';
import { errorKind, log } from './log';

/** Work the user does not wait for, such as counting an event. A failure is logged and changes nothing else. */
export function background(task: string, run: () => Promise<unknown>) {
  after(async () => {
    try { await run(); } catch (e) { log('error', { event: 'background', task, kind: errorKind(e) }); }
  });
}
