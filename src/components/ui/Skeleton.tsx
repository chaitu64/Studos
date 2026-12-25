import React, { createContext, useContext, useEffect } from 'react';
import { StyleProp, StyleSheet, useWindowDimensions, View, type DimensionValue, type ViewStyle } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  type SharedValue,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { BorderRadius, Colors } from '@/constants/theme';

type ShimmerContextValue = {
  progress: SharedValue<number>;
  reduceMotion: boolean;
};

const ShimmerContext = createContext<ShimmerContextValue | null>(null);

/** Coordinates a single UI-thread shimmer wave across child Skeleton blocks. */
export function SkeletonGroup({ children, style, accessibilityLabel }: {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
}) {
  const reduceMotion = useReducedMotion();
  const progress = useSharedValue(0);

  useEffect(() => {
    if (reduceMotion) return;
    progress.value = withRepeat(withTiming(1, { duration: 1650, easing: Easing.linear }), -1, false);
    return () => cancelAnimation(progress);
  }, [progress, reduceMotion]);

  return (
    <ShimmerContext.Provider value={{ progress, reduceMotion }}>
      <View
        accessible={Boolean(accessibilityLabel)}
        accessibilityLabel={accessibilityLabel}
        style={style}
      >
        {children}
      </View>
    </ShimmerContext.Provider>
  );
}

export interface SkeletonProps {
  width?: DimensionValue;
  height?: number;
  borderRadius?: number;
  phase?: number;
  style?: StyleProp<ViewStyle>;
}

function StandaloneSkeleton({ width = '100%', height = 16, borderRadius = BorderRadius.sm, phase = 0, style }: SkeletonProps) {
  const reduceMotion = useReducedMotion();
  const progress = useSharedValue(0);

  useEffect(() => {
    if (reduceMotion) return;
    progress.value = withRepeat(withTiming(1, { duration: 1650, easing: Easing.linear }), -1, false);
    return () => cancelAnimation(progress);
  }, [progress, reduceMotion]);

  return <SkeletonBlock width={width} height={height} borderRadius={borderRadius} phase={phase} progress={progress} reduceMotion={reduceMotion} style={style} />;
}

function SkeletonBlock({
  width = '100%',
  height = 16,
  borderRadius = BorderRadius.sm,
  phase = 0,
  progress,
  reduceMotion,
  style,
}: SkeletonProps & { progress: SharedValue<number>; reduceMotion: boolean }) {
  const animatedStyle = useAnimatedStyle(() => {
    if (reduceMotion) return { opacity: 0.68 };
    const pos = (progress.value + phase) % 1;
    const dist = Math.min(pos, 1 - pos);
    const wave = Math.max(0, 1 - dist / 0.22);
    return { opacity: 0.46 + wave * 0.44 };
  });

  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.skeleton,
        { width, height, borderRadius },
        style,
        animatedStyle,
      ]}
    />
  );
}

export function Skeleton(props: SkeletonProps) {
  const ctx = useContext(ShimmerContext);
  if (!ctx) return <StandaloneSkeleton {...props} />;
  return <SkeletonBlock {...props} progress={ctx.progress} reduceMotion={ctx.reduceMotion} />;
}

/**
 * Study resource skeleton matching both:
 * - `feedRow = true`: AcademicLibraryScreen's flat `libraryRow` (~76px height, 3 text lines + 2 right actions)
 * - `feedRow = false`: ProfileScreen's boxed `compactRow` card (~102px height, 42x50 PDF badge + pills)
 */
