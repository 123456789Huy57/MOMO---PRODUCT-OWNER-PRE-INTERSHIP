import { createHash } from 'node:crypto';
import { promptText } from '../lib/ai/gemini';

export const fingerprint = (text = promptText()) => createHash('sha256').update(text).digest('hex').slice(0, 16);

/** The 97/100 belongs to one prompt. If the prompt changes, that number no longer describes the product. */
export function checkPrompt(measured: { fingerprint: string; run_on: string }, now = fingerprint()): { ok: boolean; text: string } {
  return { ok: now === measured.fingerprint, text: `prompt ${now}, last scored ${measured.run_on} with ${measured.fingerprint}` };
}
