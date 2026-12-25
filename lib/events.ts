/**
 * Events a browser may send, and the fields each may carry. Anything else is dropped, so the table
 * cannot be used to store free text. Server-side events are logged inside their own routes.
 */
const CLIENT_EVENTS: Record<string, readonly string[]> = {
  allowance_card_viewed: ['state', 'amount', 'days_left'],
  allowance_calendar_viewed: ['state'],
  allowance_explain_opened: ['coverage_share'],
  allowance_goodnews_opened: ['amount_saved'],
  allowance_tried: ['outcome'],
};

export function clientEvent(name: unknown, props: unknown): { name: string; props: Record<string, string | number | null> } | null {
  if (typeof name !== 'string' || !Object.hasOwn(CLIENT_EVENTS, name)) return null;
  const from = typeof props === 'object' && props !== null ? (props as Record<string, unknown>) : {};
  const out: Record<string, string | number | null> = {};
  for (const k of CLIENT_EVENTS[name]) {
    const v = Object.hasOwn(from, k) ? from[k] : undefined;
    if (v === null || (typeof v === 'number' && Number.isFinite(v))) out[k] = v;
    else if (typeof v === 'string') out[k] = v.slice(0, 40);
  }
  return { name, props: out };
}
