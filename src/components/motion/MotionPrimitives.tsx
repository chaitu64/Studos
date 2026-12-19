/* Zero-lag pressable and lightweight UI-thread motion primitives. */
import React, { useEffect, useState } from 'react';
import {
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  type LayoutChangeEvent,
  type PressableProps,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { BorderRadius, Colors, Typography } from '@/constants/theme';

const SPRING_SNAPPY = { damping: 20, stiffness: 280, mass: 0.7 };

type ScalePressableProps = Omit<PressableProps, 'style'> & {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  hoverStyle?: StyleProp<ViewStyle>;
  pressedScale?: number;
  pressedOpacity?: number;
};

/**
 * Zero-re-render interactive pressable.
 * Avoids React state & Reanimated per-row hook overhead inside scrolling lists
 * while providing crisp immediate feedback on iOS, Android, and Web hover.
 */
export function ScalePressable({
  children,
  style,
  hoverStyle,
  pressedScale = 0.985,
  pressedOpacity = 0.88,
  disabled,
  ...rest
}: ScalePressableProps) {
  return (
    <Pressable
      {...rest}
      disabled={disabled}
      style={(state) => {
        const hovered = 'hovered' in state ? Boolean((state as { hovered?: boolean }).hovered) : false;
        return [
          style,
          Platform.OS === 'web' && styles.webSmooth,
          hovered && !disabled && (hoverStyle || styles.defaultHover),
          state.pressed && !disabled && {
            opacity: pressedOpacity,
            transform: [{ scale: pressedScale }],
          },
        ];
      }}
    >
      {children}
    </Pressable>
  );
}

type FadeInSlideProps = {
  children: React.ReactNode;
  delay?: number;
  distance?: number;
  style?: StyleProp<ViewStyle>;
};

/** Snappy subtle entrance reveal for top-level screen hero/cards (never used per list row). */
export function FadeInSlide({ children, delay = 0, distance = 6, style }: FadeInSlideProps) {
  const reduceMotion = useReducedMotion();
  const opacity = useSharedValue(reduceMotion ? 1 : 0);
  const translateY = useSharedValue(reduceMotion ? 0 : distance);

  useEffect(() => {
    if (reduceMotion) {
      opacity.value = 1;
      translateY.value = 0;
      return;
    }
    const timer = delay > 0
      ? setTimeout(() => {
          opacity.value = withTiming(1, { duration: 150, easing: Easing.out(Easing.cubic) });
          translateY.value = withTiming(0, { duration: 170, easing: Easing.out(Easing.cubic) });
        }, delay)
      : null;
    if (!timer) {
      opacity.value = withTiming(1, { duration: 150, easing: Easing.out(Easing.cubic) });
      translateY.value = withTiming(0, { duration: 170, easing: Easing.out(Easing.cubic) });
    }
    return () => {
      if (timer) clearTimeout(timer);
    };
  }, [delay, opacity, reduceMotion, translateY]);

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ translateY: translateY.value }],
  }));

  return <Animated.View style={[style, animatedStyle]}>{children}</Animated.View>;
}

type SpringPopProps = {
  active: boolean;
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
};

/** Subtle spring pop when a reaction or bookmark switches active. */
export function SpringPop({ active, children, style }: SpringPopProps) {
  const reduceMotion = useReducedMotion();
  const scale = useSharedValue(1);

  useEffect(() => {
    if (reduceMotion || !active) return;
    scale.value = withSequence(
      withSpring(1.18, { damping: 14, stiffness: 320, mass: 0.6 }),
      withSpring(1, SPRING_SNAPPY),
    );
  }, [active, reduceMotion, scale]);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  return <Animated.View style={[style, animatedStyle]}>{children}</Animated.View>;
}

type AnimatedProgressBarProps = {
  percent: number;
  height?: number;
  trackColor?: string;
  fillColor?: string;
  style?: StyleProp<ViewStyle>;
};

/** Smooth horizontal progress indicator used in onboarding steps and metrics. */
export function AnimatedProgressBar({
  percent,
  height = 4,
  trackColor = Colors.surfaceHighlight,
  fillColor = Colors.primary,
  style,
}: AnimatedProgressBarProps) {
  const reduceMotion = useReducedMotion();
  const clamped = Math.max(0, Math.min(100, percent));
  const progress = useSharedValue(reduceMotion ? clamped : 0);

  useEffect(() => {
    progress.value = reduceMotion
      ? clamped
      : withTiming(clamped, { duration: 220, easing: Easing.out(Easing.cubic) });
  }, [clamped, progress, reduceMotion]);

  const fillStyle = useAnimatedStyle(() => ({
    width: `${progress.value}%`,
  }));

  return (
    <View style={[styles.progressTrack, { height, backgroundColor: trackColor, borderRadius: height / 2 }, style]}>
      <Animated.View style={[styles.progressFill, { backgroundColor: fillColor, borderRadius: height / 2 }, fillStyle]} />
    </View>
  );
}

