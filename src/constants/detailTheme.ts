import { Colors } from './theme';

// Detail screens share the main palette so the two can't drift apart.
export const DetailColors = {
  background: Colors.background,
  surface: Colors.surface,
  surfaceSecondary: Colors.surfaceElevated,
  surfaceElevated: Colors.surfaceHighlight,
  border: Colors.border,
  textPrimary: Colors.textPrimary,
  textSecondary: Colors.textSecondary,
  textMuted: Colors.textMuted,
  textSubtle: Colors.textSubtle,
  accent: Colors.primary,
  accentSubtle: Colors.primarySubtle,
  success: Colors.success,
  successSubtle: Colors.successSubtle,
  warning: Colors.warning,
  warningSubtle: Colors.warningSubtle,
  information: Colors.info,
  informationSubtle: Colors.infoSubtle,
  danger: Colors.error,
  dangerSubtle: Colors.errorSubtle,
} as const;