export function StudyResourceSkeleton({ count = 6, feedRow = true }: { count?: number; feedRow?: boolean }) {
  return (
    <SkeletonGroup accessibilityLabel="Loading study resources" style={feedRow ? styles.studyFeedStack : styles.studyStack}>
      {Array.from({ length: count }, (_, idx) => {
        const p = idx * 0.14;
        if (feedRow) {
          return (
            <View key={idx} style={styles.studyLibraryRow}>
              <View style={styles.flexCopy}>
                <Skeleton width={idx % 2 === 0 ? '68%' : '56%'} height={15} borderRadius={6} phase={p} />
                <Skeleton width={idx % 2 === 0 ? '48%' : '40%'} height={11} borderRadius={5} phase={p + 0.04} style={{ marginTop: 6 }} />
                <Skeleton width={idx % 2 === 0 ? '34%' : '28%'} height={10} borderRadius={5} phase={p + 0.08} style={{ marginTop: 5 }} />
              </View>
              <View style={styles.studyLibraryActions}>
                <Skeleton width={20} height={20} borderRadius={6} phase={p + 0.1} />
                <Skeleton width={20} height={20} borderRadius={6} phase={p + 0.12} />
              </View>
            </View>
          );
        }
        return (
          <View key={idx} style={styles.studyCard}>
            <View style={styles.studyTopRow}>
              <View style={styles.studyOpenArea}>
                <Skeleton width={42} height={50} borderRadius={10} phase={p} />
                <View style={styles.flexCopy}>
                  <Skeleton width="34%" height={10} borderRadius={5} phase={p + 0.03} />
                  <Skeleton width={idx % 2 === 0 ? '82%' : '68%'} height={14} borderRadius={6} phase={p + 0.06} style={{ marginTop: 6 }} />
                  <Skeleton width={idx % 2 === 0 ? '54%' : '44%'} height={11} borderRadius={5} phase={p + 0.09} style={{ marginTop: 5 }} />
                  <View style={styles.studyPillsRow}>
                    <Skeleton width={56} height={20} borderRadius={999} phase={p + 0.12} />
                    <Skeleton width={48} height={20} borderRadius={999} phase={p + 0.14} />
                    <Skeleton width={66} height={20} borderRadius={999} phase={p + 0.16} />
                  </View>
                </View>
              </View>
              <View style={styles.studyTrailing}>
                <Skeleton width={20} height={20} borderRadius={6} phase={p + 0.15} />
                <Skeleton width={18} height={20} borderRadius={6} phase={p + 0.17} />
              </View>
            </View>
          </View>
        );
      })}
    </SkeletonGroup>
  );
}

export type SwipeDeckVariant = 'idea' | 'problem' | 'team' | 'talent' | 'service';

/** Card-body-only loading state for ConnectSwipeCardLayout. */
export function SwipeCardContentSkeleton({ variant = 'idea' }: { variant?: SwipeDeckVariant | 'project' | 'help' }) {
  return (
    <SkeletonGroup accessibilityLabel="Loading card" style={[styles.swipeCardBody, styles.swipeContentBody]}>
      {variant === 'team' ? <>
        <View style={styles.actionsRow}><Skeleton width={84} height={14} borderRadius={6} phase={0.04}/><Skeleton width={108} height={12} borderRadius={6} phase={0.08}/></View>
        <Skeleton width="48%" height={12} borderRadius={6} phase={0.1}/>
      </> : <View style={styles.rowCenter}>
        <Skeleton width={44} height={44} borderRadius={22} phase={0.04}/>
        <View style={styles.flexCopy}><Skeleton width="46%" height={14} borderRadius={6} phase={0.08}/><Skeleton width="64%" height={11} borderRadius={5} phase={0.12} style={{ marginTop: 6 }}/></View>
        <Skeleton width={72} height={24} borderRadius={999} phase={0.15}/>
      </View>}
      <Skeleton width="86%" height={22} borderRadius={7} phase={0.22} style={{ marginTop: 10 }}/>
      <Skeleton width="96%" height={13} borderRadius={5} phase={0.26}/>
      <Skeleton width="82%" height={13} borderRadius={5} phase={0.3}/>
      {variant === 'idea' || variant === 'service' || variant === 'talent' || variant === 'project' || variant === 'help' ? <View style={styles.swipeInsetBox}>
        <Skeleton width={88} height={10} borderRadius={5} phase={0.34}/>
        <Skeleton width="68%" height={14} borderRadius={6} phase={0.38} style={{ marginTop: 7 }}/>
        <Skeleton width="88%" height={11} borderRadius={5} phase={0.42} style={{ marginTop: 6 }}/>
      </View> : null}
      <View style={styles.chipRow}><Skeleton width={74} height={26} borderRadius={999} phase={0.45}/><Skeleton width={62} height={26} borderRadius={999} phase={0.48}/><Skeleton width={86} height={26} borderRadius={999} phase={0.51}/></View>
    </SkeletonGroup>
  );
}

/**
 * Full-height discovery swipe deck + bottom action dock skeleton matched to
 * Ideas, Problems, Open Roles, Find Talent, and Services cards.
 */