export type SegmentedTabOption<T extends string> = {
  key: T;
  label: string;
  badge?: number;
};

type AnimatedSegmentedTabsProps<T extends string> = {
  options: readonly SegmentedTabOption<T>[];
  value: T;
  onChange: (next: T) => void;
  accessibilityLabel?: string;
  variant?: 'elevated' | 'crimson';
  style?: StyleProp<ViewStyle>;
  tabTextStyle?: StyleProp<TextStyle>;
};

/** Animated segmented control with clean elevated monochrome slider (zero neon). */
export function AnimatedSegmentedTabs<T extends string>({
  options,
  value,
  onChange,
  accessibilityLabel,
  variant = 'elevated',
  style,
  tabTextStyle,
}: AnimatedSegmentedTabsProps<T>) {
  const reduceMotion = useReducedMotion();
  const [containerWidth, setContainerWidth] = useState(0);
  const activeIndex = Math.max(0, options.findIndex((option) => option.key === value));
  const innerWidth = Math.max(0, containerWidth - 6);
  const segmentWidth = options.length ? innerWidth / options.length : 0;

  const indicatorX = useSharedValue(0);

  useEffect(() => {
    const target = activeIndex * segmentWidth;
    indicatorX.value = reduceMotion ? target : withSpring(target, SPRING_SNAPPY);
  }, [activeIndex, indicatorX, reduceMotion, segmentWidth]);

  const indicatorStyle = useAnimatedStyle(() => ({
    width: segmentWidth,
    transform: [{ translateX: indicatorX.value }],
  }));

  const onLayout = (event: LayoutChangeEvent) => {
    setContainerWidth(event.nativeEvent.layout.width);
  };

  return (
    <View
      onLayout={onLayout}
      accessibilityRole="tablist"
      accessibilityLabel={accessibilityLabel}
      style={[styles.segmentContainer, style]}
    >
      {segmentWidth > 0 ? (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.segmentIndicator,
            variant === 'crimson' ? styles.segmentIndicatorCrimson : styles.segmentIndicatorElevated,
            indicatorStyle,
          ]}
        />
      ) : null}
      {options.map((option) => {
        const selected = option.key === value;
        return (
          <Pressable
            key={option.key}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            onPress={() => onChange(option.key)}
            style={styles.segmentTab}
          >
            <Text
              numberOfLines={1}
              style={[
                styles.segmentLabel,
                selected && (variant === 'crimson' ? styles.segmentLabelCrimson : styles.segmentLabelElevated),
                tabTextStyle,
              ]}
            >
              {option.label}
            </Text>
            {typeof option.badge === 'number' && option.badge > 0 ? (
              <View style={[styles.segmentBadge, selected && styles.segmentBadgeSelected]}>
                <Text style={[styles.segmentBadgeText, selected && styles.segmentBadgeTextSelected]}>
                  {option.badge}
                </Text>
              </View>
            ) : null}
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  webSmooth: {
    transitionProperty: 'transform, opacity, background-color, border-color',
    transitionDuration: '120ms',
    transitionTimingFunction: 'ease-out',
  } as ViewStyle,
  defaultHover: {
    opacity: 0.94,
  },
  progressTrack: {
    width: '100%',
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
  },
  segmentContainer: {
    position: 'relative',
    flexDirection: 'row',
    alignItems: 'center',
    padding: 3,
    borderRadius: BorderRadius.md,
    backgroundColor: Colors.surfaceSubtle,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  segmentIndicator: {
    position: 'absolute',
    top: 3,
    bottom: 3,
    left: 3,
    borderRadius: BorderRadius.sm + 1,
  },
  segmentIndicatorCrimson: {
    backgroundColor: Colors.primary,
  },
  segmentIndicatorElevated: {
    backgroundColor: Colors.surfaceHighlight,
    borderWidth: 1,
    borderColor: Colors.borderLight,
  },
  segmentTab: {
    flex: 1,
    minHeight: 36,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 10,
    zIndex: 1,
  },
  segmentLabel: {
    color: Colors.textMuted,
    fontSize: Typography.footnote,
    fontWeight: Typography.medium,
  },
  segmentLabelCrimson: {
    color: Colors.textOnPrimary,
    fontWeight: Typography.bold,
  },
  segmentLabelElevated: {
    color: Colors.textPrimary,
    fontWeight: Typography.semiBold,
  },
  segmentBadge: {
    minWidth: 18,
    height: 18,
    paddingHorizontal: 5,
    borderRadius: 9,
    backgroundColor: Colors.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentBadgeSelected: {
    backgroundColor: 'rgba(255, 255, 255,0.14)',
  },
  segmentBadgeText: {
    color: Colors.textSecondary,
    fontSize: 11,
    fontWeight: Typography.bold,
  },
  segmentBadgeTextSelected: {
    color: Colors.textPrimary,
  },
});
