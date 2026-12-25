import React, { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Typography } from '@/constants/theme';
import { v2ReadRepository } from '@/services/v2/core/v2ReadRepository';

export type ProfileTaxonomyKind = 'skill' | 'interest' | 'career_interest';
type TaxonomyOption = { domain_key: string; domain_label: string; option_type: string; label: string };
type DomainGroup = { key: string; label: string; options: TaxonomyOption[] };

let optionCache: TaxonomyOption[] | null = null;
let optionRequest: Promise<TaxonomyOption[]> | null = null;

function loadOptions(): Promise<TaxonomyOption[]> {
  if (optionCache) return Promise.resolve(optionCache);
  if (!optionRequest) {
    optionRequest = Promise.resolve(v2ReadRepository.schema().from('profile_taxonomy_options')
      .select('domain_key,domain_label,option_type,label')
      .order('domain_label', { ascending: true })
      .order('label', { ascending: true }))
      .then(({ data, error }) => {
        if (error) throw error;
        const loaded = data || [];
        optionCache = loaded;
        return loaded;
      }).finally(() => { optionRequest = null; });
  }
  return optionRequest;
}

function matchesKind(optionType: string, kind: ProfileTaxonomyKind) {
  const value = optionType.toLocaleLowerCase('en').replace(/[^a-z]/g, '');
  if (kind === 'skill') return value.includes('skill');
  if (kind === 'career_interest') return value.includes('career') && (value.includes('interest') || value.includes('role'));
  return value.includes('interest') && !value.includes('career');
}

function normalized(value: string) {
  return value.trim().toLocaleLowerCase('en').replace(/[^a-z0-9]+/g, '');
}

const branchAliases: Record<string, string[]> = {
  mechanical: ['mechanical', 'mech'],
  civil: ['civil'],
  cybersecurity: ['cybersecurity', 'cyber security', 'information security'],
  softwareit: ['software', 'computer science', 'computer engineering', 'information technology', 'cse', 'it'],
  aidatascience: ['artificial intelligence', 'ai', 'data science', 'machine learning', 'analytics'],
  electronics: ['electronics', 'electronic engineering', 'ece', 'embedded'],
  electrical: ['electrical', 'power engineering', 'eee'],
  design: ['design', 'graphic', 'product design', 'user experience'],
  business: ['business', 'management', 'commerce'],
  research: ['research', 'science'],
};

function matchesBranch(group: DomainGroup, branch: string) {
  const branchKey = normalized(branch);
  if (!branchKey) return false;
  const domainKey = normalized(group.key);
  const domainLabel = normalized(group.label);
  if (domainKey === branchKey || domainLabel === branchKey || domainLabel.includes(branchKey) || branchKey.includes(domainLabel)) return true;
  return (branchAliases[domainKey] || []).some((alias) => {
    const aliasKey = normalized(alias);
    return branchKey.includes(aliasKey) || aliasKey.includes(branchKey);
  });
}

