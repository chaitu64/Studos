export const Colors = {
  // Pure black and rich red: true-black surfaces, neutral grays (no blue or brown tint), garnet-crimson accent. Flat, no glow.
  background: '#050505',
  surface: '#0B0B0B',
  surfaceElevated: '#171717',
  surfaceHighlight: '#1F1F1F',
  surfaceSubtle: '#020202',
  card: '#101010',
  cardBorder: 'rgba(255, 255, 255, 0.10)',
  cardBorderHover: 'rgba(255, 255, 255, 0.22)',

  white: '#FFFFFF',
  black: '#050505',
  textOnWhite: '#050505',

  // Rich garnet red: ~3:1 as an icon on black, ~6.6:1 under white text.
  primary: '#B8141F',
  primaryHover: '#9A1019',
  primarySubtle: 'rgba(184, 20, 31, 0.16)',
  primaryBorder: 'rgba(184, 20, 31, 0.45)',
  primaryGlow: 'rgba(184, 20, 31, 0.14)',

  // Secondary accents: muted (names kept for existing call sites)
  accentCyan: '#A7B4BA',
  accentCyanSubtle: '#161A1C',
  accentPurple: '#B3A8C4',
  accentPurpleSubtle: '#1A171E',
  accentGreen: '#7FB08F',
  accentGreenSubtle: '#131C16',
  accentAmber: '#C9A56A',
  accentAmberSubtle: '#1F1910',

  // Typography: white on black, neutral grays
  textPrimary: '#FFFFFF',
  textSecondary: '#E8E8E8',
  textMuted: '#A6A6A6',
  textSubtle: '#858585',
  textDisabled: '#4D4D4D',
  textOnPrimary: '#FFFFFF',

  // Borders & Dividers
  border: 'rgba(255, 255, 255, 0.10)',
  borderLight: 'rgba(255, 255, 255, 0.20)',
  divider: 'rgba(255, 255, 255, 0.07)',

  // Status Colors
  success: '#7FB08F',
  successSubtle: '#131C16',
  warning: '#C9A56A',
  warningSubtle: '#1F1910',
  error: '#E07A7A',
  errorSubtle: 'rgba(224, 122, 122, 0.14)',
  info: '#9AAABB',
  infoSubtle: '#15181C',

  // Interactive Overlays
  overlay: 'rgba(0, 0, 0, 0.84)',
  skeleton: '#1A1A1A',
  skeletonHighlight: '#242424',
};

export const Spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
  huge: 40,
  screenPadding: 16,
};

export const Typography = {
  // Font sizes
  display: 34,
  title1: 28,
  title2: 23,
  title3: 18,
  headline: 16,
  body: 15,
  subhead: 14,
  footnote: 13,
  caption: 12,
  lineHeights: { body: 23, compact: 19, title: 31 },

  // Weights: names now match their values, so "bold" headings are actually bold.
  heavy: '800' as const,
  bold: '700' as const,
  semiBold: '600' as const,
  medium: '500' as const,
  regular: '400' as const,
};

// Named text roles (system font). Spread into a style: `title: { ...TextStyles.title2, color: ... }`.
export const TextStyles = {
  display: { fontSize: 30, lineHeight: 36, fontWeight: Typography.heavy, letterSpacing: -0.6 },
  title1: { fontSize: 24, lineHeight: 30, fontWeight: Typography.bold, letterSpacing: -0.4 },
  title2: { fontSize: 20, lineHeight: 26, fontWeight: Typography.bold, letterSpacing: -0.3 },
  title3: { fontSize: 17, lineHeight: 23, fontWeight: Typography.semiBold, letterSpacing: -0.1 },
  body: { fontSize: 15, lineHeight: 22, fontWeight: Typography.regular },
  bodyStrong: { fontSize: 15, lineHeight: 22, fontWeight: Typography.semiBold },
  label: { fontSize: 13, lineHeight: 18, fontWeight: Typography.semiBold },
  caption: { fontSize: 12, lineHeight: 16, fontWeight: Typography.medium },
  overline: { fontSize: 11, lineHeight: 14, fontWeight: Typography.bold, letterSpacing: 1.4, textTransform: 'uppercase' as const },
} as const;

export const BorderRadius = {
  xs: 6,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  full: 9999,
};

export const Shadows = {
  subtle: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.18,
    shadowRadius: 8,
    elevation: 2,
  },
  card: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.2,
    shadowRadius: 12,
    elevation: 3,
  },
  primaryGlow: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 6,
    elevation: 2,
  },
};