export function SwipeDeckSkeleton({ variant = 'idea' }: { variant?: SwipeDeckVariant }) {
  return (
    <SkeletonGroup accessibilityLabel="Loading cards" style={styles.swipeShell}>
      <View style={styles.swipeProgressRow}>
        <Skeleton width="86%" height={3} borderRadius={2} phase={0} style={{ flex: 1 }} />
        <Skeleton width={46} height={11} borderRadius={5} phase={0.04} />
      </View>

      <View style={styles.swipeDeckFrame}>
        <View style={styles.swipeCardBody}>
          {variant === 'team' ? (
            <>
              <View style={styles.actionsRow}>
                <Skeleton width={84} height={14} borderRadius={6} phase={0.04} />
                <Skeleton width={108} height={12} borderRadius={6} phase={0.08} />
              </View>
              <Skeleton width="48%" height={12} borderRadius={6} phase={0.1} style={{ marginTop: 8 }} />
              <Skeleton width="76%" height={24} borderRadius={8} phase={0.14} style={{ marginTop: 8 }} />
              <Skeleton width="38%" height={12} borderRadius={6} phase={0.18} style={{ marginTop: 6 }} />
              <Skeleton width="64%" height={15} borderRadius={6} phase={0.22} style={{ marginTop: 14 }} />
              <Skeleton width="95%" height={12} borderRadius={5} phase={0.26} style={{ marginTop: 8 }} />
              <Skeleton width="84%" height={12} borderRadius={5} phase={0.29} style={{ marginTop: 6 }} />
              <View style={styles.swipeInsetBox}>
                <Skeleton width={76} height={10} borderRadius={5} phase={0.33} />
                <Skeleton width="58%" height={16} borderRadius={6} phase={0.36} style={{ marginTop: 6 }} />
                <Skeleton width="88%" height={11} borderRadius={5} phase={0.39} style={{ marginTop: 6 }} />
              </View>
              <View style={styles.chipRow}>
                <Skeleton width={72} height={26} borderRadius={9} phase={0.43} />
                <Skeleton width={88} height={26} borderRadius={9} phase={0.46} />
                <Skeleton width={64} height={26} borderRadius={9} phase={0.49} />
              </View>
            </>
          ) : (
            <>
              <View style={styles.rowCenter}>
                <Skeleton width={44} height={44} borderRadius={22} phase={0.04} />
                <View style={styles.flexCopy}>
                  <Skeleton width="46%" height={14} borderRadius={6} phase={0.08} />
                  <Skeleton width="64%" height={11} borderRadius={5} phase={0.12} style={{ marginTop: 6 }} />
                </View>
                <Skeleton width={72} height={24} borderRadius={999} phase={0.15} />
              </View>

              {variant === 'problem' ? (
                <Skeleton width={116} height={22} borderRadius={7} phase={0.18} style={{ marginTop: 14 }} />
              ) : null}

              <Skeleton width="86%" height={22} borderRadius={7} phase={0.22} style={{ marginTop: 16 }} />
              <Skeleton width="96%" height={13} borderRadius={5} phase={0.26} style={{ marginTop: 10 }} />
              <Skeleton width="82%" height={13} borderRadius={5} phase={0.3} style={{ marginTop: 6 }} />

              {variant === 'idea' ? (
                <View style={styles.swipePitchRow}>
                  <View style={styles.swipePitchCol}>
                    <Skeleton width={64} height={10} borderRadius={5} phase={0.34} />
                    <Skeleton width="92%" height={11} borderRadius={5} phase={0.37} style={{ marginTop: 8 }} />
                    <Skeleton width="76%" height={11} borderRadius={5} phase={0.4} style={{ marginTop: 6 }} />
                  </View>
                  <View style={styles.swipePitchCol}>
                    <Skeleton width={68} height={10} borderRadius={5} phase={0.36} />
                    <Skeleton width="90%" height={11} borderRadius={5} phase={0.39} style={{ marginTop: 8 }} />
                    <Skeleton width="72%" height={11} borderRadius={5} phase={0.42} style={{ marginTop: 6 }} />
                  </View>
                </View>
              ) : variant === 'service' || variant === 'talent' ? (
                <View style={styles.swipeInsetBox}>
                  <Skeleton width={88} height={10} borderRadius={5} phase={0.34} />
                  <Skeleton width="68%" height={14} borderRadius={6} phase={0.38} style={{ marginTop: 7 }} />
                  <Skeleton width="88%" height={11} borderRadius={5} phase={0.42} style={{ marginTop: 6 }} />
                </View>
              ) : null}

              <View style={styles.chipRow}>
                <Skeleton width={74} height={26} borderRadius={999} phase={0.45} />
                <Skeleton width={62} height={26} borderRadius={999} phase={0.48} />
                <Skeleton width={86} height={26} borderRadius={999} phase={0.51} />
              </View>

              {variant === 'idea' ? (
                <View style={[styles.actionsRow, styles.swipeFooterBorder]}>
                  <Skeleton width={132} height={28} borderRadius={999} phase={0.54} />
                  <Skeleton width={88} height={32} borderRadius={8} phase={0.58} />
                </View>
              ) : variant === 'service' ? (
                <View style={styles.swipeMetaRow}>
                  <Skeleton width={68} height={30} borderRadius={7} phase={0.54} />
                  <Skeleton width={82} height={30} borderRadius={7} phase={0.57} />
                  <Skeleton width={60} height={30} borderRadius={7} phase={0.6} />
                </View>
              ) : null}
            </>
          )}
        </View>
      </View>

      <View style={[styles.swipeDockRow, styles.swipeDockCenter]}>
        <Skeleton width={82} height={42} borderRadius={10} phase={0.62} />
        <Skeleton width={104} height={42} borderRadius={10} phase={0.66} />
        <Skeleton width={108} height={42} borderRadius={10} phase={0.7} />
      </View>
    </SkeletonGroup>
  );
}

