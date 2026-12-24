import { expect, it } from 'vitest';
import { checkGate } from '../../sim/eval-gate';

const gate = { min: { exact_sentence_pct: 84 }, max: { extra_items: 8 }, all_exact_tags: ['basic'] };
const failed = (s: Record<string, unknown>) => checkGate('rules', s, gate).filter((l) => !l.ok).length;

it('passes at the threshold and fails below it', () => {
  expect(failed({ exact_sentence_pct: 84, extra_items: 8, exact_by_tag: { basic: '29/29' } })).toBe(0);
  expect(failed({ exact_sentence_pct: 83.9, extra_items: 8, exact_by_tag: { basic: '29/29' } })).toBe(1);
  expect(failed({ exact_sentence_pct: 84, extra_items: 9, exact_by_tag: { basic: '28/29' } })).toBe(2);
});
it('a number that is missing fails instead of passing quietly', () => {
  expect(failed({})).toBe(3);
});
