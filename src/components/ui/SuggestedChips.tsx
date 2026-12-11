import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { BorderRadius, Colors, Spacing, Typography } from '../../constants/theme';
import { skillSuggestions } from '../../data/profileOptions';

const FEATURED_SKILL_NAMES = new Set([
  'Python',
  'React Native',
  'TypeScript',
  'Machine Learning',
  'UI/UX Design',
  'Figma',
  'Arduino',
  'Data Analysis',
]);

export const SUGGESTED_SKILLS = skillSuggestions.filter((skill) => FEATURED_SKILL_NAMES.has(skill));
export const SUGGESTED_POLL_TAGS = ['AI', 'Campus', 'Technology', 'Learning', 'Research', 'Sustainability', 'Community'];

type SuggestedChipsProps = {
  label: string;
  itemType: 'skill' | 'tag';
  options: string[];
  selected: string[];
  onSelect: (value: string) => void;
};

export function SuggestedChips({ label, itemType, options, selected, onSelect }: SuggestedChipsProps) {
  const selectedKeys = new Set(selected.map((value) => value.trim().toLocaleLowerCase()));
  const available = options.filter((value) => !selectedKeys.has(value.toLocaleLowerCase()));
  if (!available.length) return null;

  return (
    <View style={styles.container}>
      <Text style={styles.label}>{label}</Text>
      <View style={styles.options}>
        {available.map((value) => (
          <Pressable
            key={value}
            accessibilityRole="button"
            accessibilityLabel={`Add suggested ${itemType} ${value}`}
            onPress={() => onSelect(value)}
            style={({ pressed }) => [styles.option, pressed && styles.optionPressed]}
          >
            <Ionicons name="add" size={14} color={Colors.accentCyan} />
            <Text style={styles.optionText}>{value}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { marginTop: Spacing.sm },
  label: { color: Colors.textSecondary, fontSize: Typography.caption, fontWeight: Typography.medium, marginBottom: Spacing.xs },
  options: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm },
  option: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 3, paddingHorizontal: Spacing.md, borderWidth: 1, borderColor: Colors.border, borderRadius: BorderRadius.full, backgroundColor: Colors.surfaceElevated },
  optionPressed: { borderColor: Colors.primaryBorder, backgroundColor: Colors.primarySubtle, opacity: 0.9 },
  optionText: { color: Colors.textSecondary, fontSize: Typography.caption },
});
