/**
 * One JSON line per entry on the server's standard output, where Vercel collects it. Entries carry
 * routes, codes and times, never amounts, sentences, IP addresses or connection strings.
 */
export type Entry = { event: 'request' | 'background' | 'page' } & Record<string, string | number | boolean | null | undefined>;

export function log(level: 'info' | 'error', entry: Entry) {
  if (process.env.APP_LOG === 'off') return;
  console[level === 'error' ? 'error' : 'log'](JSON.stringify({ level, at: new Date().toISOString(), ...entry }));
}

/** Type and code of an error. The message stays out: a driver may put SQL values or the host name in it. */
export function errorKind(e: unknown): string {
  const x = e as { name?: string; code?: unknown; constraint?: string } | null;
  return [x?.name ?? typeof e, x?.code, x?.constraint].filter(Boolean).join(' ').slice(0, 120);
}
