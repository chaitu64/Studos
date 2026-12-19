import React, { useMemo, useRef, useState } from 'react';
import { Ionicons } from '@expo/vector-icons';
import { KeyboardAvoidingView, Modal, Platform, Pressable, Text, TextInput, View } from 'react-native';
import { Colors, BorderRadius, Typography } from '../../constants/theme';
import {
  academicPrograms, branchesForProgram, findAcademicProgram, graduationYearOptions, normalizeAcademicName,
  shouldUpdateSuggestedGraduationYear, studyYearOptions, suggestedGraduationYear,
} from '../../data/academicCatalog';
import SearchableSelect from './SearchableSelect';
import { searchInstitutions } from '../../services/shared/institutions/institutionService';

type Props = {
  college: string;
  degree: string;
  branch: string;
  studyYear: string;
  graduationYear: string;
  programDuration: string;
  onChange: (key: 'college' | 'degree' | 'branch' | 'studyYear' | 'graduationYear' | 'programDuration', value: string) => void;
  onBranchReviewChange?: (needsReview: boolean) => void;
  onStudyYearReviewChange?: (needsReview: boolean) => void;
  errors?: Partial<Record<'college' | 'degree' | 'branch' | 'studyYear' | 'graduationYear', string>>;
};

const currentYear = new Date().getFullYear();
export default function AcademicIdentityFields({ college, degree, branch, studyYear, graduationYear, programDuration, onChange, onBranchReviewChange, onStudyYearReviewChange, errors }: Props) {
  const [customTarget, setCustomTarget] = useState<'studyYear' | 'graduationYear' | 'programDuration' | null>(null);
  const [customValue, setCustomValue] = useState('');
  const program = findAcademicProgram(degree);
  const selectedDuration = Number(programDuration) || program?.durationYears || undefined;
  const normalYearOptions = useMemo(() => studyYearOptions(degree, Number(programDuration) || undefined), [degree, programDuration]);
  const specializations = branchesForProgram(degree);
  const graduationYears = useMemo(() => graduationYearOptions(degree, currentYear, Number(programDuration) || undefined), [degree, programDuration]);
  const previousSuggestion = useRef('');
  const manuallyEditedYear = useRef(Boolean(graduationYear));

  const openCustomEntry = (target: 'studyYear' | 'graduationYear' | 'programDuration') => {
    setCustomValue(target === 'studyYear' ? studyYear : target === 'graduationYear' ? graduationYear : programDuration);
    setCustomTarget(target);
  };
  const saveCustomEntry = () => {
    const value = customValue.trim();
    if (!value) return;
    if (customTarget === 'studyYear' && (!/^\d{1,2}$/.test(value) || Number(value) < 1 || Number(value) > 12)) return;
    if (customTarget === 'graduationYear' && (!/^\d{4}$/.test(value) || Number(value) < currentYear || Number(value) > 2200)) return;
    if (customTarget === 'programDuration' && (!/^\d{1,2}(?:\.5)?$/.test(value) || Number(value) < 1 || Number(value) > 12)) return;
    if (customTarget) updateField(customTarget, value);
    setCustomTarget(null);
  };

  const updateField = (key: 'college' | 'degree' | 'branch' | 'studyYear' | 'graduationYear' | 'programDuration', value: string) => {
    if (key === 'programDuration') {
      onChange(key, value.trim());
      const duration = Number(value);
      onStudyYearReviewChange?.(Boolean(studyYear && duration && Number(studyYear) > Math.ceil(duration)));
      const nextSuggestion = suggestedGraduationYear(degree, studyYear, currentYear, new Date().getMonth(), duration || undefined);
      if (nextSuggestion && shouldUpdateSuggestedGraduationYear(graduationYear, previousSuggestion.current, manuallyEditedYear.current)) {
        previousSuggestion.current = nextSuggestion;
        onChange('graduationYear', nextSuggestion);
      }
      return;
    }
    if (key === 'graduationYear') {
      manuallyEditedYear.current = true;
      onChange(key, value);
      return;
    }
    onChange(key, value);
    if (key === 'degree') {
      onChange('programDuration', '');
      const nextProgram = findAcademicProgram(value);
      const nextOptions = branchesForProgram(value);
      const branchMatches = nextOptions.some((option) => normalizeAcademicName(option.value) === normalizeAcademicName(branch) || option.keywords?.some((keyword) => normalizeAcademicName(keyword) === normalizeAcademicName(branch)));
      onBranchReviewChange?.(Boolean(branch.trim() && !branchMatches));
      const nextDuration = nextProgram?.durationYears;
      onStudyYearReviewChange?.(Boolean(studyYear && nextDuration && (!/^\d+$/.test(studyYear) || Number(studyYear) > Math.ceil(nextDuration))));
    } else if (key === 'branch') {
      onBranchReviewChange?.(false);
    } else if (key === 'studyYear') {
      onStudyYearReviewChange?.(false);
    }
    if (key === 'degree' || key === 'studyYear') {
      const nextSuggestion = suggestedGraduationYear(key === 'degree' ? value : degree, key === 'studyYear' ? value : studyYear, currentYear, new Date().getMonth(), key === 'degree' ? undefined : Number(programDuration) || undefined);
      if (nextSuggestion && shouldUpdateSuggestedGraduationYear(graduationYear, previousSuggestion.current, manuallyEditedYear.current)) {
        previousSuggestion.current = nextSuggestion;
        onChange('graduationYear', nextSuggestion);
      }
    }
  };

  return <View style={{ gap: 8 }}>
    <SearchableSelect
      label="College or university *"
      value={college}
      options={[]}
      onChange={(value) => updateField('college', value)}
      placeholder="Select college or university"
      allowCustom
      manualActionAccessibilityLabel="Add college or university manually"
      searchProvider={searchInstitutions}
      error={errors?.college}
    />
    <SearchableSelect
      label="Degree *"
      value={degree}
      options={academicPrograms}
      onChange={(value) => updateField('degree', value)}
      placeholder="Select degree"
      allowCustom
      manualActionAccessibilityLabel="Add degree manually"
      error={errors?.degree}
    />
    <SearchableSelect
      label="Branch / Major *"
      value={branch}
      options={specializations}
      onChange={(value) => updateField('branch', value)}
      placeholder={program ? 'Select branch or major' : 'Select degree'}
      allowCustom
      manualActionAccessibilityLabel="Add branch or major manually"
      error={errors?.branch}
    />
    {program && program.durationVariations.length > 1 ? <View style={{ gap: 6 }}><Text style={styles.label}>Program duration</Text><View style={styles.chips}>{program.durationVariations.map((years) => { const value = String(years); const selected = String(selectedDuration) === value; return <Pressable key={value} accessibilityRole="button" accessibilityLabel={`${years} year program duration`} accessibilityState={{ selected }} onPress={() => updateField('programDuration', value)} style={[styles.chip, selected && styles.chipSelected]}>{selected ? <Ionicons name="checkmark" size={15} color={Colors.primary}/> : null}<Text style={[styles.chipText, selected && styles.chipTextSelected]}>{years} years</Text></Pressable>; })}<Pressable accessibilityRole="button" accessibilityLabel="Enter a custom program duration" accessibilityHint="Opens the duration entry form" onPress={() => openCustomEntry('programDuration')} style={styles.iconChip}><Ionicons name="add" size={18} color={Colors.primary}/></Pressable></View></View> : !program?.durationYears ? <View style={{ gap: 6 }}><View style={styles.customLabelRow}><Text style={styles.label}>Program duration</Text><Pressable accessibilityRole="button" accessibilityLabel="Enter a custom program duration" accessibilityHint="Opens the duration entry form" onPress={() => openCustomEntry('programDuration')} style={styles.labelIcon}><Ionicons name="add" size={18} color={Colors.primary}/></Pressable></View>{programDuration ? <Text style={styles.durationNote}>{programDuration} years</Text> : null}</View> : null}
    <View style={{ gap: 6 }}>
      <Text style={styles.label}>Study year *</Text>
      <View style={styles.chips}>{normalYearOptions.map((option) => { const selected = studyYear === option.value; return <Pressable key={option.value} accessibilityRole="button" accessibilityState={{ selected }} accessibilityLabel={`${option.label}${selected ? ', selected' : ''}`} onPress={() => updateField('studyYear', option.value)} style={[styles.chip, selected && styles.chipSelected]}>{selected ? <Ionicons name="checkmark" size={15} color={Colors.primary}/> : null}<Text style={[styles.chipText, selected && styles.chipTextSelected]}>{option.label}</Text></Pressable>; })}<Pressable accessibilityRole="button" accessibilityLabel="Enter a custom study year" accessibilityHint="Opens the year entry form" onPress={() => openCustomEntry('studyYear')} style={styles.iconChip}><Ionicons name="add" size={18} color={Colors.primary}/></Pressable></View>
    </View>
    <View style={{ gap: 6 }}>
      <Text style={styles.label}>Graduation year (Optional)</Text>
      <View style={styles.chips}>{graduationYears.map((option) => { const selected = graduationYear === option.value; return <Pressable key={option.value} accessibilityRole="button" accessibilityState={{ selected }} accessibilityLabel={`${option.label}${selected ? ', selected. Tap again to clear' : ''}`} onPress={() => updateField('graduationYear', selected ? '' : option.value)} style={[styles.chip, selected && styles.chipSelected]}>{selected ? <Ionicons name="checkmark" size={15} color={Colors.primary}/> : null}<Text style={[styles.chipText, selected && styles.chipTextSelected]}>{option.label}</Text></Pressable>; })}{graduationYear && !graduationYears.some(option => option.value === graduationYear) ? <Pressable accessibilityRole="button" accessibilityLabel="Clear graduation year" onPress={() => updateField('graduationYear', '')} style={styles.iconChip}><Ionicons name="close" size={17} color={Colors.textMuted}/></Pressable> : null}<Pressable accessibilityRole="button" accessibilityLabel="Enter a custom graduation year" accessibilityHint="Opens the year entry form" onPress={() => openCustomEntry('graduationYear')} style={styles.iconChip}><Ionicons name="add" size={18} color={Colors.primary}/></Pressable></View>
    </View>
    <Modal transparent visible={Boolean(customTarget)} animationType="fade" onRequestClose={() => setCustomTarget(null)}>
      <View style={styles.modalOverlay}><Pressable accessibilityRole="button" accessibilityLabel="Close custom value entry" onPress={() => setCustomTarget(null)} style={styles.modalScrim}/><KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.modalKeyboard}><View style={styles.customSheet}>
        <Text style={styles.sheetTitle}>{customTarget === 'studyYear' ? 'Custom study year' : customTarget === 'graduationYear' ? 'Expected graduation year' : 'Program duration'}</Text>
        <TextInput autoFocus accessibilityLabel="Custom academic value" value={customValue} onChangeText={(value) => setCustomValue(value.replace(/[^0-9]/g, '').slice(0, 4))} keyboardType="number-pad" placeholder={customTarget === 'graduationYear' ? String(currentYear) : customTarget === 'programDuration' ? 'Years' : 'Year number'} placeholderTextColor={Colors.textSubtle} style={styles.durationInput}/>
        <View style={styles.sheetActions}><Pressable accessibilityRole="button" onPress={() => setCustomTarget(null)} style={styles.sheetCancel}><Text style={styles.sheetCancelText}>Cancel</Text></Pressable><Pressable accessibilityRole="button" onPress={saveCustomEntry} style={styles.sheetSave}><Text style={styles.sheetSaveText}>Apply</Text></Pressable></View>
      </View></KeyboardAvoidingView></View>
    </Modal>
  </View>;
}

