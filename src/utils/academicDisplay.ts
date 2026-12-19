import { academicPrograms, normalizeAcademicName } from '@/data/academicCatalog';

const DISPLAY_ABBREVIATIONS: Record<string, string> = {
  'artificial intelligence and machine learning': 'AI&ML',
  'computer science and engineering': 'CSE',
  'electronics and communication engineering': 'ECE',
  'electrical and electronics engineering': 'EEE',
  'electrical engineering': 'EE',
  'mechanical engineering': 'ME',
  'civil engineering': 'CE',
  'information technology': 'IT',
  'artificial intelligence and data science': 'AI&DS',
  'computer science and business systems': 'CSBS',
  'electronics and instrumentation engineering': 'EIE',
  'instrumentation and control engineering': 'ICE',
  'chemical engineering': 'ChemE',
  'aerospace engineering': 'AE',
  'aeronautical engineering': 'AeroE',
  'automobile engineering': 'AutoE',
  'biomedical engineering': 'BME',
  'biotechnology': 'Biotech',
  'mechatronics engineering': 'MTE',
  'robotics and automation': 'R&A',
  'cyber security': 'CyberSec',
  'data science': 'DS',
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

const normalizeBranch = (value: string) => value.trim().toLocaleLowerCase('en-IN');
const abbreviationByCatalogName = new Map<string, string>();
for (const program of academicPrograms) {
  for (const branch of program.branches) {
    for (const alias of branch.keywords || []) {
      const candidate = alias.trim();
      if (candidate && candidate === candidate.toUpperCase() && /^[A-Z0-9&+-]{2,8}$/.test(candidate) && !['NA', 'N/A'].includes(candidate)) {
        abbreviationByCatalogName.set(normalizeAcademicName(branch.value), candidate);
      }
    }
  }
}

/** Compact, exact-name branch labels for display; unrecognized names remain unchanged. */
export function formatBranchForDisplay(branch?: string | null) {
  const value = branch?.trim();
  if (!value) return '';
  return DISPLAY_ABBREVIATIONS[normalizeBranch(value)] || abbreviationByCatalogName.get(normalizeAcademicName(value)) || value;
}
