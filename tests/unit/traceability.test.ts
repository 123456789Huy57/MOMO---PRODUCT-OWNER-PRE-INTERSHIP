import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { expect, it } from 'vitest';

const read = (f: string) => readFileSync(f, 'utf8');
const all = (text: string, re: RegExp) => [...new Set([...text.matchAll(re)].map((m) => m[1]))].sort();

// Every rule in docs/business-rules.md has a describe block in rules.test.ts, and the other way round.
it('each business rule in the document has its own tests', () => {
  const documented = all(read('docs/business-rules.md'), /^\| (BR\d\d) \|/gm);
  const tested = all(read('tests/unit/rules.test.ts'), /^describe\('(BR\d\d) /gm);
  expect(documented).toHaveLength(14);
  expect(tested).toEqual(documented);
});

it('every FR, NFR, US, D and S code used in the code is explained in docs/spec.md', () => {
  const files = (dir: string): string[] => readdirSync(dir).flatMap((f) => { const p = `${dir}/${f}`; return statSync(p).isDirectory() ? (f === 'out' ? [] : files(p)) : /\.(ts|tsx|sql)$/.test(p) ? [p] : []; });
  const code = ['app', 'components', 'lib', 'sim', 'e2e'].flatMap(files).map(read).join('\n');
  const table = read('docs/spec.md').split('## Bảng tra mã')[1].split('Không thấy trong repo')[0];
  const known = all(table, /\b((?:N?FR|US)\d\d|[DS]\d)\b/g);
  // D and S codes only where a comment names them: "decision D6", "D2 Daily allowances", "/** S5: ..."
  const used = [...all(code, /\b((?:N?FR|US)\d\d)\b/g), ...all(code, /(?:decision |of |row in )(D\d)\b/g), ...all(code, /\/\*\*\s*\*?\s*(S\d):/g)];
  expect(used.length).toBeGreaterThan(25);
  expect(used.filter((c) => !known.includes(c))).toEqual([]);
});

it('every acceptance criterion in docs/spec.md names a test that exists', () => {
  const rows = [...read('docs/spec.md').matchAll(/^\| (AC\d\.\d) .*\| `([^`]+)` › (.+) \|$/gm)];
  expect(rows.length).toBe(all(read('docs/spec.md'), /^\| (AC\d\.\d)/gm).length);
  expect(rows.filter(([, , file, name]) => !existsSync(file) || !read(file).includes(name)).map((r) => r[1])).toEqual([]);
});
