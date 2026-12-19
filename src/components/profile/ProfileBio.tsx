import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View, type StyleProp, type TextStyle } from 'react-native';
import { Colors, Typography } from '@/constants/theme';

/** Compact, expandable presentation that leaves the stored bio untouched. */
export function ProfileBio({ text, style }: { text: string; style?: StyleProp<TextStyle> }) {
  const [expanded, setExpanded] = useState(false);
  const [lineCount, setLineCount] = useState(0);
  if (!text.trim()) return null;
  const truncated = lineCount > 3;
  return <View style={styles.wrap}>
    <Text accessible={false} accessibilityElementsHidden importantForAccessibility="no" onTextLayout={(event) => setLineCount((current) => current === event.nativeEvent.lines.length ? current : event.nativeEvent.lines.length)} style={[style, styles.measure]}>{text}</Text>
    <Text numberOfLines={expanded ? undefined : 3} style={style}>{text}</Text>
    {truncated ? <Pressable accessibilityRole="button" accessibilityState={{ expanded }} onPress={() => setExpanded((value) => !value)} hitSlop={6}><Text style={styles.action}>{expanded ? 'Less' : 'More'}</Text></Pressable> : null}
  </View>;
}

const styles = StyleSheet.create({
  wrap: { position: 'relative' },
  measure: { position: 'absolute', left: 0, right: 0, opacity: 0, zIndex: -1 },
  action: { color: Colors.primary, fontSize: 12, fontWeight: Typography.semiBold, paddingTop: 3 },
});
