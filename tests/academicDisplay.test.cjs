const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');
const ts = require('typescript');

const root = path.resolve(__dirname, '..');
function loadTypeScript(relativePath, aliases = {}) {
  const source = fs.readFileSync(path.join(root, relativePath), 'utf8');
  const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
  const loaded = { exports: {} };
  const localRequire = (name) => aliases[name] || require(name);
  vm.runInNewContext(`(function(exports, require, module) { ${js}\n})(module.exports, require, module);`, {
    module: loaded,
    require: localRequire,
  }, { filename: relativePath });
  return loaded.exports;
}

const catalog = loadTypeScript('src/data/academicCatalog.ts');
const institutions = loadTypeScript('src/utils/institutionDisplay.ts');
const display = loadTypeScript('src/utils/academicDisplay.ts', {
  '@/data/academicCatalog': catalog,
  '@/utils/institutionDisplay': institutions,
});

test('formats requested branches, including case, spacing, and specialization variants', () => {
  const cases = [
    [' Computer   Science and Engineering ', 'CSE'],
    ['Computer Acience Enginerring', 'CSE'],
    ['Artificial Intelligence & Machine Learning', 'AIML'],
    ['Artificial Intelligence and Data Science', 'AIDS'],
    ['Computer Science and Engineering (AI & ML)', 'CSE-AIML'],
    ['Computer Science and Engineering (Data Science)', 'CSE-DS'],
    ['Computer Science and Engineering (Cyber Security)', 'CSE-CS'],
    ['Computer Science and Engineering (IoT)', 'CSE-IoT'],
    ['ELECTRONICS AND COMMUNICATION ENGINEERING', 'ECE'],
    ['Cyber Security', 'CS'],
    ['AI&ML', 'AIML'],
  ];
  for (const [input, expected] of cases) assert.equal(display.formatBranch(input), expected);
});

test('uses catalog abbreviations for additional branches and preserves unknown names', () => {
  assert.equal(display.formatBranch('Instrumentation and Control Engineering'), 'ICE');
  assert.equal(display.formatBranch('A made-up branch'), 'A made-up branch');
  assert.equal(display.formatBranch(null), '');
  assert.equal(display.formatBranch('   '), '');
});

test('formats degree names and leaves existing abbreviations intact', () => {
  assert.equal(display.formatDegree('Bachelor of Technology'), 'B.Tech');
  assert.equal(display.formatDegree('master   of science'), 'M.Sc');
  assert.equal(display.formatDegree('Bachelor of Technology (B.Tech)'), 'B.Tech');
  assert.equal(display.formatDegree('B.Tech'), 'B.Tech');
  assert.equal(display.formatDegree(undefined), '');
});

test('formats verified college names and combines only present academic fields', () => {
  assert.equal(display.formatCollege('Vasireddy Venkatadri Institute of Technology'), 'VVIT');
  assert.equal(display.formatCollege('Unknown College'), 'Unknown College');
  assert.equal(display.formatAcademicInfo({ college: 'Vasireddy Venkatadri Institute of Technology', degree: 'Bachelor of Technology', branch: 'CSE', studyYear: 4, gradYear: 2027 }), 'VVIT · B.Tech · CSE · Year 4 · Class of 2027');
  assert.equal(display.formatAcademicInfo({ degree: null, branch: null }), '');
});
