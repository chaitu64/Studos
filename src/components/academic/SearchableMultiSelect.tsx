import React, { useMemo, useState } from 'react';
import { FlatList, Keyboard, KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Spacing, Typography, BorderRadius } from '../../constants/theme';
import { normalizeSelections, toggleSelection } from '../../data/profileOptions';

type Props = {
  label: string;
  values: string[];
  suggestions: string[];
  onChange: (values: string[]) => void;
  compactInline?: boolean;
  suggestedValues?: string[];
};

export default function SearchableMultiSelect({ label, values, suggestions, onChange, compactInline = false, suggestedValues = [] }: Props) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [draft, setDraft] = useState<string[]>([]);
  const selected = useMemo(() => normalizeSelections(values), [values]);
  const inlineSuggestions = useMemo(() => normalizeSelections(suggestedValues).filter((item) => suggestions.some((option) => option.toLocaleLowerCase('en') === item.toLocaleLowerCase('en'))).slice(0, 8), [suggestions, suggestedValues]);
  const inlineItems = useMemo(() => normalizeSelections([...selected, ...inlineSuggestions]), [inlineSuggestions, selected]);
  const filtered = useMemo(() => {
    const search = query.trim().toLocaleLowerCase('en');
    return suggestions.filter((item) => !search || item.toLocaleLowerCase('en').includes(search)).slice(0, 50);
  }, [query, suggestions]);
  const customValue = query.trim().replace(/\s+/g, ' ');
  const hasMatch = suggestions.some((item) => item.toLocaleLowerCase('en') === customValue.toLocaleLowerCase('en'))
    || selected.some((item) => item.toLocaleLowerCase('en') === customValue.toLocaleLowerCase('en'));
  const noun = label.toLocaleLowerCase('en').replace(/s$/, '');
  const close = () => { Keyboard.dismiss(); setOpen(false); setQuery(''); };
  const openPicker = () => { if (compactInline) setDraft(selected); setOpen(true); };
  const cancel = () => { close(); setDraft(selected); };
  const toggle = (item: string) => onChange(toggleSelection(selected, item));
  const toggleDraft = (item: string) => setDraft((current) => toggleSelection(current, item));
  const commit = () => {
    const normalizedDraft = normalizeSelections(draft);
    const alreadySelected = customValue && normalizedDraft.some((item) => item.toLocaleLowerCase('en') === customValue.toLocaleLowerCase('en'));
    onChange(customValue && !alreadySelected ? normalizeSelections([...normalizedDraft, customValue]) : normalizedDraft);
    close();
  };

  return <View style={styles.field}>
    <Text style={styles.label}>{label}</Text>
    {compactInline ? <View style={[styles.selectedValues, styles.inlineValues]}>
      {inlineItems.map((item) => {
        const isSelected = selected.some((value) => value.toLocaleLowerCase('en') === item.toLocaleLowerCase('en'));
        return <Pressable key={item.toLocaleLowerCase('en')} accessibilityRole="checkbox" accessibilityState={{ checked: isSelected }} accessibilityLabel={`${item}${isSelected ? ', selected' : ', suggested'}`} onPress={() => toggle(item)} style={[styles.chip, styles.suggestionChip, isSelected && styles.suggestionChipSelected]}>
          {isSelected ? <Ionicons name="checkmark" size={13} color={Colors.textOnPrimary}/> : null}
          <Text numberOfLines={1} style={[styles.chipText, styles.suggestionText, isSelected && styles.suggestionTextSelected]}>{item}</Text>
        </Pressable>;
      })}
      <Pressable accessibilityRole="button" accessibilityLabel={`Add a custom ${noun}`} onPress={openPicker} style={styles.addIcon} hitSlop={6}>
        <Ionicons name="add" size={20} color={Colors.primary}/>
      </Pressable>
    </View> : <View style={styles.selectedValues}>
      {selected.map((item) => <View key={item.toLocaleLowerCase('en')} style={styles.chip}>
        <Text numberOfLines={1} style={styles.chipText}>{item}</Text>
        <Pressable accessibilityRole="button" accessibilityLabel={`Remove ${item}`} onPress={() => toggle(item)} hitSlop={7} style={styles.remove}>
          <Ionicons name="close" size={14} color={Colors.textMuted}/>
        </Pressable>
      </View>)}
    </View>}
    {!compactInline ? <TouchableOpacity accessibilityRole="button" accessibilityLabel={`Add ${label.toLowerCase()}`} onPress={openPicker} style={styles.trigger}>
      <Text style={styles.triggerText}>{selected.length ? `Add ${label.toLowerCase()}` : `Search or add ${label.toLowerCase()}`}</Text>
      <Ionicons name="chevron-down" size={18} color={Colors.textMuted}/>
    </TouchableOpacity> : null}
    <Modal transparent visible={open} animationType="slide" onRequestClose={compactInline ? cancel : close} presentationStyle="overFullScreen">
      <View style={styles.modalRoot}>
        <Pressable accessibilityRole="button" accessibilityLabel={`Close ${label} selector`} onPress={compactInline ? cancel : close} style={styles.scrim}/>
        <KeyboardAvoidingView style={styles.keyboardWrap} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <View style={[styles.sheet, compactInline && styles.compactSheet]}>
          <View style={styles.sheetHeader}><Text style={styles.sheetTitle}>{label}</Text>{!compactInline ? <TouchableOpacity accessibilityRole="button" onPress={close} style={styles.done}><Text style={styles.doneText}>Done</Text></TouchableOpacity> : null}</View>
          <TextInput accessibilityLabel={`Search ${label.toLowerCase()}`} autoFocus value={query} onChangeText={setQuery} placeholder={compactInline ? `Search or add a custom ${noun}` : `Search ${label.toLowerCase()}`} placeholderTextColor={Colors.textSubtle} style={styles.search}/>
          <FlatList
            data={filtered}
            keyExtractor={(item) => item}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
            initialNumToRender={12}
            maxToRenderPerBatch={20}
            windowSize={7}
            style={styles.results}
            ListEmptyComponent={<Text style={styles.empty}>No matching suggestions</Text>}
            renderItem={({ item }) => {
              const choiceList = compactInline ? draft : selected;
              const isSelected = choiceList.some((value) => value.toLocaleLowerCase('en') === item.toLocaleLowerCase('en'));
              return <TouchableOpacity accessibilityRole="checkbox" accessibilityState={{ checked: isSelected }} onPress={() => compactInline ? toggleDraft(item) : toggle(item)} style={styles.option}>
                <Text style={styles.optionText}>{item}</Text><Ionicons name={isSelected ? 'checkbox' : 'square-outline'} size={20} color={isSelected ? Colors.primary : Colors.textMuted}/>
              </TouchableOpacity>;
            }}
          />
          {!compactInline && customValue && !hasMatch ? <TouchableOpacity accessibilityRole="button" onPress={() => { toggle(customValue); setQuery(''); }} style={styles.custom}>
            <Ionicons name="add-circle-outline" size={18} color={Colors.primary}/><Text numberOfLines={1} style={styles.customText}>Add “{customValue}”</Text>
          </TouchableOpacity> : null}
          {compactInline ? <View style={styles.popupActions}>
            <TouchableOpacity accessibilityRole="button" onPress={cancel} style={styles.cancelButton}><Text style={styles.cancelText}>Cancel</Text></TouchableOpacity>
            <TouchableOpacity accessibilityRole="button" onPress={commit} style={styles.addButton}><Text style={styles.addText}>Add</Text></TouchableOpacity>
          </View> : null}
        </View>
        </KeyboardAvoidingView>
      </View>
    </Modal>
  </View>;
}