/** Compact boxed card skeleton (Services, Proposals, Submissions, Problem owner cards). */
export function CardSkeleton({ count = 1, maxWidth }: { count?: number; maxWidth?: number }) {
  return (
    <SkeletonGroup accessibilityLabel="Loading cards" style={[styles.stackGap, maxWidth ? { maxWidth, alignSelf: 'center' } : null]}>
      {Array.from({ length: count }, (_, idx) => {
        const p = idx * 0.25;
        return (
          <View key={idx} style={styles.card}>
            <View style={styles.rowCenter}>
              <Skeleton width={40} height={40} borderRadius={12} phase={p} />
              <View style={styles.flexCopy}>
                <Skeleton width="62%" height={14} phase={p + 0.04} />
                <Skeleton width="42%" height={10} phase={p + 0.08} style={{ marginTop: 6 }} />
              </View>
              <Skeleton width={52} height={22} borderRadius={8} phase={p + 0.1} />
            </View>
            <Skeleton width="90%" height={12} phase={p + 0.14} style={{ marginTop: 12 }} />
            <Skeleton width="66%" height={12} phase={p + 0.18} style={{ marginTop: 6 }} />
            <View style={styles.chipRow}>
              <Skeleton width={68} height={22} borderRadius={11} phase={p + 0.22} />
              <Skeleton width={56} height={22} borderRadius={11} phase={p + 0.25} />
            </View>
          </View>
        );
      })}
    </SkeletonGroup>
  );
}

/**
 * Compact headerless text-card skeleton (~104px high) for My Problems, My Offers,
 * and Toolkit Submissions lists that do not show user avatars.
 */
export function CompactCardSkeleton({ count = 3, maxWidth = 760 }: { count?: number; maxWidth?: number }) {
  return (
    <SkeletonGroup accessibilityLabel="Loading items" style={[styles.stackGap, maxWidth ? { maxWidth, alignSelf: 'center' } : null]}>
      {Array.from({ length: count }, (_, idx) => {
        const p = idx * 0.2;
        return (
          <View key={idx} style={styles.compactCard}>
            <View style={styles.actionsRow}>
              <Skeleton width={idx % 2 === 0 ? '62%' : '54%'} height={16} borderRadius={6} phase={p} />
              <Skeleton width={64} height={20} borderRadius={7} phase={p + 0.04} />
            </View>
            <Skeleton width="86%" height={11} borderRadius={5} phase={p + 0.08} style={{ marginTop: 9 }} />
            <Skeleton width="42%" height={11} borderRadius={5} phase={p + 0.12} style={{ marginTop: 8 }} />
          </View>
        );
      })}
    </SkeletonGroup>
  );
}

/**
 * Profile Portfolio / Experience card skeleton without circular user avatars
 * (~148px height, surface card with badge/title, detail lines, and subtle footer).
 */
export function SectionCardSkeleton({ count = 3, maxWidth = 940 }: { count?: number; maxWidth?: number }) {
  return (
    <SkeletonGroup accessibilityLabel="Loading profile sections" style={[styles.stackGap, maxWidth ? { maxWidth, alignSelf: 'center' } : null]}>
      {Array.from({ length: count }, (_, idx) => {
        const p = idx * 0.22;
        return (
          <View key={idx} style={styles.sectionCard}>
            <View style={styles.actionsRow}>
              <Skeleton width={idx === 0 ? 118 : 96} height={24} borderRadius={12} phase={p} />
              <Skeleton width={46} height={14} borderRadius={5} phase={p + 0.04} />
            </View>
            <Skeleton width={idx % 2 === 0 ? '66%' : '54%'} height={17} borderRadius={6} phase={p + 0.08} style={{ marginTop: 10 }} />
            <Skeleton width="44%" height={12} borderRadius={5} phase={p + 0.12} style={{ marginTop: 6 }} />
            <Skeleton width="92%" height={11} borderRadius={5} phase={p + 0.16} style={{ marginTop: 10 }} />
            <Skeleton width="70%" height={11} borderRadius={5} phase={p + 0.19} style={{ marginTop: 6 }} />
          </View>
        );
      })}
    </SkeletonGroup>
  );
}

