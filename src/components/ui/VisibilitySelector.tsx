import React from 'react';
import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { BorderRadius, Colors, Spacing, Typography } from '../../constants/theme';

export type ContentVisibility = 'public' | 'private';

type Props = {
  value: ContentVisibility;
  onChange: (value: ContentVisibility) => void;
  style?: StyleProp<ViewStyle>;
  compact?: boolean;
  compactSegmented?: boolean;
  minimal?: boolean;
};

export function VisibilitySelector({ value, onChange, style, compact = false, compactSegmented = false, minimal = false }: Props) {
  const isPublic = value === 'public';
  const minimalSegmented = compactSegmented && minimal;
  if (compact) {
    return (
      <Pressable
        accessibilityRole="switch"
        accessibilityLabel={`Visibility: ${isPublic ? 'Public' : 'Private'}`}
        accessibilityState={{ checked: isPublic }}
        onPress={() => onChange(isPublic ? 'private' : 'public')}
        style={[styles.compactRow, style]}
      >
        <View style={styles.compactLabel}>
          <Ionicons name={isPublic ? 'globe-outline' : 'lock-closed-outline'} size={17} color={Colors.textSecondary} />
          <Text style={styles.compactText}>{isPublic ? 'Public' : 'Private'}</Text>
        </View>
        <View style={[styles.switchTrack, isPublic && styles.switchTrackOn]}>
          <View style={[styles.switchThumb, isPublic && styles.switchThumbOn]} />
        </View>
      </Pressable>
    );
  }

  return (
    <View style={[compactSegmented ? styles.compactSegmentedWrap : styles.wrap, style]}>
      <View accessibilityRole="radiogroup" accessibilityLabel="Content visibility" style={[styles.segment, compactSegmented && styles.compactSegment, minimalSegmented && styles.minimalSegment]}>
        {(['public', 'private'] as const).map((option) => {
          const selected = value === option;
          return (
            <Pressable key={option} accessibilityRole="radio" accessibilityState={{ selected }} onPress={() => onChange(option)} style={[styles.option, compactSegmented && styles.compactOption, minimalSegmented && styles.minimalOption, selected && styles.selected, selected && minimalSegmented && styles.minimalSelected]}>
              <Ionicons name={option === 'public' ? 'globe-outline' : 'lock-closed-outline'} size={15} color={selected ? Colors.primary : Colors.textMuted} />
              <Text style={[styles.optionText, compactSegmented && styles.compactOptionText, selected && styles.selectedText]}>{option === 'public' ? 'Public' : 'Private'}</Text>
            </Pressable>
          );
        })}
      </View>
      {compactSegmented ? null : <Text style={styles.helper}>{isPublic ? 'Visible to the STUDOS community.' : 'Only you can see this.'}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { marginTop: Spacing.md, marginBottom: Spacing.sm },
  compactSegmentedWrap: { marginTop: Spacing.sm, marginBottom: Spacing.sm },
  compactSegment: { width: 220, maxWidth: '100%', minHeight: 40, backgroundColor: Colors.surfaceElevated },
  minimalSegment: { backgroundColor: 'transparent', borderWidth: 0, borderRadius: 0, padding: 0 },
  compactOption: { minHeight: 34 },
  minimalOption: { minHeight: 40, borderRadius: 0, borderBottomWidth: 2, borderBottomColor: 'transparent' },
  minimalSelected: { backgroundColor: 'transparent', borderBottomColor: Colors.primary },
  compactOptionText: { fontSize: Typography.footnote },
  compactRow: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 2 },
  compactLabel: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  compactText: { color: Colors.textSecondary, fontSize: Typography.subhead, fontWeight: Typography.medium },
  switchTrack: { width: 42, height: 24, borderRadius: BorderRadius.full, borderWidth: 1, borderColor: Colors.borderLight, backgroundColor: Colors.surfaceHighlight, justifyContent: 'center', paddingHorizontal: 3 },
  switchTrackOn: { backgroundColor: Colors.primary, borderColor: Colors.primary },
  switchThumb: { width: 16, height: 16, borderRadius: BorderRadius.full, backgroundColor: Colors.textSecondary },
  switchThumbOn: { alignSelf: 'flex-end', backgroundColor: Colors.textOnPrimary },
  segment: { minHeight: 42, flexDirection: 'row', padding: 3, borderRadius: BorderRadius.md, borderWidth: 1, borderColor: Colors.border, backgroundColor: Colors.background },
  option: { flex: 1, minHeight: 36, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, borderRadius: BorderRadius.sm },
  selected: { backgroundColor: `${Colors.primary}20` },
  optionText: { color: Colors.textMuted, fontSize: Typography.caption, fontWeight: Typography.semiBold },
  selectedText: { color: Colors.primary },
  helper: { marginTop: 6, color: Colors.textMuted, fontSize: Typography.caption, lineHeight: 16 },
});