const styles = StyleSheet.create({
  field: { gap: 6 }, label: { color: Colors.textSecondary, fontSize: 12, fontWeight: Typography.semiBold },
  selectedValues: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 }, inlineValues: { alignItems: 'center' },
  chip: { maxWidth: '100%', minHeight: 30, paddingLeft: 9, paddingRight: 5, borderRadius: 9, borderWidth: 1, borderColor: Colors.border, backgroundColor: Colors.surface, flexDirection: 'row', alignItems: 'center', gap: 4 }, suggestionChip: { minHeight: 32, paddingHorizontal: 9, borderColor: Colors.border, backgroundColor: Colors.surface }, suggestionChipSelected: { borderColor: Colors.primary, backgroundColor: Colors.primary }, suggestionText: { color: Colors.textSecondary }, suggestionTextSelected: { color: Colors.textOnPrimary },
  chipText: { maxWidth: 220, color: Colors.textSecondary, fontSize: 11 }, remove: { width: 22, height: 24, alignItems: 'center', justifyContent: 'center' },
  addIcon: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: Colors.border, backgroundColor: Colors.surface },
  trigger: { height: 48, paddingHorizontal: 13, borderRadius: BorderRadius.md, borderWidth: 1, borderColor: Colors.border, backgroundColor: Colors.surface, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  triggerText: { color: Colors.textMuted, fontSize: 13 }, modalRoot: { flex: 1, justifyContent: 'flex-end' }, scrim: { ...StyleSheet.absoluteFill, backgroundColor: Colors.overlay },
  keyboardWrap: { flex: 1, justifyContent: 'flex-end' }, sheet: { width: '100%', maxWidth: 560, maxHeight: '82%', minHeight: 260, alignSelf: 'center', paddingHorizontal: Spacing.lg, paddingTop: 12, paddingBottom: 18, borderTopLeftRadius: 18, borderTopRightRadius: 18, borderWidth: 1, borderColor: Colors.border, backgroundColor: Colors.surfaceElevated }, compactSheet: { maxHeight: '72%', minHeight: 220 },
  sheetHeader: { minHeight: 40, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 9 }, sheetTitle: { color: Colors.textPrimary, fontSize: 16, fontWeight: Typography.bold },
  done: { minWidth: 48, minHeight: 42, alignItems: 'flex-end', justifyContent: 'center' }, doneText: { color: Colors.textSecondary, fontSize: 13, fontWeight: Typography.semiBold },
  search: { minHeight: 48, paddingHorizontal: 13, borderWidth: 1, borderColor: Colors.borderLight, borderRadius: 11, backgroundColor: Colors.background, color: Colors.textPrimary, fontSize: 14 },
  results: { flexGrow: 0, flexShrink: 1, maxHeight: 350, marginTop: 7 }, option: { minHeight: 46, paddingHorizontal: 6, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: Colors.border, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  optionText: { flex: 1, color: Colors.textPrimary, fontSize: 13 }, empty: { color: Colors.textMuted, fontSize: 12, paddingVertical: 16 }, custom: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 8, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: Colors.border }, customText: { flex: 1, color: Colors.primary, fontSize: 13 },
  popupActions: { flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center', gap: 10, paddingTop: 12 }, cancelButton: { minHeight: 44, minWidth: 72, justifyContent: 'center', alignItems: 'center' }, cancelText: { color: Colors.textSecondary, fontSize: 13, fontWeight: Typography.semiBold }, addButton: { minHeight: 44, minWidth: 78, borderRadius: BorderRadius.md, backgroundColor: Colors.primary, justifyContent: 'center', alignItems: 'center' }, addText: { color: Colors.textOnPrimary, fontSize: 13, fontWeight: Typography.bold },
});
