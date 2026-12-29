/** Compares an eval summary with the thresholds in data/ai-eval/thresholds.json. */
export interface Gate { min?: Record<string, number>; max?: Record<string, number>; all_exact_tags?: string[] }
export interface Thresholds { rules: Gate; product: Gate }
type Summary = Record<string, unknown> & { exact_by_tag?: Record<string, string> };

export function checkGate(name: string, s: Summary, g: Gate): { ok: boolean; text: string }[] {
  const out: { ok: boolean; text: string }[] = [];
  const value = (k: string) => (typeof s?.[k] === 'number' ? (s[k] as number) : NaN); // a missing number fails the gate
  for (const [k, v] of Object.entries(g.min ?? {})) out.push({ ok: value(k) >= v, text: `${name}: ${k} ${value(k)} (at least ${v})` });
  for (const [k, v] of Object.entries(g.max ?? {})) out.push({ ok: value(k) <= v, text: `${name}: ${k} ${value(k)} (at most ${v})` });
  for (const t of g.all_exact_tags ?? []) {
    const [exact, cases] = (s?.exact_by_tag?.[t] ?? '0/0').split('/').map(Number);
    out.push({ ok: cases > 0 && exact === cases, text: `${name}: group "${t}" ${exact}/${cases} (all of them)` });
  }
  return out;
}

/** 95% interval for a share, Wilson. */
export function wilson(k: number, n: number): [number, number] {
  const z = 1.96, p = k / n, d = 1 + (z * z) / n, c = p + (z * z) / (2 * n), h = z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n));
  return [Math.round(((c - h) / d) * 1000) / 10, Math.round(((c + h) / d) * 1000) / 10];
}
