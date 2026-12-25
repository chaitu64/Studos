import { Platform, type ViewProps } from 'react-native';

type WebDialogRole = Extract<NonNullable<ViewProps['role']>, 'dialog' | 'alertdialog'>;

/**
 * Keep ARIA dialog semantics on the web without forwarding web-only roles to
 * native RCTViews. Native Modal already isolates its presentation from the
 * background on Android; iOS uses accessibilityViewIsModal on the dialog view.
 */
export function getModalAccessibilityProps(
  webRole: WebDialogRole = 'dialog',
): Pick<ViewProps, 'role' | 'aria-modal' | 'accessibilityViewIsModal'> {
  if (Platform.OS === 'web') {
    return { role: webRole, 'aria-modal': true };
  }

  if (Platform.OS === 'ios') {
    return { accessibilityViewIsModal: true };
  }

  return {};
}
