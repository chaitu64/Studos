const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');
const ts = require('typescript');

const source = fs.readFileSync(path.resolve(__dirname, '../src/services/v2/content/recommendationOrdering.ts'), 'utf8');
const javascript = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
const loaded = { exports: {} };
vm.runInNewContext(`(function(exports, require, module) { ${javascript}\n})(module.exports, require, module);`, { module: loaded, require }, { filename: 'recommendationOrdering.ts' });
const { preserveRecommendationOrder } = loaded.exports;

test('keeps RPC rank order and removes duplicate or RLS-hidden content', () => {
  const rows = [{ id: 'third', title: 'Third' }, { id: 'first', title: 'First' }, { id: 'third', title: 'Duplicate' }];
  const ordered = preserveRecommendationOrder(['first', 'hidden', 'third', 'third'], rows, (row) => row.id);
  assert.equal(ordered.length, 2);
  assert.equal(ordered[0].title, 'First');
  assert.equal(ordered[1].title, 'Third');
});
