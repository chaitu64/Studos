import test from 'node:test';
import assert from 'node:assert/strict';
import { formatInstitutionName } from '../src/utils/institutionDisplay.ts';

test('institution display uses verified short names and removes address suffixes', () => {
  assert.equal(
    formatInstitutionName('Vasireddy Venkatadri Institute of Technology, Nambur (V), Pedakakani(M), PIN-522508(CC-BQ)'),
    'Vasireddy Venkatadri Institute of Technology',
  );
  assert.equal(formatInstitutionName('Example Engineering College, Nambur (V), PIN-522508'), 'Example Engineering College');
});

test('institution display preserves ordinary names and handles empty values', () => {
  assert.equal(formatInstitutionName('Institute of Science, Main Campus'), 'Institute of Science, Main Campus');
  assert.equal(formatInstitutionName('  '), '');
  assert.equal(formatInstitutionName(null), '');
});
