import React, { useRef } from 'react';
import { StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Typography } from '@/constants/theme';
import { SwipeableCardFrame, SwipeableCardFrameHandle } from '@/components/discovery/DiscoverySwipeCard';
import { ScalePressable } from '@/components/motion/MotionPrimitives';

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
  viewIcon?: keyof typeof Ionicons.glyphMap;
  rightIcon?: keyof typeof Ionicons.glyphMap;
  equalActions?: boolean;
  showDisabledRightAction?: boolean;
  rightDisabledReason?: string;
  ownerActions?: { label: string; onPress: () => void; primary?: boolean }[];
};

/** Shared top progress bar & counter geometry used across Connect swipe decks. */
export function DeckProgressBar({
  completed,
  total,
  text,
  rightAccessory,
}: {
  completed: number;
  total: number | null;
  text: string;
  rightAccessory?: React.ReactNode;
}) {
  const ratio = total != null && total > 0 ? Math.min(100, Math.max(0, (completed / total) * 100)) : null;
  return (
    <View style={connectDeckStyles.progressRow}>
      <View style={connectDeckStyles.progressTrack}>
        <View
          style={[
            connectDeckStyles.progressFill,
            ratio != null ? { width: `${ratio}%` } : connectDeckStyles.progressIndeterminate,
          ]}
        />
      </View>
      <Text style={connectDeckStyles.progressText}>{text}</Text>
      {rightAccessory}
    </View>
  );
}

/** Shared, single-card gesture surface for all discovery categories. */
export function SwipeCardDeck({ itemKey, children, onPass, onInterested, passLabel = 'Pass', interestedLabel = 'Interested', disabled, canSwipeRight = true, style, onView, viewLabel = 'View', viewIcon = 'chatbubble-outline', rightIcon = 'hand-left-outline', equalActions = false, showDisabledRightAction = false, rightDisabledReason, ownerActions }: Props) {
  const frame = useRef<SwipeableCardFrameHandle>(null);
  const rightAction = interestedLabel;
  return <View style={styles.root}>
    <SwipeableCardFrame ref={frame} key={itemKey} onSkip={onPass} onInterest={onInterested} leftLabel={passLabel.toUpperCase()} rightLabel={interestedLabel.toUpperCase()} disabled={disabled} canSwipeRight={canSwipeRight} style={style}>{children}</SwipeableCardFrame>
    <View style={[styles.actions, (equalActions || ownerActions) && styles.equalActions]}>
      {ownerActions ? ownerActions.map((action) => <ScalePressable key={action.label} accessibilityRole="button" disabled={disabled} onPress={action.onPress} hitSlop={{ top: 2, bottom: 2 }} style={[styles.equalButton, action.primary ? styles.equalRight : styles.equalView, disabled && styles.rightDisabled]}><Text numberOfLines={1} style={action.primary ? styles.equalText : styles.equalTextSecondary}>{action.label}</Text></ScalePressable>) : null}
      {!ownerActions ? (equalActions ? <>
        <ScalePressable accessibilityRole="button" accessibilityLabel={`${passLabel} current card`} disabled={disabled} onPress={() => frame.current?.swipeLeft()} hitSlop={{ top: 2, bottom: 2 }} style={[styles.equalButton, styles.equalPass]}><Ionicons name="close" size={17} color={Colors.textSecondary}/><Text numberOfLines={1} style={styles.equalTextSecondary}>{passLabel}</Text></ScalePressable>
        {onView ? <ScalePressable accessibilityRole="button" accessibilityLabel={viewLabel} onPress={onView} hitSlop={{ top: 2, bottom: 2 }} style={[styles.equalButton, styles.equalView]}><Ionicons name={viewIcon} size={15} color={Colors.textPrimary}/><Text numberOfLines={1} style={styles.equalText}>{viewLabel}</Text></ScalePressable> : null}
        {(canSwipeRight || showDisabledRightAction) ? <ScalePressable accessibilityRole="button" accessibilityLabel={rightAction} accessibilityHint={!canSwipeRight ? rightDisabledReason : undefined} accessibilityState={{ disabled: disabled || !canSwipeRight }} disabled={disabled || !canSwipeRight} onPress={() => frame.current?.swipeRight()} hitSlop={{ top: 2, bottom: 2 }} style={[styles.equalButton, styles.equalRight, !canSwipeRight && styles.rightDisabled]}><Ionicons name={rightIcon} size={16} color="#FFFFFF"/><Text numberOfLines={1} style={styles.equalText}>{interestedLabel}</Text></ScalePressable> : null}
      </> : <>
      <ScalePressable accessibilityRole="button" accessibilityLabel={`${passLabel} current card`} disabled={disabled} onPress={() => frame.current?.swipeLeft()} style={styles.pass}><Text style={styles.passText}>{passLabel}</Text></ScalePressable>
      {onView ? <ScalePressable accessibilityRole="button" accessibilityLabel={viewLabel} onPress={onView} style={styles.view}><Text style={styles.viewText}>{viewLabel}</Text></ScalePressable> : null}
      {canSwipeRight ? <ScalePressable accessibilityRole="button" accessibilityLabel={rightAction} disabled={disabled} onPress={() => frame.current?.swipeRight()} style={styles.right}><Text style={styles.rightText}>{interestedLabel}</Text></ScalePressable> : null}
      </>) : null}
    </View>
  </View>;
}

