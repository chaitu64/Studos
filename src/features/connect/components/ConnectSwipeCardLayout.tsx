import React from 'react';
import { RefreshControl, ScrollView, StyleProp, StyleSheet, View, ViewStyle, useWindowDimensions } from 'react-native';
import { Colors } from '@/constants/theme';
import { DeckProgressBar, SwipeCardDeck, connectDeckStyles } from '@/components/discovery/SwipeCardDeck';

type DeckAction = { label: string; onPress: () => void; primary?: boolean };
type Interaction = {
  itemKey: string;
  onPass: () => void;
  onInterested: () => void;
  passLabel?: string;
  interestedLabel?: string;
  disabled?: boolean;
  canSwipeRight?: boolean;
  rightDisabledReason?: string;
  onView?: () => void;
  viewLabel?: string;
  viewIcon?: React.ComponentProps<typeof SwipeCardDeck>['viewIcon'];
  rightIcon?: React.ComponentProps<typeof SwipeCardDeck>['rightIcon'];
  equalActions?: boolean;
  showDisabledRightAction?: boolean;
  ownerActions?: DeckAction[];
};

type Props = {
  completed: number;
  total: number | null;
  progressText: string;
  rightAccessory?: React.ReactNode;
  interaction?: Interaction;
  children: React.ReactNode;
  contentStyle?: StyleProp<ViewStyle>;
  cardStyle?: StyleProp<ViewStyle>;
  style?: StyleProp<ViewStyle>;
  refreshing?: boolean;
  onRefresh?: () => void;
  showsVerticalScrollIndicator?: boolean;
};

/** Shared full-height Connect frame: progress, scrollable card, and fixed swipe actions. */
export function ConnectSwipeCardLayout({
  completed,
  total,
  progressText,
  rightAccessory,
  interaction,
  children,
  contentStyle,
  cardStyle,
  style,
  refreshing = false,
  onRefresh,
  showsVerticalScrollIndicator = false,
}: Props) {
  const { width } = useWindowDimensions();
  const content = (
    <ScrollView
      style={connectDeckStyles.cardScroll}
      contentContainerStyle={[
        styles.content,
        { paddingHorizontal: width < 360 ? 18 : 22 },
        contentStyle,
      ]}
      showsVerticalScrollIndicator={showsVerticalScrollIndicator}
      nestedScrollEnabled
      keyboardShouldPersistTaps="handled"
      refreshControl={onRefresh ? <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={Colors.primary}/> : undefined}
    >
      {children}
    </ScrollView>
  );

  return (
    <View style={[styles.root, style]}>
      <DeckProgressBar completed={completed} total={total} text={progressText} rightAccessory={rightAccessory}/>
      <View style={connectDeckStyles.deck}>
        {interaction ? (
          <SwipeCardDeck {...interaction} style={[connectDeckStyles.frame, cardStyle]}>
            {content}
          </SwipeCardDeck>
        ) : (
          <View style={[connectDeckStyles.frame, styles.statusFrame, cardStyle]}>{content}</View>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, minHeight: 0, gap: 0 },
  content: { flexGrow: 1, paddingTop: 16, paddingBottom: 16, gap: 12 },
  statusFrame: { flex: 1 },
});
