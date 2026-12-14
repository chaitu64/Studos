/**
 * V2 is the production read path. An explicit `false` is retained as a
 * short-lived local rollback switch while the remaining V1 compatibility
 * readers are migrated and historical records are normalized.
 * Diagnostics stay development-only and opt-in.
 */
const v2DefaultOn = (name: string) => process.env[`EXPO_PUBLIC_${name}`] !== 'false';

export const v2FeatureFlags = Object.freeze({
  V2_HOME_FEED: v2DefaultOn('V2_HOME_FEED'),
  V2_ACADEMIC_RESOURCES: v2DefaultOn('V2_ACADEMIC_RESOURCES'),
  V2_IDEA_HUB: v2DefaultOn('V2_IDEA_HUB'),
  V2_SWIPE: v2DefaultOn('V2_SWIPE'),
  V2_INTERACTIONS: v2DefaultOn('V2_INTERACTIONS'),
  V2_PROFILE: v2DefaultOn('V2_PROFILE'),
  V2_TOOLKIT: v2DefaultOn('V2_TOOLKIT'),
  V2_DIAGNOSTICS: __DEV__ && process.env.EXPO_PUBLIC_V2_DIAGNOSTICS === 'true',
} as const);

export type V2FeatureFlag = keyof typeof v2FeatureFlags;

export function isV2Enabled(flag: V2FeatureFlag): boolean {
  return v2FeatureFlags[flag];
}
