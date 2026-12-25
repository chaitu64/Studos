const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');
const ts = require('typescript');

const source = fs.readFileSync(path.resolve(__dirname, '../src/utils/username.ts'), 'utf8');
const javascript = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
const loaded = { exports: {} };
vm.runInNewContext(`(function(exports, require, module) { ${javascript}\n})(module.exports, require, module);`, { module: loaded, require }, { filename: 'src/utils/username.ts' });
const { normalizeUsername, validateUsername, usernameSaveError } = loaded.exports;

test('normalizes usernames to lowercase and removes the display prefix', () => {
  assert.equal(normalizeUsername('  @Leela_7  '), 'leela_7');
});

test('validates the supported username format and length', () => {
  assert.equal(validateUsername('a1_'), null);
  assert.equal(validateUsername('ab'), 'Minimum 3 characters');
  assert.equal(validateUsername('_abc'), 'Invalid username format');
  assert.equal(validateUsername('has space'), 'Invalid username format');
  assert.equal(validateUsername('a'.repeat(31)), 'Invalid username format');
});

test('maps the username unique and format constraints to inline messages', () => {
  assert.equal(usernameSaveError({ code: '23505', message: 'profiles_username_unique' }), 'Username already taken');
  assert.equal(usernameSaveError({ code: '23514', message: 'profiles_username_format' }), 'Invalid username format');
  assert.equal(usernameSaveError({ code: '23505', message: 'other_unique' }), null);
});
