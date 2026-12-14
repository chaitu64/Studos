import React, { useRef } from 'react';
import { Pressable, StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';
import { Colors, Typography } from '../../constants/theme';
import { SwipeableCardFrame, SwipeableCardFrameHandle } from './DiscoverySwipeCard';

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
};

/** Shared, single-card gesture surface for all discovery categories. */
export function SwipeCardDeck({ itemKey, children, onPass, onInterested, passLabel = 'Pass', interestedLabel = 'Interested', disabled, canSwipeRight = true, style, onView, viewLabel = 'View' }: Props) {
  const frame = useRef<SwipeableCardFrameHandle>(null);
  const rightAction = canSwipeRight ? interestedLabel : 'Unavailable';
  return <View style={styles.root}>
    <SwipeableCardFrame ref={frame} key={itemKey} onSkip={onPass} onInterest={onInterested} leftLabel={passLabel.toUpperCase()} rightLabel={interestedLabel.toUpperCase()} disabled={disabled} canSwipeRight={canSwipeRight} style={style}>{children}</SwipeableCardFrame>
    <View style={styles.actions}>
      <Pressable accessibilityRole="button" accessibilityLabel={`${passLabel} current card`} disabled={disabled} onPress={() => frame.current?.swipeLeft()} style={styles.pass}><Text style={styles.passText}>{passLabel}</Text></Pressable>
      {onView ? <Pressable accessibilityRole="button" accessibilityLabel={viewLabel} onPress={onView} style={styles.view}><Text style={styles.viewText}>{viewLabel}</Text></Pressable> : null}
      {canSwipeRight ? <Pressable accessibilityRole="button" accessibilityLabel={rightAction} disabled={disabled} onPress={() => frame.current?.swipeRight()} style={styles.right}><Text style={styles.rightText}>{interestedLabel}</Text></Pressable> : null}
    </View>
  </View>;
}

const styles = StyleSheet.create({
  root: { flex: 1, minHeight: 0, gap: 8 },
  actions: { flexDirection: 'row', flexShrink: 0, gap: 8 },
  pass: { minWidth: 64, minHeight: 46, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12, borderRadius: 12, backgroundColor: '#292C38' },
  view: { flex: 1, minWidth: 75, minHeight: 46, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12, borderRadius: 12, backgroundColor: '#292C38' },
  right: { flex: 1, minWidth: 90, minHeight: 46, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12, borderRadius: 12, backgroundColor: '#E65B61' },
  passText: { color: Colors.textSecondary, fontSize: 13, fontWeight: Typography.semiBold },
  viewText: { color: Colors.textPrimary, fontSize: 13, fontWeight: Typography.semiBold },
  rightText: { color: '#FFFFFF', fontSize: 13, fontWeight: Typography.semiBold },
});