/** Feed / Activity / Team / Room item card skeleton with bottom action row. */
export function FeedCardSkeleton({ count = 3, maxWidth }: { count?: number; maxWidth?: number }) {
  return (
    <SkeletonGroup accessibilityLabel="Loading items" style={[styles.stackGap, maxWidth ? { maxWidth, alignSelf: 'center' } : null]}>
      {Array.from({ length: count }, (_, idx) => {
        const p = idx * 0.28;
        return (
          <View key={idx} style={styles.card}>
            <View style={styles.rowCenter}>
              <Skeleton width={40} height={40} borderRadius={20} phase={p} />
              <View style={styles.flexCopy}>
                <Skeleton width="44%" height={12} phase={p + 0.04} />
                <Skeleton width="62%" height={9} phase={p + 0.08} style={{ marginTop: 6 }} />
              </View>
              <Skeleton width={56} height={22} borderRadius={7} phase={p + 0.11} />
            </View>
            <Skeleton width="76%" height={15} phase={p + 0.15} style={{ marginTop: 12 }} />
            <Skeleton width="94%" height={11} phase={p + 0.19} style={{ marginTop: 8 }} />
            <Skeleton width="70%" height={11} phase={p + 0.23} style={{ marginTop: 6 }} />
            <View style={styles.feedFooter}>
              <Skeleton width={38} height={14} borderRadius={7} phase={p + 0.26} />
              <Skeleton width={38} height={14} borderRadius={7} phase={p + 0.29} />
              <Skeleton width={44} height={14} borderRadius={7} phase={p + 0.32} />
            </View>
          </View>
        );
      })}
    </SkeletonGroup>
  );
}

/** Compact list row skeleton for Chats, Notifications, Connections, Search, Records, Pickers. */
export function ListRowSkeleton({
  count = 5,
  avatarSize = 44,
  avatarRadius,
  showAvatar = true,
  lines = 2,
  showTrailing = true,
  trailingWidth = 38,
  trailingHeight = 11,
  trailingRadius = 5,
  padded = false,
  maxWidth,
}: {
  count?: number;
  avatarSize?: number;
  avatarRadius?: number;
  showAvatar?: boolean;
  lines?: 1 | 2 | 3;
  showTrailing?: boolean;
  trailingWidth?: number;
  trailingHeight?: number;
  trailingRadius?: number;
  padded?: boolean;
  maxWidth?: number;
}) {
  return (
    <SkeletonGroup
      accessibilityLabel="Loading list"
      style={[
        styles.listWrap,
        padded && styles.paddedList,
        maxWidth ? { maxWidth, alignSelf: 'center' } : null,
      ]}
    >
      {Array.from({ length: count }, (_, idx) => {
        const p = idx * 0.16;
        return (
          <View key={idx} style={styles.listRow}>
            {showAvatar ? (
              <Skeleton width={avatarSize} height={avatarSize} borderRadius={avatarRadius ?? avatarSize / 2} phase={p} />
            ) : null}
            <View style={styles.flexCopy}>
              <Skeleton width={idx % 2 === 0 ? '48%' : '58%'} height={13} phase={p + 0.04} />
              {lines >= 2 ? <Skeleton width={idx % 2 === 0 ? '78%' : '66%'} height={10} phase={p + 0.08} style={{ marginTop: 7 }} /> : null}
              {lines === 3 ? <Skeleton width="32%" height={9} phase={p + 0.12} style={{ marginTop: 6 }} /> : null}
            </View>
            {showTrailing ? <Skeleton width={trailingWidth} height={trailingHeight} borderRadius={trailingRadius} phase={p + 0.1} /> : null}
          </View>
        );
      })}
    </SkeletonGroup>
  );
}

/** Toolkit AI Tools & Discounts card skeleton (~120px height matching AiToolCard & DiscountCard). */
export function ToolCardSkeleton({ count = 4, showStats = true }: { count?: number; showStats?: boolean }) {
  return (
    <SkeletonGroup accessibilityLabel="Loading tools" style={styles.stackGap}>
      {Array.from({ length: count }, (_, idx) => {
        const p = idx * 0.22;
        return (
          <View key={idx} style={styles.toolCard}>
            <Skeleton width={42} height={42} borderRadius={12} phase={p} />
            <View style={styles.flexCopy}>
              <Skeleton width="46%" height={15} phase={p + 0.04} />
              <Skeleton width="36%" height={10} phase={p + 0.07} style={{ marginTop: 6 }} />
              <Skeleton width="92%" height={11} phase={p + 0.1} style={{ marginTop: 8 }} />
              <Skeleton width="72%" height={11} phase={p + 0.13} style={{ marginTop: 5 }} />
              {showStats ? (
                <View style={styles.toolStatsRow}>
                  <Skeleton width={58} height={11} borderRadius={5} phase={p + 0.16} />
                  <Skeleton width={62} height={11} borderRadius={5} phase={p + 0.19} />
                </View>
              ) : null}
            </View>
          </View>
        );
      })}
    </SkeletonGroup>
  );
}

