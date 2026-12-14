import React, { useRef } from 'react';
import { Pressable, StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Typography } from '@/constants/theme';
import { SwipeableCardFrame, SwipeableCardFrameHandle } from '@/components/discovery/DiscoverySwipeCard';

type Props = {
  itemKey: string;
  children: React.ReactNode;
  onPass: () => void;
  onInterested: () => void;
  passLabel?: string;
  interestedLabel?: string;
  disabled?: boolean;
  canSwipeRight?: boolean;
  style?: StyleProp<ViewStyle>;
  onView?: () => void;
  viewLabel?: string;
  equalActions?: boolean;
  showDisabledRightAction?: boolean;
  rightDisabledReason?: string;
};

/** Shared, single-card gesture surface for all discovery categories. */
export function SwipeCardDeck({ itemKey, children, onPass, onInterested, passLabel = 'Pass', interestedLabel = 'Interested', disabled, canSwipeRight = true, style, onView, viewLabel = 'View', equalActions = false, showDisabledRightAction = false, rightDisabledReason }: Props) {
  const frame = useRef<SwipeableCardFrameHandle>(null);
  const rightAction = interestedLabel;
  return <View style={styles.root}>
    <SwipeableCardFrame ref={frame} key={itemKey} onSkip={onPass} onInterest={onInterested} leftLabel={passLabel.toUpperCase()} rightLabel={interestedLabel.toUpperCase()} disabled={disabled} canSwipeRight={canSwipeRight} style={style}>{children}</SwipeableCardFrame>
    <View style={[styles.actions, equalActions && styles.equalActions]}>
      {equalActions ? <>
        <Pressable accessibilityRole="button" accessibilityLabel={`${passLabel} current card`} disabled={disabled} onPress={() => frame.current?.swipeLeft()} style={[styles.equalButton, styles.equalPass]}><Ionicons name="close" size={17} color={Colors.textSecondary}/><Text numberOfLines={1} style={styles.equalText}>{passLabel}</Text></Pressable>
        {onView ? <Pressable accessibilityRole="button" accessibilityLabel={viewLabel} onPress={onView} style={[styles.equalButton, styles.equalView]}><Ionicons name="chatbubble-outline" size={15} color={Colors.textPrimary}/><Text numberOfLines={1} style={styles.equalText}>{viewLabel}</Text></Pressable> : null}
        {(canSwipeRight || showDisabledRightAction) ? <Pressable accessibilityRole="button" accessibilityLabel={rightAction} accessibilityHint={!canSwipeRight ? rightDisabledReason : undefined} accessibilityState={{ disabled: disabled || !canSwipeRight }} disabled={disabled || !canSwipeRight} onPress={() => frame.current?.swipeRight()} style={[styles.equalButton, styles.equalRight, !canSwipeRight && styles.rightDisabled]}><Ionicons name="hand-left-outline" size={16} color={canSwipeRight ? '#FFFFFF' : Colors.textMuted}/><Text numberOfLines={1} style={[styles.equalText, !canSwipeRight && styles.equalTextDisabled]}>{interestedLabel}</Text>{!canSwipeRight && rightDisabledReason ? <Text numberOfLines={1} style={styles.disabledHint}>{rightDisabledReason}</Text> : null}</Pressable> : null}
      </> : <>
      <Pressable accessibilityRole="button" accessibilityLabel={`${passLabel} current card`} disabled={disabled} onPress={() => frame.current?.swipeLeft()} style={styles.pass}><Text style={styles.passText}>{passLabel}</Text></Pressable>
      {onView ? <Pressable accessibilityRole="button" accessibilityLabel={viewLabel} onPress={onView} style={styles.view}><Text style={styles.viewText}>{viewLabel}</Text></Pressable> : null}
      {canSwipeRight ? <Pressable accessibilityRole="button" accessibilityLabel={rightAction} disabled={disabled} onPress={() => frame.current?.swipeRight()} style={styles.right}><Text style={styles.rightText}>{interestedLabel}</Text></Pressable> : null}
      </>}
    </View>
  </View>;
}

const styles = StyleSheet.create({
  root: { flex: 1, minHeight: 0, gap: 8 },
  actions: { flexDirection: 'row', flexShrink: 0, gap: 8 },
  equalActions: { gap: 8 },
  equalButton: { flex: 1, minWidth: 0, height: 56, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 5, paddingHorizontal: 4, borderRadius: 13 },
  equalPass: { backgroundColor: '#292C38' },
  equalView: { backgroundColor: '#292C38' },
  equalRight: { backgroundColor: '#E65B61' },
  equalText: { color: '#FFFFFF', fontSize: 12, lineHeight: 15, fontWeight: Typography.semiBold },
  equalTextDisabled: { color: Colors.textMuted },
  disabledHint: { position: 'absolute', bottom: 2, left: 2, right: 2, color: Colors.textMuted, fontSize: 8, textAlign: 'center' },
  rightDisabled: { backgroundColor: '#292C38', opacity: 0.82 },
  pass: { minWidth: 64, minHeight: 46, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12, borderRadius: 12, backgroundColor: '#292C38' },
  view: { flex: 1, minWidth: 75, minHeight: 46, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12, borderRadius: 12, backgroundColor: '#292C38' },
  right: { flex: 1, minWidth: 90, minHeight: 46, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12, borderRadius: 12, backgroundColor: '#E65B61' },
  passText: { color: Colors.textSecondary, fontSize: 13, fontWeight: Typography.semiBold },
  viewText: { color: Colors.textPrimary, fontSize: 13, fontWeight: Typography.semiBold },
  rightText: { color: '#FFFFFF', fontSize: 13, fontWeight: Typography.semiBold },
});
