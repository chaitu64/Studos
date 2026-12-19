import { appAlert } from '@/utils/appAlert';

type ConfirmDestructiveActionOptions = {
  title: string;
  message: string;
  confirmLabel?: string;
  onConfirm: () => void;
};

export function confirmDestructiveAction({ title, message, confirmLabel = 'Delete', onConfirm }: ConfirmDestructiveActionOptions) {
  appAlert(title, message, [
    { text: 'Cancel', style: 'cancel' },
    { text: confirmLabel, style: 'destructive', onPress: onConfirm },
  ]);
}

export function showActionError(title: string, message: string) {
  appAlert(title, message);
}
