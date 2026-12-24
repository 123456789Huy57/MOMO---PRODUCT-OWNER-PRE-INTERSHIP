import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

// Every rule in docs/business-rules.md has a describe block in rules.test.ts, and the other way round.
it('each business rule in the document has its own tests', () => {
  const ids = (file: string, re: RegExp) => [...new Set([...readFileSync(file, 'utf8').matchAll(re)].map((m) => m[1]))].sort();
  const documented = ids('docs/business-rules.md', /^\| (BR\d\d) \|/gm);
  const tested = ids('tests/unit/rules.test.ts', /^describe\('(BR\d\d) /gm);
  expect(documented).toHaveLength(14);
  expect(tested).toEqual(documented);
});
