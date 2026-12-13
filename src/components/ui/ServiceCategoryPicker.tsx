import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Colors, Typography } from '../../constants/theme';
import { v2StudentServicesRepository, type V2ServiceCategory } from '../../services/v2/services/v2StudentServicesRepository';

export function ServiceCategoryPicker({ value, onChange, preserveExistingId }: {
  value: string | undefined;
  onChange: (categoryId: string) => void;
  preserveExistingId?: string;
}) {
  const [categories, setCategories] = useState<V2ServiceCategory[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [open, setOpen] = useState(false);
  const requestId = useRef(0);

  const loadCategories = useCallback(async () => {
    const currentRequest = ++requestId.current;
    setLoading(true);
    setError('');
    try {
      const rows = await v2StudentServicesRepository.listServiceCategories(preserveExistingId);
      if (currentRequest !== requestId.current) return;
      setCategories(rows);
      setError(rows.length ? '' : 'No V2 service categories are configured yet.');
    } catch (cause) {
      if (currentRequest !== requestId.current) return;
      setError(cause instanceof Error ? cause.message : 'Could not load V2 service categories.');
    } finally {
      if (currentRequest === requestId.current) setLoading(false);
    }
  }, [preserveExistingId]);

  useEffect(() => {
    const timer = setTimeout(() => { void loadCategories(); }, 0);
    return () => { clearTimeout(timer); requestId.current += 1; };
  }, [loadCategories]);

  if (loading) return <View style={styles.status}><ActivityIndicator color={Colors.accentCyan}/><Text style={styles.statusText}>Loading service categories…</Text></View>;
  const selected = categories.find((category) => category.id === value);
  return <View>
    {categories.length ? <Pressable
      accessibilityRole="button"
      accessibilityLabel={selected ? `Service category: ${selected.name}` : 'Choose a service category'}
      accessibilityState={{ expanded: open }}
      onPress={() => setOpen(true)}
      style={styles.dropdown}
    >
      <Text style={[styles.dropdownText, !selected && styles.placeholder]}>{selected?.name || 'Choose a category'}</Text>
      <Text style={styles.chevron}>⌄</Text>
    </Pressable> : null}
    {error ? <View style={styles.errorRow}>
      <Text accessibilityRole="alert" style={styles.error}>{error}</Text>
      <Pressable accessibilityRole="button" onPress={() => void loadCategories()} style={styles.retry}>
        <Text style={styles.retryText}>Retry</Text>
      </Pressable>
    </View> : null}
    <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
      <View style={styles.scrim}>
        <View style={styles.menu}>
          <Text style={styles.menuTitle}>Select service category</Text>
          <ScrollView keyboardShouldPersistTaps="handled">
            {categories.map((category) => <Pressable
              key={category.id}
              accessibilityRole="button"
              accessibilityState={{ selected: value === category.id }}
              onPress={() => { onChange(category.id); setOpen(false); }}
              style={[styles.option, value === category.id && styles.optionSelected]}
            >
              <Text style={[styles.optionText, value === category.id && styles.optionTextSelected]}>{category.name}</Text>
            </Pressable>)}
          </ScrollView>
          <Pressable accessibilityRole="button" onPress={() => setOpen(false)} style={styles.close}>
            <Text style={styles.retryText}>Close</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  </View>;
}

const styles = StyleSheet.create({
  status: { minHeight: 40, flexDirection: 'row', alignItems: 'center', gap: 8 },
  statusText: { color: Colors.textMuted, fontSize: Typography.caption },
  error: { color: Colors.error, fontSize: Typography.caption, paddingVertical: 8 },
  errorRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  dropdown: { minHeight: 48, paddingHorizontal: 14, borderRadius: 12, borderWidth: 1, borderColor: Colors.border, backgroundColor: Colors.surfaceElevated, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  dropdownText: { color: Colors.textPrimary, fontSize: Typography.body },
  placeholder: { color: Colors.textMuted },
  chevron: { color: Colors.textMuted, fontSize: 22 },
  retry: { minHeight: 40, minWidth: 56, alignItems: 'center', justifyContent: 'center' },
  retryText: { color: Colors.accentCyan, fontSize: Typography.subhead, fontWeight: '600' },
  scrim: { flex: 1, backgroundColor: Colors.overlay, justifyContent: 'center', padding: 24 },
  menu: { maxHeight: '75%', backgroundColor: Colors.surface, borderRadius: 18, borderWidth: 1, borderColor: Colors.border, padding: 16 },
  menuTitle: { color: Colors.textPrimary, fontSize: Typography.title3, fontWeight: '700', paddingBottom: 12 },
  option: { minHeight: 48, paddingHorizontal: 12, justifyContent: 'center', borderRadius: 10 },
  optionSelected: { backgroundColor: Colors.primarySubtle },
  optionText: { color: Colors.textSecondary, fontSize: Typography.body },
  optionTextSelected: { color: Colors.textPrimary },
  close: { minHeight: 44, alignItems: 'center', justifyContent: 'center', borderTopWidth: 1, borderTopColor: Colors.divider, marginTop: 8 },
});
