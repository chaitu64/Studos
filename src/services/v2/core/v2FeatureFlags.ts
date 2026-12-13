/** V2 read selection is environment controlled and defaults off. Diagnostics stay development-only. */
export const v2FeatureFlags = Object.freeze({
  V2_HOME_FEED: process.env.EXPO_PUBLIC_V2_HOME_FEED === 'true',
  V2_ACADEMIC_RESOURCES: process.env.EXPO_PUBLIC_V2_ACADEMIC_RESOURCES === 'true',
  V2_IDEA_HUB: process.env.EXPO_PUBLIC_V2_IDEA_HUB === 'true',
  V2_SWIPE: process.env.EXPO_PUBLIC_V2_SWIPE === 'true',
  V2_INTERACTIONS: process.env.EXPO_PUBLIC_V2_INTERACTIONS === 'true',
  V2_PROFILE: process.env.EXPO_PUBLIC_V2_PROFILE === 'true',
  V2_TOOLKIT: process.env.EXPO_PUBLIC_V2_TOOLKIT === 'true',
  V2_DIAGNOSTICS: __DEV__ && process.env.EXPO_PUBLIC_V2_DIAGNOSTICS === 'true',
} as const);

export type V2FeatureFlag = keyof typeof v2FeatureFlags;

export function isV2Enabled(flag: V2FeatureFlag): boolean {
  return v2FeatureFlags[flag];
}
