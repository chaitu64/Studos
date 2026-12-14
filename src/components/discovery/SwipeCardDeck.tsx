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
        <Pressable accessibilityRole="button" accessibilityLabel={`${passLabel} current card`} disabled={disabled} onPress={() => frame.current?.swipeLeft()} hitSlop={{ top: 2, bottom: 2 }} style={[styles.equalButton, styles.equalPass]}><Ionicons name="close" size={17} color={Colors.textSecondary}/><Text numberOfLines={1} style={styles.equalText}>{passLabel}</Text></Pressable>
        {onView ? <Pressable accessibilityRole="button" accessibilityLabel={viewLabel} onPress={onView} hitSlop={{ top: 2, bottom: 2 }} style={[styles.equalButton, styles.equalView]}><Ionicons name="chatbubble-outline" size={15} color={Colors.textPrimary}/><Text numberOfLines={1} style={styles.equalText}>{viewLabel}</Text></Pressable> : null}
        {(canSwipeRight || showDisabledRightAction) ? <Pressable accessibilityRole="button" accessibilityLabel={rightAction} accessibilityHint={!canSwipeRight ? rightDisabledReason : undefined} accessibilityState={{ disabled: disabled || !canSwipeRight }} disabled={disabled || !canSwipeRight} onPress={() => frame.current?.swipeRight()} hitSlop={{ top: 2, bottom: 2 }} style={[styles.equalButton, styles.equalRight, !canSwipeRight && styles.rightDisabled]}><Ionicons name="hand-left-outline" size={16} color="#FFFFFF"/><Text numberOfLines={1} style={styles.equalText}>{interestedLabel}</Text></Pressable> : null}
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
  equalActions: { justifyContent: 'center', gap: 8 },
  equalButton: { flexGrow: 0, flexShrink: 0, minHeight: 40, height: 40, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 5, paddingHorizontal: 8, borderRadius: 6 },
  equalPass: { backgroundColor: Colors.primary },
  equalView: { backgroundColor: Colors.primary },
  equalRight: { backgroundColor: Colors.primary },
  equalText: { color: '#FFFFFF', fontSize: 12, lineHeight: 15, fontWeight: Typography.semiBold },
  rightDisabled: { opacity: 0.72 },
  pass: { minWidth: 64, minHeight: 46, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12, borderRadius: 12, backgroundColor: '#292C38' },
  view: { flex: 1, minWidth: 75, minHeight: 46, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12, borderRadius: 12, backgroundColor: '#292C38' },
  right: { flex: 1, minWidth: 90, minHeight: 46, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12, borderRadius: 12, backgroundColor: '#E65B61' },
  passText: { color: Colors.textSecondary, fontSize: 13, fontWeight: Typography.semiBold },
  viewText: { color: Colors.textPrimary, fontSize: 13, fontWeight: Typography.semiBold },
  rightText: { color: '#FFFFFF', fontSize: 13, fontWeight: Typography.semiBold },
});
