import React, { useEffect } from 'react';
import { StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import Animated, { cancelAnimation, Easing, SharedValue, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import { Colors } from '../../constants/theme';

export function FeedLoadingState() {
  const reduceMotion = useReducedMotion();
  const shimmerProgress = useSharedValue(0);

  useEffect(() => {
    if (reduceMotion) return;
    shimmerProgress.value = withRepeat(withTiming(1, { duration: 1900, easing: Easing.linear }), -1, false);
    return () => cancelAnimation(shimmerProgress);
  }, [reduceMotion, shimmerProgress]);

  return (
    <View style={styles.container} accessibilityLabel="Loading community feed">
      {[0, 1].map((card) => {
        const phase = card * 0.48;
        return (
          <View key={card} style={styles.postSkeleton}>
            <View style={styles.authorRow}>
              <ShimmerBlock progress={shimmerProgress} reduceMotion={reduceMotion} phase={phase} style={styles.avatar} />
              <View style={styles.authorDetails}>
                <ShimmerBlock progress={shimmerProgress} reduceMotion={reduceMotion} phase={phase + 0.04} style={styles.nameLine} />
                <ShimmerBlock progress={shimmerProgress} reduceMotion={reduceMotion} phase={phase + 0.08} style={styles.metaLine} />
              </View>
              <ShimmerBlock progress={shimmerProgress} reduceMotion={reduceMotion} phase={phase + 0.12} style={styles.category} />
            </View>

            <View style={styles.titleSlot}><ShimmerBlock progress={shimmerProgress} reduceMotion={reduceMotion} phase={phase + 0.17} style={styles.titleLine} /></View>
            <View style={[styles.contentSlot, styles.firstContentSlot]}><ShimmerBlock progress={shimmerProgress} reduceMotion={reduceMotion} phase={phase + 0.21} style={styles.contentLine} /></View>
            <View style={styles.contentSlot}><ShimmerBlock progress={shimmerProgress} reduceMotion={reduceMotion} phase={phase + 0.25} style={styles.contentLineShort} /></View>

            <View style={styles.actionsRow}>
              {[0, 1, 2, 3].map((action) => (
                <View key={action} style={styles.actionGroup}>
                  <ShimmerBlock progress={shimmerProgress} reduceMotion={reduceMotion} phase={phase + 0.30 + action * 0.035} style={styles.actionIcon} />
                  {action < 2 ? <ShimmerBlock progress={shimmerProgress} reduceMotion={reduceMotion} phase={phase + 0.32 + action * 0.035} style={styles.actionCount} /> : null}
                </View>
              ))}
            </View>
          </View>
        );
      })}
    </View>
  );
}

function ShimmerBlock({ progress, reduceMotion, phase, style }: { progress: SharedValue<number>; reduceMotion: boolean; phase: number; style: StyleProp<ViewStyle> }) {
  const shimmerStyle = useAnimatedStyle(() => {
    if (reduceMotion) return { opacity: 0.68 };
    const position = (progress.value + phase) % 1;
    const distanceToHighlight = Math.min(position, 1 - position);
    const highlight = Math.max(0, 1 - distanceToHighlight / 0.18);
    return { opacity: 0.62 + highlight * 0.2 };
  }, [phase, reduceMotion]);

  return <Animated.View pointerEvents="none" style={[styles.placeholder, style, shimmerStyle]} />;
}

const styles = StyleSheet.create({
  container: { width: '100%', maxWidth: 840, alignSelf: 'center' },
  postSkeleton: { width: '100%', paddingHorizontal: 16, paddingTop: 10, paddingBottom: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: Colors.divider },
  authorRow: { minHeight: 40, flexDirection: 'row', alignItems: 'center', gap: 9 },
  authorDetails: { flex: 1, minWidth: 0, gap: 6 },
  placeholder: { backgroundColor: Colors.skeleton },
  avatar: { width: 40, height: 40, flexShrink: 0, borderRadius: 20 },
  nameLine: { width: 118, maxWidth: '44%', height: 10, borderRadius: 5 },
  metaLine: { width: 176, maxWidth: '62%', height: 8, borderRadius: 4 },
  category: { width: 28, height: 28, flexShrink: 0, borderRadius: 8 },
  titleSlot: { height: 21, justifyContent: 'center', marginTop: 3 },
  titleLine: { width: '56%', height: 11, borderRadius: 5 },
  contentSlot: { height: 19, justifyContent: 'center' },
  firstContentSlot: { marginTop: 2 },
  contentLine: { width: '94%', height: 8, borderRadius: 4 },
  contentLineShort: { width: '69%', height: 8, borderRadius: 4 },
  actionsRow: { minHeight: 40, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-start', gap: 22, marginTop: 12 },
  actionGroup: { minWidth: 40, minHeight: 40, flexDirection: 'row', alignItems: 'center', gap: 4 },
  actionIcon: { width: 18, height: 18, borderRadius: 9 },
  actionCount: { width: 22, height: 6, borderRadius: 3 },
});