const styles = { label: { color: Colors.textSecondary, fontSize: 12, fontWeight: Typography.semiBold as '600' }, chips: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: 7 }, chip: { minWidth: 58, minHeight: 38, paddingHorizontal: 10, borderRadius: BorderRadius.md, borderWidth: 1, borderColor: Colors.border, backgroundColor: Colors.surface, alignItems: 'center' as const, justifyContent: 'center' as const, flexDirection: 'row' as const, gap: 4 }, chipSelected: { borderColor: Colors.primary, backgroundColor: Colors.surfaceHighlight }, chipText: { color: Colors.textSecondary, fontSize: 12 }, chipTextSelected: { color: Colors.primary, fontWeight: Typography.semiBold as '600' }, iconChip: { width: 38, height: 38, borderRadius: BorderRadius.md, borderWidth: 1, borderColor: Colors.border, backgroundColor: Colors.surface, alignItems: 'center' as const, justifyContent: 'center' as const }, customLabelRow: { flexDirection: 'row' as const, justifyContent: 'space-between' as const, alignItems: 'center' as const }, labelIcon: { width: 32, height: 30, alignItems: 'center' as const, justifyContent: 'center' as const }, durationInput: { minHeight: 42, paddingHorizontal: 12, borderRadius: BorderRadius.md, borderWidth: 1, borderColor: Colors.border, backgroundColor: Colors.surface, color: Colors.textPrimary, fontSize: 14 }, durationNote: { color: Colors.textMuted, fontSize: 11 }, modalOverlay: { flex: 1, justifyContent: 'flex-end' as const, backgroundColor: Colors.overlay }, modalScrim: { ...({ position: 'absolute' as const, top: 0, right: 0, bottom: 0, left: 0 }), backgroundColor: 'transparent' }, modalKeyboard: { width: '100%', alignItems: 'center' as const }, customSheet: { width: '100%' as const, maxWidth: 560, padding: 18, paddingBottom: 24, borderTopLeftRadius: 18, borderTopRightRadius: 18, borderWidth: 1, borderColor: Colors.border, backgroundColor: Colors.surfaceElevated, gap: 12 }, sheetTitle: { color: Colors.textPrimary, fontSize: 15, fontWeight: Typography.bold as '700' }, sheetActions: { flexDirection: 'row' as const, justifyContent: 'flex-end' as const, gap: 10 }, sheetCancel: { minHeight: 42, paddingHorizontal: 14, justifyContent: 'center' as const }, sheetCancelText: { color: Colors.textMuted, fontSize: 13 }, sheetSave: { minHeight: 42, minWidth: 82, alignItems: 'center' as const, justifyContent: 'center' as const, borderRadius: BorderRadius.md, backgroundColor: Colors.primary }, sheetSaveText: { color: '#FFFFFF', fontWeight: Typography.semiBold as '600', fontSize: 13 } };
