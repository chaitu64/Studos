const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');
const ts = require('typescript');

const source = fs.readFileSync(path.resolve(__dirname, '../src/services/v2/academic/resourceSearch.ts'), 'utf8');
const javascript = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
const loaded = { exports: {} };
vm.runInNewContext(`(function(exports, require, module) { ${javascript}\n})(module.exports, require, module);`, { module: loaded, require }, { filename: 'src/services/v2/academic/resourceSearch.ts' });
const { buildResourceSearchFilters } = loaded.exports;

test('builds root and related-table search filters separately for common terms', () => {
  for (const term of ['Rishitha', 'React', 'Mechanical']) {
    const filters = buildResourceSearchFilters(term);
    assert.ok(filters);
    assert.equal(filters.content, `title.ilike.%${term}%,description.ilike.%${term}%`);
    assert.equal(filters.details, `subject.ilike.%${term}%,resource_type.ilike.%${term}%,degree.ilike.%${term}%,legacy_college.ilike.%${term}%`);
    assert.doesNotMatch(filters.content, /resource_details\./);
    assert.doesNotMatch(filters.details, /title|description/);
  }
});

test('keeps case-insensitive ilike and partial multiword matching', () => {
  const filters = buildResourceSearchFilters('  rEaCt   Nat  ');
  assert.equal(filters.content, 'title.ilike.%rEaCt%Nat%,description.ilike.%rEaCt%Nat%');
});

test('normalizes hostile PostgREST logic and wildcard punctuation without creating a match-all filter', () => {
  assert.equal(buildResourceSearchFilters('Rishitha, React (Mechanical)')?.content, 'title.ilike.%Rishitha%React%Mechanical%,description.ilike.%Rishitha%React%Mechanical%');
  assert.equal(buildResourceSearchFilters('%*(),\\_'), null);
});