export const connectDeckStyles = StyleSheet.create({
  root: { flex: 1, minHeight: 0 },
  progressRow: { width: '100%', maxWidth: 760, minHeight: 24, alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 2, marginBottom: 4 },
  progressTrack: { flex: 1, height: 3, overflow: 'hidden', borderRadius: 2, backgroundColor: Colors.surfaceElevated },
  progressFill: { height: 3, borderRadius: 2, backgroundColor: Colors.primary },
  progressIndeterminate: { width: '28%' },
  progressText: { color: Colors.textMuted, fontSize: 11, fontVariant: ['tabular-nums'], textAlign: 'right' },
  deck: { flex: 1, minHeight: 0, width: '100%', maxWidth: 760, alignSelf: 'center' },
  frame: { flex: 1, minHeight: 0, overflow: 'hidden', borderRadius: 18, backgroundColor: Colors.card, borderWidth: 1, borderColor: Colors.cardBorder },
  cardScroll: { flex: 1, minHeight: 0 },
});

const styles = StyleSheet.create({
  root: { flex: 1, minHeight: 0, gap: 10 },
  actions: { flexDirection: 'row', flexShrink: 0, gap: 8 },
  equalActions: { justifyContent: 'center', gap: 8 },
  equalButton: { flexGrow: 0, flexShrink: 1, minWidth: 0, minHeight: 42, height: 42, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 5, paddingHorizontal: 10, borderRadius: 10 },
  equalPass: { backgroundColor: Colors.surfaceElevated, borderWidth: 1, borderColor: Colors.border },
  equalView: { backgroundColor: Colors.surfaceElevated, borderWidth: 1, borderColor: Colors.borderLight },
  equalRight: { backgroundColor: Colors.primary, borderWidth: 1, borderColor: Colors.primaryBorder },
  equalText: { color: '#FFFFFF', fontSize: 12, lineHeight: 15, fontWeight: '700' },
  equalTextSecondary: { color: Colors.textSecondary, fontSize: 12, lineHeight: 15, fontWeight: Typography.semiBold },
  rightDisabled: { opacity: 0.65 },
  pass: { minWidth: 68, minHeight: 46, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12, borderRadius: 12, backgroundColor: Colors.surfaceElevated, borderWidth: 1, borderColor: Colors.border },
  view: { flex: 1, minWidth: 75, minHeight: 46, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12, borderRadius: 12, backgroundColor: Colors.surfaceElevated, borderWidth: 1, borderColor: Colors.borderLight },
  right: { flex: 1, minWidth: 90, minHeight: 46, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12, borderRadius: 12, backgroundColor: Colors.primary, borderWidth: 1, borderColor: Colors.primaryBorder },
  passText: { color: Colors.textSecondary, fontSize: 13, fontWeight: Typography.semiBold },
  viewText: { color: Colors.textPrimary, fontSize: 13, fontWeight: Typography.semiBold },
  rightText: { color: '#FFFFFF', fontSize: 13, fontWeight: '700' },
});