export function ProfileTaxonomyPicker({ label, kind, values, branch, onChange }: {
  label: string;
  kind: ProfileTaxonomyKind;
  values: string[];
  branch?: string;
  onChange: (values: string[]) => void;
}) {
  const [visible, setVisible] = useState(false);
  const [options, setOptions] = useState<TaxonomyOption[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [search, setSearch] = useState('');
  const [manual, setManual] = useState('');
  const [expanded, setExpanded] = useState<string[]>([]);

  const fetchOptions = useCallback(async () => {
    setLoading(true); setLoadError('');
    try {
      const loaded = await loadOptions();
      setOptions(loaded);
      const first = loaded.find((option) => matchesKind(option.option_type, kind) && matchesBranch({ key: option.domain_key, label: option.domain_label, options: [option] }, branch || ''))
        || loaded.find((option) => matchesKind(option.option_type, kind));
      if (first) setExpanded((current) => current.length ? current : [first.domain_key || first.domain_label]);
    }
    catch (cause) { setLoadError(cause instanceof Error ? cause.message : 'Taxonomy options could not be loaded.'); }
    finally { setLoading(false); }
  }, [branch, kind]);

  const groups = useMemo(() => {
    const query = search.trim().toLocaleLowerCase('en');
    const byKey = new Map<string, DomainGroup>();
    for (const option of options) {
      if (!matchesKind(option.option_type, kind)) continue;
      if (query && !`${option.label} ${option.domain_label} ${option.domain_key}`.toLocaleLowerCase('en').includes(query)) continue;
      const key = option.domain_key || option.domain_label;
      const group = byKey.get(key) || { key, label: option.domain_label || option.domain_key, options: [] };
      if (!group.options.some((item) => normalized(item.label) === normalized(option.label))) group.options.push(option);
      byKey.set(key, group);
    }
    return [...byKey.values()].sort((a, b) => {
      const aPriority = matchesBranch(a, branch || '') ? 0 : 1;
      const bPriority = matchesBranch(b, branch || '') ? 0 : 1;
      return aPriority - bPriority || a.label.localeCompare(b.label);
    });
  }, [branch, kind, options, search]);

  const selected = useMemo(() => new Set(values.map(normalized)), [values]);
  const toggleValue = (value: string) => {
    const key = normalized(value);
    if (selected.has(key)) onChange(values.filter((item) => normalized(item) !== key));
    else onChange([...values, value]);
  };
  const addManual = () => {
    const value = manual.trim();
    if (!value || selected.has(normalized(value))) return;
    onChange([...values, value]); setManual('');
  };

  return <View style={styles.field}>
    <Text style={styles.label}>{label}</Text>
    <Pressable accessibilityRole="button" accessibilityLabel={`Edit ${label}`} onPress={() => { setSearch(''); setVisible(true); if (!options.length) void fetchOptions(); }} style={styles.openButton}>
      <View style={styles.openCopy}><Text style={styles.openTitle}>{values.length ? `${values.length} selected` : `Choose ${label.toLocaleLowerCase('en')}`}</Text><Text style={styles.openHint}>Search domains or add your own</Text></View>
      <Ionicons name="chevron-forward" size={18} color={Colors.textMuted}/>
    </Pressable>
    {values.length ? <View style={styles.chips}>{values.map((value) => <Pressable key={`${normalized(value)}:${value}`} accessibilityRole="button" accessibilityLabel={`Remove ${value}`} onPress={() => toggleValue(value)} style={styles.chip}><Text style={styles.chipText}>{value}</Text><Ionicons name="close" size={14} color={Colors.primary}/></Pressable>)}</View> : null}
    <Modal visible={visible} transparent animationType="slide" onRequestClose={() => setVisible(false)}>
      <View style={styles.scrim}><View style={styles.sheet}>
        <View style={styles.header}><View style={styles.headerCopy}><Text style={styles.title}>{label}</Text><Text style={styles.subtitle}>Choose across domains or add a custom entry.</Text></View><Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={() => setVisible(false)} style={styles.close}><Ionicons name="close" size={20} color={Colors.textSecondary}/></Pressable></View>
        <TextInput accessibilityLabel={`Search ${label}`} value={search} onChangeText={setSearch} placeholder={`Search ${label.toLocaleLowerCase('en')} and domains`} placeholderTextColor={Colors.textMuted} style={styles.search}/>
        <View style={styles.manualRow}><TextInput accessibilityLabel={`Custom ${label}`} value={manual} onChangeText={setManual} onSubmitEditing={addManual} returnKeyType="done" placeholder={`Add a custom ${label.toLocaleLowerCase('en').replace(/s$/, '')}`} placeholderTextColor={Colors.textMuted} style={styles.manualInput}/><Pressable accessibilityRole="button" disabled={!manual.trim()} onPress={addManual} style={[styles.addButton, !manual.trim() && styles.disabled]}><Text style={styles.addText}>Add</Text></Pressable></View>
        {loading ? <View style={styles.status}><ActivityIndicator color={Colors.primary}/><Text style={styles.statusText}>Loading domains…</Text></View> : loadError ? <View style={styles.status}><Text accessibilityRole="alert" style={styles.error}>{loadError}</Text><Pressable accessibilityRole="button" onPress={() => void fetchOptions()}><Text style={styles.retry}>Retry</Text></Pressable></View> : <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.groupList}>
          {groups.map((group) => {
            const isExpanded = expanded.includes(group.key);
            const count = group.options.filter((option) => selected.has(normalized(option.label))).length;
            const isBranchMatch = matchesBranch(group, branch || '');
            return <View key={group.key} style={[styles.group, isBranchMatch && styles.priorityGroup]}>
              <Pressable accessibilityRole="button" accessibilityState={{ expanded: isExpanded }} onPress={() => setExpanded((prior) => isExpanded ? prior.filter((key) => key !== group.key) : [...prior, group.key])} style={styles.groupHead}>
                <View style={styles.groupCopy}><Text style={styles.groupTitle}>{group.label}</Text><Text style={styles.groupMeta}>{group.options.length} options{count ? ` · ${count} selected` : ''}{isBranchMatch ? ' · your branch' : ''}</Text></View>
                <Ionicons name={isExpanded ? 'chevron-up' : 'chevron-down'} size={17} color={Colors.textMuted}/>
              </Pressable>
              {isExpanded ? <View style={styles.options}>{group.options.map((option) => {
                const checked = selected.has(normalized(option.label));
                return <Pressable key={`${group.key}:${option.label}`} accessibilityRole="checkbox" accessibilityState={{ checked }} onPress={() => toggleValue(option.label)} style={[styles.option, checked && styles.optionSelected]}><Ionicons name={checked ? 'checkbox' : 'square-outline'} size={19} color={checked ? Colors.primary : Colors.textMuted}/><Text style={[styles.optionText, checked && styles.optionTextSelected]}>{option.label}</Text></Pressable>;
              })}</View> : null}
            </View>;
          })}
          {!groups.length ? <Text style={styles.empty}>{search ? 'No matching options. Add a custom entry above.' : 'No taxonomy options are available yet. Add a custom entry above.'}</Text> : null}
        </ScrollView>}
        <Pressable accessibilityRole="button" onPress={() => setVisible(false)} style={styles.done}><Text style={styles.doneText}>Done · {values.length} selected</Text></Pressable>
      </View></View>
    </Modal>
  </View>;
}