/** Detail page skeleton (Post, Idea, Service, Study Resource, Team Opening, Tool). */
export function DetailPageSkeleton({ showImage = false, showHeader = true }: { showImage?: boolean; showHeader?: boolean }) {
  return (
    <SkeletonGroup accessibilityLabel="Loading details" style={styles.detailWrap}>
      {showHeader ? (
        <View style={styles.detailHeader}>
          <Skeleton width={38} height={38} borderRadius={11} phase={0} />
          <Skeleton width={110} height={16} borderRadius={6} phase={0.04} />
          <Skeleton width={38} height={38} borderRadius={11} phase={0.08} />
        </View>
      ) : null}
      <View style={styles.card}>
        <View style={styles.rowCenter}>
          <Skeleton width={44} height={44} borderRadius={22} phase={0.06} />
          <View style={styles.flexCopy}>
            <Skeleton width="44%" height={13} phase={0.1} />
            <Skeleton width="62%" height={10} phase={0.14} style={{ marginTop: 7 }} />
          </View>
          <Skeleton width={68} height={24} borderRadius={8} phase={0.18} />
        </View>
        <Skeleton width="84%" height={20} phase={0.22} style={{ marginTop: 18 }} />
        <Skeleton width="96%" height={12} phase={0.26} style={{ marginTop: 14 }} />
        <Skeleton width="90%" height={12} phase={0.3} style={{ marginTop: 8 }} />
        <Skeleton width="72%" height={12} phase={0.34} style={{ marginTop: 8 }} />
        {showImage ? <Skeleton width="100%" height={180} borderRadius={12} phase={0.38} style={{ marginTop: 16 }} /> : null}
        <View style={styles.chipRow}>
          <Skeleton width={76} height={26} borderRadius={13} phase={0.42} />
          <Skeleton width={88} height={26} borderRadius={13} phase={0.46} />
          <Skeleton width={64} height={26} borderRadius={13} phase={0.5} />
        </View>
      </View>
      <View style={styles.card}>
        <Skeleton width="42%" height={14} phase={0.54} />
        <Skeleton width="92%" height={11} phase={0.58} style={{ marginTop: 12 }} />
        <Skeleton width="78%" height={11} phase={0.62} style={{ marginTop: 8 }} />
      </View>
    </SkeletonGroup>
  );
}

/** Reader / Document preview detail skeleton tailored for ResourceDetailScreen. */
export function ReaderDetailSkeleton() {
  return (
    <SkeletonGroup accessibilityLabel="Loading PDF document" style={styles.readerWrap}>
      <Skeleton width="100%" height={420} borderRadius={16} phase={0} style={{ flex: 1, minHeight: 320 }} />
      <View style={styles.readerFooter}>
        <Skeleton width={104} height={38} borderRadius={10} phase={0.12} />
        <Skeleton width={128} height={38} borderRadius={10} phase={0.18} />
      </View>
    </SkeletonGroup>
  );
}

/** Public / Student profile page skeleton matched to ProfileScreen / PublicProfileScreen geometry. */
export function ProfilePageSkeleton() {
  return (
    <SkeletonGroup accessibilityLabel="Loading profile" style={styles.detailWrap}>
      <View style={styles.card}>
        <View style={styles.rowCenter}>
          <Skeleton width={62} height={62} borderRadius={31} phase={0} />
          <View style={styles.flexCopy}>
            <Skeleton width="54%" height={18} phase={0.05} />
            <Skeleton width="72%" height={11} phase={0.1} style={{ marginTop: 7 }} />
            <Skeleton width="44%" height={10} phase={0.15} style={{ marginTop: 5 }} />
          </View>
        </View>
        <View style={[styles.actionsRow, { marginTop: 14, paddingVertical: 10, borderTopWidth: 1, borderBottomWidth: 1, borderColor: Colors.divider }]}>
          <Skeleton width="28%" height={30} borderRadius={8} phase={0.2} />
          <Skeleton width="28%" height={30} borderRadius={8} phase={0.24} />
          <Skeleton width="28%" height={30} borderRadius={8} phase={0.28} />
        </View>
        <Skeleton width="90%" height={11} phase={0.32} style={{ marginTop: 12 }} />
        <Skeleton width="64%" height={11} phase={0.36} style={{ marginTop: 6 }} />
        <View style={[styles.actionsRow, { marginTop: 14 }]}>
          <Skeleton width="48%" height={42} borderRadius={11} phase={0.4} />
          <Skeleton width="48%" height={42} borderRadius={11} phase={0.44} />
        </View>
      </View>
      <SectionCardSkeleton count={2} maxWidth={760} />
    </SkeletonGroup>
  );
}

