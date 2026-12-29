import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { promptText } from '../../lib/ai/gemini';
import { wilson } from '../../sim/eval-gate';
import { checkPrompt, fingerprint } from '../../sim/prompt-check';

const measured = JSON.parse(readFileSync('data/ai-eval/prompt.json', 'utf8'));
describe('the prompt that 97/100 belongs to', () => {
  it('is the one in the code', () => { expect(checkPrompt(measured).ok).toBe(true); });
  it('one changed word is noticed', () => { expect(checkPrompt(measured, fingerprint(promptText() + '.')).ok).toBe(false); });
});
it('interval of a share (Wilson, 95%)', () => {
  expect(wilson(97, 100)).toEqual([91.5, 99]);
  expect(wilson(13, 60)).toEqual([13.1, 33.6]);
});
