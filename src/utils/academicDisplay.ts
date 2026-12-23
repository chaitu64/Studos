import { academicPrograms, normalizeAcademicName } from '@/data/academicCatalog';
import { formatInstitutionName } from '@/utils/institutionDisplay';

const BRANCH_ABBREVIATIONS: Record<string, string> = {
  'computer science and engineering': 'CSE',
  'artificial intelligence and machine learning': 'AIML',
  'artificial intelligence and data science': 'AIDS',
  'computer science and engineering artificial intelligence and machine learning': 'CSE-AIML',
  'computer science and engineering data science': 'CSE-DS',
  'computer science and engineering cyber security': 'CSE-CS',
  'computer science and engineering iot': 'CSE-IoT',
  'electronics and communication engineering': 'ECE',
  'electrical and electronics engineering': 'EEE',
  'information technology': 'IT',
  'mechanical engineering': 'ME',
  'civil engineering': 'CE',
  'chemical engineering': 'CHE',
  'electronics and instrumentation engineering': 'EIE',
  'biotechnology': 'BT',
  'automobile engineering': 'AE',
  'aerospace engineering': 'ASE',
  'robotics and automation': 'R&A',
  'data science': 'DS',
  'cyber security': 'CS',
  'artificial intelligence': 'AI',
  'electrical engineering': 'EE',
  'computer science and business systems': 'CSBS',
  'instrumentation and control engineering': 'ICE',
  'aeronautical engineering': 'AeroE',
  'biomedical engineering': 'BME',
  'mechatronics engineering': 'MTE',
  'internet of things': 'IoT',
  'industrial engineering': 'IE',
  'manufacturing engineering': 'MfgE',
  'mining engineering': 'MinE',
  'petroleum engineering': 'PetE',
  'agricultural engineering': 'AgriE',
  'environmental engineering': 'EnvE',
  'marine engineering': 'MarE',
  'metallurgical engineering': 'MetE',
  'materials science and engineering': 'MSE',
  'food technology': 'FoodTech',
  'textile technology': 'TextileTech',
  'production engineering': 'ProdE',
  'structural engineering': 'StructE',
  'power engineering': 'PowerE',
  'vlsi design': 'VLSI',
  'telecommunication engineering': 'Telecom',
  'software engineering': 'SWE',
  'cloud computing': 'Cloud',
  'blockchain technology': 'Blockchain',
  'big data analytics': 'BDA',
  'computer networks': 'CN',
  'embedded systems': 'Embedded',
  'renewable energy engineering': 'REE',
  'nuclear engineering': 'NE',
  'geoinformatics': 'GeoInfo',
  'water resources engineering': 'WRE',
  'transportation engineering': 'TranspoE',
  'construction technology': 'ConstTech',
};
// Parenthetical CSE specializations appear in several university catalogs.
Object.assign(BRANCH_ABBREVIATIONS, {
  'computer science and engineering (ai & ml)': 'CSE-AIML',
  'computer science and engineering (artificial intelligence and machine learning)': 'CSE-AIML',
  'computer science and engineering (data science)': 'CSE-DS',
  'computer science and engineering (cyber security)': 'CSE-CS',
  'computer science and engineering (iot)': 'CSE-IoT',
});

const DEGREE_ABBREVIATIONS: Record<string, string> = {
  'bachelor of technology': 'B.Tech', 'master of technology': 'M.Tech',
  'bachelor of engineering': 'B.E.', 'master of engineering': 'M.E.',
  'bachelor of computer applications': 'BCA', 'master of computer applications': 'MCA',
  'bachelor of business administration': 'BBA', 'master of business administration': 'MBA',
  'bachelor of science': 'B.Sc', 'master of science': 'M.Sc', 'doctor of philosophy': 'Ph.D.',
};
const degreeByName = new Map(Object.entries(DEGREE_ABBREVIATIONS).map(([name, abbreviation]) => [normalizedDegree(name), abbreviation]));

function normalizedDegree(value: string) { return value.toLocaleLowerCase('en-IN').replace(/\([^)]*\)/g, '').replace(/[^a-z0-9]/g, ''); }

const normalized = (value: string) => normalizeAcademicName(value).replace(/and/g, '');
const branchByName = new Map<string, string>();
const existingBranchAbbreviation = new Map<string, string>();
for (const [name, abbreviation] of Object.entries(BRANCH_ABBREVIATIONS)) branchByName.set(normalized(name), abbreviation);
for (const program of academicPrograms) {
  for (const branch of program.branches) {
    const nameKey = normalized(branch.value);
    if (!branchByName.has(nameKey)) {
      const alias = (branch.keywords || []).find((keyword) => /^[A-Z0-9&+-]{2,8}$/.test(keyword.trim()));
      if (alias) branchByName.set(nameKey, alias.trim());
    }
    for (const alias of branch.keywords || []) {
      if (/^[A-Z][A-Z0-9&+-]{1,7}$/.test(alias.trim())) existingBranchAbbreviation.set(normalized(alias), alias.trim());
    }
  }
}

const branchTypoAliases: Record<string, string> = {
  'computeracienceenginerring': 'CSE',
  'computerscienceenginerring': 'CSE',
  'aiml': 'AIML', 'aids': 'AIDS', 'aiandml': 'AIML', 'aiandds': 'AIDS',
  'cseaiml': 'CSE-AIML', 'cseds': 'CSE-DS', 'csecs': 'CSE-CS', 'cseiot': 'CSE-IoT',
  'ece': 'ECE', 'eee': 'EEE', 'it': 'IT', 'me': 'ME', 'ce': 'CE', 'che': 'CHE', 'eie': 'EIE',
  'bt': 'BT', 'ae': 'AE', 'ase': 'ASE', 'ra': 'R&A', 'ds': 'DS', 'cs': 'CS', 'ai': 'AI',
};

export function formatBranch(value?: string | null): string {
  const original = value?.trim();
  if (!original) return '';
  const key = normalized(original);
  return branchTypoAliases[key] || existingBranchAbbreviation.get(key) || branchByName.get(key) || original;
}

export function formatBranchForDisplay(value?: string | null): string { return formatBranch(value); }

export function formatDegree(value?: string | null): string {
  const original = value?.trim();
  if (!original) return '';
  const key = normalizedDegree(original);
  const alreadyAbbreviated = Object.values(DEGREE_ABBREVIATIONS).find((abbreviation) => normalizedDegree(abbreviation) === key);
  return alreadyAbbreviated || degreeByName.get(key) || original;
}

export function formatCollege(value?: string | null): string { return formatInstitutionName(value); }

export type AcademicInfo = {
  college?: string | null;
  degree?: string | null;
  branch?: string | null;
  studyYear?: string | number | null;
  gradYear?: string | number | null;
};

export function formatAcademicInfo(info: AcademicInfo, options: { includeCollege?: boolean; includeDegree?: boolean; includeBranch?: boolean; includeYear?: boolean; includeGradYear?: boolean } = {}): string {
  const { includeCollege = true, includeDegree = true, includeBranch = true, includeYear = true, includeGradYear = true } = options;
  const parts = [
    includeCollege ? formatCollege(info.college) : '',
    includeDegree ? formatDegree(info.degree) : '',
    includeBranch ? formatBranch(info.branch) : '',
    includeYear && info.studyYear != null && String(info.studyYear).trim() ? `Year ${info.studyYear}` : '',
    includeGradYear && info.gradYear != null && String(info.gradYear).trim() ? `Class of ${info.gradYear}` : '',
  ].filter(Boolean);
  return parts.filter((part, index) => parts.indexOf(part) === index).join(' · ');
}
