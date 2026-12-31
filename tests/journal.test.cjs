const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
require.extensions['.ts'] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
  compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS },
}).outputText, filename);
const { isTechnicalPost, journalDate, storyArt } = require('../src/lib/journal.ts');

test('the journal cover follows calendar anniversaries and every stage has artwork', () => {
  for (const [day, stage] of [
    ['2026-05-03', 'boat'], ['2026-08-12', 'boat'],
    ['2027-02-11', 'boat'], ['2027-02-12', 'crawl'],
    ['2027-08-11', 'crawl'], ['2027-08-12', 'steps'],
    ['2029-08-11', 'steps'], ['2029-08-12', 'school'],
  ]) {
    const src = storyArt(day);
    assert.equal(src, `/yudan-${stage}.webp`);
    assert.ok(fs.statSync(path.join(__dirname, '../public', src)).size > 0);
  }
});

test('the home feature and journal distinguish family stories from technical notes', () => {
  assert.equal(isTechnicalPost({ tags: ['日常', '出生日记'] }), false);
  assert.equal(isTechnicalPost({ tags: ['开发工具', 'AI'] }), true);
  assert.equal(isTechnicalPost({ tags: [] }), false);
  assert.equal(journalDate('2026-08-02'), '8月2日');
});