/** Chat conversation / room bubble skeleton. */
export function ChatThreadSkeleton({ count = 6 }: { count?: number }) {
  return (
    <SkeletonGroup accessibilityLabel="Loading messages" style={styles.chatWrap}>
      {Array.from({ length: count }, (_, idx) => {
        const right = idx % 2 === 1;
        const p = idx * 0.14;
        const width: DimensionValue = idx % 3 === 0 ? '68%' : idx % 3 === 1 ? '54%' : '76%';
        return (
          <View key={idx} style={[styles.chatBubbleRow, right ? styles.chatRight : styles.chatLeft]}>
            {!right ? <Skeleton width={28} height={28} borderRadius={14} phase={p} /> : null}
            <Skeleton width={width} height={idx % 3 === 2 ? 54 : 40} borderRadius={16} phase={p + 0.05} />
          </View>
        );
      })}
    </SkeletonGroup>
  );
}

/** Comment / solution / review thread skeleton. */
export function CommentThreadSkeleton({ count = 3 }: { count?: number }) {
  return (
    <SkeletonGroup accessibilityLabel="Loading comments" style={styles.commentWrap}>
      {Array.from({ length: count }, (_, idx) => {
        const p = idx * 0.22;
        return (
          <View key={idx} style={styles.commentRow}>
            <Skeleton width={32} height={32} borderRadius={16} phase={p} />
            <View style={styles.flexCopy}>
              <Skeleton width="38%" height={11} phase={p + 0.05} />
              <Skeleton width="92%" height={10} phase={p + 0.1} style={{ marginTop: 7 }} />
              <Skeleton width="62%" height={10} phase={p + 0.15} style={{ marginTop: 5 }} />
            </View>
          </View>
        );
      })}
    </SkeletonGroup>
  );
}

/** Poll options loading skeleton. */
export function PollOptionsSkeleton({ count = 3 }: { count?: number }) {
  return (
    <SkeletonGroup accessibilityLabel="Loading poll options" style={styles.pollWrap}>
      {Array.from({ length: count }, (_, idx) => (
        <Skeleton key={idx} width="100%" height={42} borderRadius={10} phase={idx * 0.18} />
      ))}
    </SkeletonGroup>
  );
}

/** Form / Settings / Submission editor skeleton. */
export function FormSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <SkeletonGroup accessibilityLabel="Loading form" style={styles.detailWrap}>
      {Array.from({ length: rows }, (_, idx) => {
        const p = idx * 0.18;
        return (
          <View key={idx} style={styles.formField}>
            <Skeleton width="34%" height={11} phase={p} />
            <Skeleton width="100%" height={idx === 1 ? 84 : 46} borderRadius={10} phase={p + 0.06} />
          </View>
        );
      })}
      <Skeleton width="100%" height={48} borderRadius={12} phase={0.7} style={{ marginTop: 8 }} />
    </SkeletonGroup>
  );
}

/** Responsive GitHub portfolio analytics skeleton matching ProfileStatsTab grid. */
export function AnalyticsSkeleton() {
  const { width } = useWindowDimensions();
  const wide = width >= 760;
  return (
    <SkeletonGroup accessibilityLabel="Loading GitHub analytics" style={styles.stackGap}>
      <View style={styles.sectionCard}>
        <View style={styles.rowCenter}>
          <Skeleton width={40} height={40} borderRadius={12} phase={0} />
          <View style={styles.flexCopy}>
            <Skeleton width="42%" height={14} phase={0.05} />
            <Skeleton width="58%" height={10} phase={0.1} style={{ marginTop: 6 }} />
          </View>
        </View>
      </View>
      <View style={styles.sectionCard}>
        <Skeleton width="40%" height={14} phase={0.15} />
        <View style={styles.gridRow}>
          <Skeleton width={wide ? '23.5%' : '48%'} height={68} borderRadius={12} phase={0.2} />
          <Skeleton width={wide ? '23.5%' : '48%'} height={68} borderRadius={12} phase={0.24} />
          {wide ? (
            <>
              <Skeleton width="23.5%" height={68} borderRadius={12} phase={0.28} />
              <Skeleton width="23.5%" height={68} borderRadius={12} phase={0.32} />
            </>
          ) : null}
        </View>
        {!wide ? (
          <View style={[styles.gridRow, { marginTop: 10 }]}>
            <Skeleton width="48%" height={68} borderRadius={12} phase={0.28} />
            <Skeleton width="48%" height={68} borderRadius={12} phase={0.32} />
          </View>
        ) : null}
      </View>
      <View style={styles.sectionCard}>
        <Skeleton width="36%" height={13} phase={0.36} />
        <Skeleton width="100%" height={12} borderRadius={6} phase={0.4} style={{ marginTop: 12 }} />
        <View style={[styles.actionsRow, { marginTop: 12 }]}>
          <Skeleton width="28%" height={12} borderRadius={6} phase={0.44} />
          <Skeleton width="24%" height={12} borderRadius={6} phase={0.47} />
          <Skeleton width="22%" height={12} borderRadius={6} phase={0.5} />
        </View>
      </View>
    </SkeletonGroup>
  );
}

