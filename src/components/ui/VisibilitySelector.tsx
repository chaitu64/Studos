import React from 'react';
import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { BorderRadius, Colors, Spacing, Typography } from '../../constants/theme';

export type ContentVisibility = 'public' | 'private';

type Props = {
  value: ContentVisibility;
  onChange: (value: ContentVisibility) => void;
  style?: StyleProp<ViewStyle>;
};

export function VisibilitySelector({ value, onChange, style }: Props) {
  const isPublic = value === 'public';
  return (
    <View style={[styles.wrap, style]}>
      <View accessibilityRole="radiogroup" accessibilityLabel="Content visibility" style={styles.segment}>
        {(['public', 'private'] as const).map((option) => {
          const selected = value === option;
          return (
            <Pressable key={option} accessibilityRole="radio" accessibilityState={{ selected }} onPress={() => onChange(option)} style={[styles.option, selected && styles.selected]}>
              <Ionicons name={option === 'public' ? 'globe-outline' : 'lock-closed-outline'} size={15} color={selected ? Colors.primary : Colors.textMuted} />
              <Text style={[styles.optionText, selected && styles.selectedText]}>{option === 'public' ? 'Public' : 'Private'}</Text>
            </Pressable>
          );
        })}
      </View>
      <Text style={styles.helper}>{isPublic ? 'Visible to the STUDOS community.' : 'Only you can see this.'}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { marginTop: Spacing.md, marginBottom: Spacing.sm },
  segment: { minHeight: 42, flexDirection: 'row', padding: 3, borderRadius: BorderRadius.md, borderWidth: 1, borderColor: Colors.border, backgroundColor: Colors.background },
  option: { flex: 1, minHeight: 36, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, borderRadius: BorderRadius.sm },
  selected: { backgroundColor: `${Colors.primary}20` },
  optionText: { color: Colors.textMuted, fontSize: Typography.caption, fontWeight: Typography.semiBold },
  selectedText: { color: Colors.primary },
  helper: { marginTop: 6, color: Colors.textMuted, fontSize: Typography.caption, lineHeight: 16 },
});