const styles = StyleSheet.create({
  field: { gap: 7, marginTop: 14 }, label: { color: Colors.textMuted, fontSize: 11, fontWeight: Typography.semiBold, letterSpacing: .5 },
  openButton: { minHeight: 58, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1, borderColor: Colors.border, borderRadius: 11, backgroundColor: Colors.surface }, openCopy: { flex: 1, gap: 2 }, openTitle: { color: Colors.textPrimary, fontSize: 12, fontWeight: Typography.semiBold }, openHint: { color: Colors.textMuted, fontSize: 10 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 }, chip: { minHeight: 29, flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 9, borderRadius: 15, backgroundColor: Colors.primarySubtle }, chipText: { color: Colors.primary, fontSize: 10, fontWeight: Typography.medium },
  scrim: { flex: 1, justifyContent: 'flex-end', backgroundColor: Colors.overlay }, sheet: { width: '100%', maxWidth: 680, height: '88%', alignSelf: 'center', padding: 16, paddingBottom: 24, borderTopLeftRadius: 20, borderTopRightRadius: 20, backgroundColor: Colors.surfaceElevated }, header: { minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 12 }, headerCopy: { flex: 1, gap: 2 }, title: { color: Colors.textPrimary, fontSize: 17, fontWeight: Typography.bold }, subtitle: { color: Colors.textMuted, fontSize: 11 }, close: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center' },
  search: { minHeight: 44, marginTop: 10, paddingHorizontal: 12, color: Colors.textPrimary, borderWidth: 1, borderColor: Colors.border, borderRadius: 10, backgroundColor: Colors.surface }, manualRow: { flexDirection: 'row', gap: 8, marginTop: 8 }, manualInput: { minHeight: 42, flex: 1, paddingHorizontal: 11, color: Colors.textPrimary, borderWidth: 1, borderColor: Colors.border, borderRadius: 10, backgroundColor: Colors.surface }, addButton: { minWidth: 56, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12, borderRadius: 10, backgroundColor: Colors.primary }, addText: { color: Colors.textOnPrimary, fontSize: 11, fontWeight: Typography.semiBold }, disabled: { opacity: .45 },
  groupList: { gap: 8, paddingTop: 11, paddingBottom: 10 }, group: { overflow: 'hidden', borderWidth: 1, borderColor: Colors.border, borderRadius: 11, backgroundColor: Colors.surface }, priorityGroup: { borderColor: Colors.primary }, groupHead: { minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12 }, groupCopy: { flex: 1, gap: 2 }, groupTitle: { color: Colors.textPrimary, fontSize: 12, fontWeight: Typography.semiBold }, groupMeta: { color: Colors.textMuted, fontSize: 10 }, options: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, padding: 10, paddingTop: 0 }, option: { minHeight: 35, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 8, borderWidth: 1, borderColor: Colors.border, borderRadius: 9, backgroundColor: Colors.surfaceElevated }, optionSelected: { borderColor: Colors.primary, backgroundColor: Colors.primarySubtle }, optionText: { color: Colors.textSecondary, fontSize: 10 }, optionTextSelected: { color: Colors.primary, fontWeight: Typography.semiBold },
  status: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }, statusText: { color: Colors.textMuted, fontSize: 11 }, error: { color: Colors.error, fontSize: 11 }, retry: { color: Colors.primary, fontSize: 12, fontWeight: Typography.semiBold }, empty: { padding: 16, color: Colors.textMuted, textAlign: 'center', fontSize: 11, lineHeight: 17 }, done: { minHeight: 44, alignItems: 'center', justifyContent: 'center', marginTop: 5, borderRadius: 10, backgroundColor: Colors.primary }, doneText: { color: Colors.textOnPrimary, fontSize: 12, fontWeight: Typography.semiBold },
});
