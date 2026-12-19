import React from 'react';
import { StyleSheet, Text } from 'react-native';
import { Colors, Typography } from '@/constants/theme';

const SIZES = { sm: 13, md: 17, lg: 22 } as const;

/** The one STUDOS wordmark: heavy, wide-tracked, "DOS" in the brand red. */
export function BrandWordmark({ size = 'sm' }: { size?: keyof typeof SIZES }) {
  const fontSize = SIZES[size];
  return (
    <Text accessibilityRole="header" accessibilityLabel="StuDos" style={[styles.mark, { fontSize, letterSpacing: fontSize * 0.16 }]}>
      STU<Text style={styles.highlight}>DOS</Text>
    </Text>
  );
}

const styles = StyleSheet.create({
  mark: { color: Colors.textPrimary, fontWeight: Typography.heavy },
  highlight: { color: Colors.primary },
});
