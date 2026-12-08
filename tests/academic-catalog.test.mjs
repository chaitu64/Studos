import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import {
  academicPrograms, branchCount, genuineBranchCount, branchesForProgram, findAcademicProgram, graduationYearOptions,
  searchAcademicOptions, shouldUpdateSuggestedGraduationYear,
  studyYearOptions, suggestedGraduationYear,
} from '../src/data/academicCatalog.ts';

const onboarding = await readFile(new URL('../src/app/onboarding.tsx', import.meta.url), 'utf8');
const selector = await readFile(new URL('../src/components/academic/SearchableSelect.tsx', import.meta.url), 'utf8');
const academicFields = await readFile(new URL('../src/components/academic/AcademicIdentityFields.tsx', import.meta.url), 'utf8');
const profileService = await readFile(new URL('../src/services/profileService.ts', import.meta.url), 'utf8');
const institutionService = await readFile(new URL('../src/services/institutionService.ts', import.meta.url), 'utf8');

test('catalog contains over 100 distinct program options with complete metadata', () => {
  assert.equal(academicPrograms.length, 120);
  assert.equal(new Set(academicPrograms.map(p => p.id)).size, academicPrograms.length);
  for (const program of academicPrograms) {
    for (const field of ['id','abbreviation','fullName','category','level','durationYears','durationVariations','branches','aliases']) assert.ok(field in program, `${program.value} missing ${field}`);
  }
  assert.equal(findAcademicProgram('BTech')?.fullName, 'Bachelor of Technology');
  assert.equal(findAcademicProgram('MBA')?.durationYears, 2);
  assert.ok(findAcademicProgram('MBBS'));
  assert.ok(findAcademicProgram('Integrated BSc-MSc'));
  assert.ok(branchCount() >= 300);
  assert.ok(genuineBranchCount() >= 300);
});

test('specialization lists are discipline dependent and searchable by abbreviation', () => {
  assert.ok(branchesForProgram('BTech').some(x => x.value === 'Artificial Intelligence and Machine Learning'));
  assert.ok(branchesForProgram('BTech').some(x => x.keywords?.includes('AIML')));
  assert.ok(branchesForProgram('BTech').some(x => x.keywords?.includes('AI&DS')));
  assert.ok(branchesForProgram('BA').some(x => x.value === 'History'));
  assert.ok(branchesForProgram('MBA').some(x => x.value === 'Business Analytics'));
  assert.ok(branchesForProgram('MBA').some(x => x.value === 'Not Applicable'));
  assert.ok(branchesForProgram('MBBS').some(x => x.value === 'Paediatrics'));
  assert.equal(branchesForProgram('MBBS').some(x => x.value === 'Pharmaceutics'), false);
  assert.equal(searchAcademicOptions(branchesForProgram('BTech'), 'CSE')[0]?.value, 'Computer Science and Engineering');
});

test('study year choices follow program duration and support variable research programs', () => {
  assert.deepEqual(studyYearOptions('BTech').map(x => x.value), ['1','2','3','4']);
  assert.deepEqual(studyYearOptions('MBA').map(x => x.value), ['1','2']);
  assert.deepEqual(studyYearOptions('Integrated BSc-MSc').map(x => x.value), ['1','2','3','4','5']);
  assert.deepEqual(studyYearOptions('BSc', 4).map(x => x.value), ['1','2','3','4']);
  assert.deepEqual(studyYearOptions('Custom programme', 3).map(x => x.value), ['1','2','3']);
  assert.deepEqual(studyYearOptions('MBBS').map(x => x.value), ['1','2','3','4','5','6']);
  assert.equal(studyYearOptions('PhD').length, 8);
});

test('graduation ranges and suggestions use current year, duration, study year and academic boundary', () => {
  assert.deepEqual(graduationYearOptions('BTech', 2026).map(x => x.value), ['2026','2027','2028','2029','2030']);
  assert.deepEqual(graduationYearOptions('MBA', 2026).map(x => x.value), ['2026','2027','2028']);
  assert.deepEqual(graduationYearOptions('Integrated BSc-MSc', 2026).map(x => x.value), ['2026','2027','2028','2029','2030','2031']);
  assert.deepEqual(graduationYearOptions('Custom programme', 2026, 5).map(x => x.value), ['2026','2027','2028','2029','2030','2031']);
  assert.equal(suggestedGraduationYear('BTech','1',2026,11), '2030');
  assert.equal(suggestedGraduationYear('MBA','1',2026,11), '2028');
  assert.equal(suggestedGraduationYear('BSc','1',2026,2), '2028');
  assert.equal(suggestedGraduationYear('Custom programme','1',2026,11,5), '2031');
  assert.equal(suggestedGraduationYear('PhD','3',2026), '');
  assert.equal(shouldUpdateSuggestedGraduationYear('2030','2029',false), false);
  assert.equal(shouldUpdateSuggestedGraduationYear('2029','2029',true), false);
});

test('institution search uses the live directory, bounded pagination, and inline manual entry', () => {
  assert.match(institutionService, /from\('institutions'\)/);
  assert.match(institutionService, /select\('id,name,district,state,aishe_code'\)/);
  assert.match(institutionService, /\.ilike\('name', pattern\)/);
  assert.match(institutionService, /\.range\(Math\.max\(0, offset\), Math\.max\(0, offset\) \+ pageSize - 1\)/);
  assert.doesNotMatch(institutionService, /\.eq\('is_active', true\)/);
  assert.match(academicFields, /options=\{\[\]\}/);
  assert.match(academicFields, /searchProvider=\{searchInstitutions\}/);
  assert.match(academicFields, /manualActionAccessibilityLabel="Add college or university manually"/);
  assert.match(academicFields, /manualActionAccessibilityLabel="Add degree manually"/);
  assert.match(academicFields, /manualActionAccessibilityLabel="Add branch or major manually"/);
  assert.match(academicFields, /accessibilityLabel="Enter a custom study year"/);
  assert.match(academicFields, /accessibilityLabel="Enter a custom graduation year"/);
  assert.match(selector, /onEndReached=\{loadMore\}/);
  assert.match(selector, /\}, 300\)/);
  assert.match(selector, /hasMore: result\.length === 30/);
  assert.match(selector, /setQuery\(''\)/);
  assert.match(onboarding, /AcademicIdentityFields college=\{fields\.college\}/);
  assert.match(onboarding, /college: fields\.college\.trim\(\), degree: fields\.degree\.trim\(\), branch: fields\.branch\.trim\(\)/);
});

test('academic values persist through the existing profile RPC with optional graduation year as integer or null', () => {
  assert.match(profileService, /db\.rpc\('save_student_profile'/);
  assert.match(profileService, /graduation_year: \(updated\.gradYear/);
  assert.match(profileService, /\? Number\(updated\.gradYear/);
  assert.match(academicFields, /Graduation year \(Optional\)/);
  assert.match(academicFields, /selected \? '' : option\.value/);
  assert.match(academicFields, /programDuration/);
  assert.match(onboarding, /programDuration=\{fields\.duration\}/);
});
