const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');
const ts = require('typescript');

const source = fs.readFileSync(path.resolve(__dirname, '../src/features/profile/utils/grabcadPortfolioValidation.ts'), 'utf8');
const javascript = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
const loaded = { exports: {} };
vm.runInNewContext(`(function(exports, require, module) { ${javascript}\n})(module.exports, require, module);`, { module: loaded, require, URL }, { filename: 'grabcadPortfolioValidation.ts' });
const { normalizeGrabCadProfileUrl, normalizeGrabCadProjectUrl, normalizeGrabCadPreviewUrl, parseStudentMetric } = loaded.exports;

test('accepts only HTTPS GrabCAD profile and project links', () => {
  assert.equal(normalizeGrabCadProfileUrl('https://grabcad.com/student-1/'), 'https://grabcad.com/student-1');
  assert.equal(normalizeGrabCadProfileUrl('https://example.com/student-1'), null);
  assert.equal(normalizeGrabCadProjectUrl('https://grabcad.com/library/widget-1'), 'https://grabcad.com/library/widget-1');
  assert.equal(normalizeGrabCadProjectUrl('http://grabcad.com/library/widget-1'), null);
});

test('validates optional preview links and student-entered counts', () => {
  assert.equal(normalizeGrabCadPreviewUrl(''), '');
  assert.equal(normalizeGrabCadPreviewUrl('https://cdn.example.com/preview.png'), 'https://cdn.example.com/preview.png');
  assert.equal(normalizeGrabCadPreviewUrl('javascript:alert(1)'), null);
  assert.deepEqual(JSON.parse(JSON.stringify(parseStudentMetric('12'))), { valid: true, value: 12 });
  assert.deepEqual(JSON.parse(JSON.stringify(parseStudentMetric(''))), { valid: true, value: null });
  assert.equal(parseStudentMetric('-1').valid, false);
  assert.equal(parseStudentMetric('1.2').valid, false);
});
