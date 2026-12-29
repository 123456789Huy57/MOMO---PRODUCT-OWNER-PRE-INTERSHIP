import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { parseByRules } from '../lib/ai/rules';
import { validateItems } from '../lib/ai/parse';
import { wilson } from './eval-gate';

/**
 * Scores the rules on the hard sentences of data/ai-eval/hard.json. No Gemini, no network.
 *   npm run eval:hard                       the "work" half, with every wrong sentence
 *   npm run eval:hard -- --kept             both halves, totals only for the "kept" half
 *   npm run eval:hard -- --kept --save X    adds the totals to sim/out/ai-eval-hard.json under the name X
 */
interface Case { id: string; text: string; expected: { amount: number }[]; tags: string[]; split: 'work' | 'kept' }
const args = process.argv.slice(2), kept = args.includes('--kept'), name = args.includes('--save') ? args[args.indexOf('--save') + 1] : null;
const { cases } = JSON.parse(readFileSync('data/ai-eval/hard.json', 'utf8')) as { cases: Case[] };

const sorted = (a: number[]) => [...a].sort((x, y) => x - y).join('+');
function run(split: Case['split']) {
  let exact = 0, extra = 0, missed = 0; const groups: Record<string, [number, number]> = {}, wrong: string[] = [];
  const mine = cases.filter((c) => c.split === split);
  for (const c of mine) {
    const want = c.expected.map((e) => e.amount), got = validateItems(parseByRules(c.text).items, []).map((i) => i.amount);
    const ok = sorted(want) === sorted(got), left = [...got];
    for (const w of want) { const i = left.indexOf(w); if (i >= 0) left.splice(i, 1); else missed++; }
    extra += left.length; exact += Number(ok); const g = (groups[c.tags[0]] ??= [0, 0]); g[0] += Number(ok); g[1]++;
    if (!ok) wrong.push(`  ${c.id} [${c.tags[0]}] "${c.text}" expected ${sorted(want) || 'nothing'}, got ${sorted(got) || 'nothing'}`);
  }
  return { result: { cases: mine.length, exact, wilson95_pct: wilson(exact, mine.length), wrong_amounts_shown: extra, missed, exact_by_group: Object.fromEntries(Object.entries(groups).map(([k, v]) => [k, v.join('/')])) }, wrong };
}
const work = run('work');
console.log('work', work.result); console.log(work.wrong.join('\n'));
if (kept) {
  const k = run('kept').result;
  console.log('kept', k);
  if (name) {
    const file = 'sim/out/ai-eval-hard.json', old = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : { note: 'Rules only, 60 hard synthetic sentences. Gemini has not been scored on this set. The same AI assistant wrote the sentences and the rules, so the set is not independent.', runs: {} };
    old.runs[name] = { run_at: new Date().toISOString().slice(0, 10), work: work.result, kept: k };
    mkdirSync('sim/out', { recursive: true }); writeFileSync(file, JSON.stringify(old, null, 2) + '\n');
  }
}
