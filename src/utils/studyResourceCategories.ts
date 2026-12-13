import type { StudyResourceType } from '../types/index';

export const STUDY_RESOURCE_CATEGORIES: readonly { value: StudyResourceType | 'all'; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'notes', label: 'Notes' },
  { value: 'previous_paper', label: 'Past Papers' },
  { value: 'important_questions', label: 'Important Questions' },
  { value: 'lab_manual', label: 'Lab Manuals' },
  { value: 'study_guide', label: 'Study Guides' },
];

const categoryLabels = new Map(STUDY_RESOURCE_CATEGORIES.map(({ value, label }) => [value, label]));

export function studyResourceCategoryLabel(value?: string | null): string {
  if (!value) return '';
  return categoryLabels.get(value as StudyResourceType) || value.replaceAll('_', ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());
}