const styles = StyleSheet.create({
  skeleton: {
    backgroundColor: Colors.skeleton,
  },
  stackGap: {
    width: '100%',
    gap: 12,
  },
  studyFeedStack: {
    width: '100%',
    alignItems: 'center',
  },
  studyLibraryRow: {
    width: '100%',
    maxWidth: 816,
    minHeight: 76,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Colors.border,
  },
  studyLibraryActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 24,
    paddingHorizontal: 12,
  },
  studyStack: {
    width: '100%',
  },
  studyCard: {
    width: '100%',
    padding: 12,
    marginBottom: 9,
    borderWidth: 1,
    borderColor: Colors.cardBorder,
    borderRadius: BorderRadius.lg,
    backgroundColor: Colors.card,
  },
  studyTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  studyOpenArea: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 11,
  },
  studyPillsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 5,
    marginTop: 7,
  },
  studyTrailing: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingRight: 6,
  },
  swipeShell: {
    flex: 1,
    minHeight: 0,
    width: '100%',
    maxWidth: 760,
    alignSelf: 'center',
  },
  swipeProgressRow: {
    minHeight: 24,
    marginBottom: 4,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 2,
  },
  swipeDeckFrame: {
    flex: 1,
    minHeight: 0,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: Colors.cardBorder,
    backgroundColor: Colors.card,
    paddingTop: 18,
    paddingBottom: 16,
    paddingHorizontal: 22,
  },
  swipeCardBody: {
    flex: 1,
    minHeight: 0,
  },
  swipeContentBody: { width: '100%', gap: 12, padding: 20 },
  swipePitchRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 14,
  },
  swipePitchCol: {
    flex: 1,
    padding: 13,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surfaceElevated,
  },
  swipeInsetBox: {
    marginTop: 14,
    padding: 13,
    borderRadius: 13,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surfaceElevated,
  },
  swipeFooterBorder: {
    marginTop: 'auto',
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
  },
  swipeMetaRow: {
    flexDirection: 'row',
    gap: 14,
    marginTop: 'auto',
    paddingTop: 12,
  },
  swipeDockRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexShrink: 0,
    marginTop: 10,
  },
  swipeDockCenter: {
    justifyContent: 'center',
  },
  card: {
    width: '100%',
    backgroundColor: Colors.card,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    borderColor: Colors.cardBorder,
    padding: 16,
  },
  compactCard: {
    width: '100%',
    backgroundColor: Colors.card,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: 16,
  },
  sectionCard: {
    width: '100%',
    backgroundColor: Colors.surface,
    borderRadius: 15,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: 16,
  },
  feedFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 20,
    marginTop: 14,
    paddingTop: 4,
  },
  rowCenter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  flexCopy: {
    flex: 1,
    minWidth: 0,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 14,
  },
  actionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  listWrap: {
    width: '100%',
  },
  paddedList: {
    paddingHorizontal: 16,
  },
  listRow: {
    minHeight: 68,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Colors.divider,
  },
  toolCard: {
    minHeight: 112,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    padding: 15,
    borderWidth: 1,
    borderColor: Colors.cardBorder,
    borderRadius: BorderRadius.lg,
    backgroundColor: Colors.card,
  },
  toolStatsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    marginTop: 10,
  },
  detailWrap: {
    width: '100%',
    maxWidth: 760,
    alignSelf: 'center',
    padding: 16,
    gap: 14,
  },
  detailHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  readerWrap: {
    flex: 1,
    width: '100%',
    maxWidth: 880,
    alignSelf: 'center',
    padding: 16,
    gap: 12,
  },
  readerFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingTop: 4,
  },
  chatWrap: {
    width: '100%',
    maxWidth: 760,
    alignSelf: 'center',
    paddingHorizontal: 16,
    paddingVertical: 16,
    gap: 12,
  },
  chatBubbleRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 8,
  },
  chatLeft: {
    justifyContent: 'flex-start',
  },
  chatRight: {
    justifyContent: 'flex-end',
  },
  commentWrap: {
    width: '100%',
    gap: 12,
    paddingVertical: 6,
  },
  commentRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    padding: 12,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
  },
  pollWrap: {
    gap: 7,
    marginTop: 4,
  },
  formField: {
    gap: 8,
  },
  gridRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 12,
  },
});
