/* Reanimated shared values are intentionally mutated inside UI-thread worklets. */
import React, { forwardRef, useImperativeHandle } from 'react';
import {
  StyleSheet,
  Text,
  useWindowDimensions,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  interpolate,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { BorderRadius, Colors, Typography } from '@/constants/theme';
import { CommunityPost, StudentDirectoryProfile, StudentIdentity } from '@/types/index';

type DiscoveryPerson = {
  id: string;
  author: CommunityPost['author'];
  posts: CommunityPost[];
  sourcePost?: CommunityPost;
  skills: string[];
  identity?: StudentIdentity;
  profile?: StudentDirectoryProfile;
};

export type DiscoveryItem =
  | { kind: 'person'; id: string; person: DiscoveryPerson }
  | { kind: 'post'; id: string; post: CommunityPost };

interface SwipeableCardFrameProps {
  children: React.ReactNode;
  disabled?: boolean;
  canSwipeRight?: boolean;
  onSkip: () => void;
  onInterest: () => void;
  leftLabel?: string;
  rightLabel?: string;
  style?: StyleProp<ViewStyle>;
}

export interface SwipeableCardFrameHandle {
  swipeLeft: () => void;
  swipeRight: () => void;
}

const SWIPE_DISTANCE_RATIO = 0.24;
const SWIPE_FLICK_DISTANCE = 36;
const SWIPE_FLICK_VELOCITY = 0.75;

export const SwipeableCardFrame = forwardRef<SwipeableCardFrameHandle, SwipeableCardFrameProps>(function SwipeableCardFrame({
  children,
  disabled = false,
  canSwipeRight = true,
  onSkip,
  onInterest,
  leftLabel = 'Pass',
  rightLabel = 'Interested',
  style,
}: SwipeableCardFrameProps, ref) {
  const { width: screenWidth } = useWindowDimensions();
  const swipeThreshold = Math.min(120, Math.max(84, screenWidth * SWIPE_DISTANCE_RATIO));
  const translateX = useSharedValue(0);
  const gestureStartX = useSharedValue(0);
  const swipeInProgress = useSharedValue(false);

  const completeSwipe = (direction: 'left' | 'right') => {
    'worklet';
    if (swipeInProgress.value) return;
    swipeInProgress.value = true;
    translateX.value = withTiming(direction === 'right' ? screenWidth + 120 : -screenWidth - 120, { duration: 210 }, (finished) => {
      if (finished) {
        translateX.value = 0;
        runOnJS(direction === 'right' ? onInterest : onSkip)();
      }
      swipeInProgress.value = false;
    });
  };

  useImperativeHandle(ref, () => ({
    swipeLeft: () => completeSwipe('left'),
    swipeRight: () => { if (canSwipeRight) completeSwipe('right'); },
  }));

  const panGesture = Gesture.Pan()
    .enabled(!disabled)
    .activeOffsetX([-12, 12])
    .failOffsetY([-18, 18])
    .onBegin(() => { gestureStartX.value = translateX.value; })
    .onUpdate((event) => { if (!swipeInProgress.value) translateX.value = gestureStartX.value + event.translationX; })
    .onEnd((event) => {
      if (swipeInProgress.value) return;
      const projectedX = translateX.value + event.velocityX * 0.12;
      const right = projectedX > swipeThreshold || (translateX.value > SWIPE_FLICK_DISTANCE && event.velocityX > SWIPE_FLICK_VELOCITY * 1000);
      const left = projectedX < -swipeThreshold || (translateX.value < -SWIPE_FLICK_DISTANCE && event.velocityX < -SWIPE_FLICK_VELOCITY * 1000);
      if (right && canSwipeRight) completeSwipe('right');
      else if (left) completeSwipe('left');
      else translateX.value = withSpring(0, { damping: 18, stiffness: 210, mass: 0.75 });
    });

  const cardAnimatedStyle = useAnimatedStyle(() => ({
    opacity: interpolate(Math.abs(translateX.value), [0, screenWidth], [1, 0.76]),
    transform: [
      { translateX: translateX.value },
      { rotate: `${interpolate(translateX.value, [-screenWidth / 2, 0, screenWidth / 2], [-7, 0, 7])}deg` },
      { scale: interpolate(Math.abs(translateX.value), [0, screenWidth], [1, 0.96]) },
    ],
  }));
  const interestStyle = useAnimatedStyle(() => ({ opacity: canSwipeRight ? interpolate(translateX.value, [16, swipeThreshold], [0, 1], 'clamp') : 0 }));
  const skipStyle = useAnimatedStyle(() => ({ opacity: interpolate(translateX.value, [-swipeThreshold, -16], [1, 0], 'clamp') }));

  return (
    <GestureDetector gesture={panGesture}>
      <Animated.View style={[style || styles.card, { position: 'relative' }, cardAnimatedStyle]}>
        <Animated.View pointerEvents="none" style={[styles.stamp, styles.interestStamp, interestStyle]}>
          <Text style={styles.interestStampText}>{rightLabel}</Text>
        </Animated.View>
        <Animated.View pointerEvents="none" style={[styles.stamp, styles.skipStamp, skipStyle]}>
          <Text style={styles.skipStampText}>{leftLabel}</Text>
        </Animated.View>
        {children}
      </Animated.View>
    </GestureDetector>
  );
});

const styles = StyleSheet.create({
  card: {
    flex: 1,
    minHeight: 0,
    overflow: 'hidden',
    position: 'relative',
    backgroundColor: Colors.card,
    borderColor: Colors.cardBorder,
    borderRadius: BorderRadius.xl,
    borderWidth: 1,
  },
  stamp: {
    position: 'absolute',
    top: 16,
    zIndex: 2,
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: BorderRadius.full,
    borderWidth: 1.5,
  },
  interestStamp: {
    left: 16,
    borderColor: Colors.primary,
    backgroundColor: Colors.primarySubtle,
  },
  interestStampText: {
    color: Colors.primary,
    fontSize: Typography.caption,
    fontWeight: '700',
    letterSpacing: 0.7,
  },
  skipStamp: {
    right: 16,
    borderColor: Colors.borderLight,
    backgroundColor: Colors.surfaceElevated,
  },
  skipStampText: {
    color: Colors.textPrimary,
    fontSize: Typography.caption,
    fontWeight: '700',
    letterSpacing: 0.7,
  },
});
