import { Alert, Platform, type AlertButton } from 'react-native';

export type AppAlertButton = {
  text?: string;
  onPress?: () => void;
  style?: 'default' | 'cancel' | 'destructive';
};

export type QueuedAlert = {
  id: number;
  title: string;
  message?: string;
  buttons: AppAlertButton[];
};

type Listener = (queue: QueuedAlert[]) => void;

let nextId = 1;
let queue: QueuedAlert[] = [];
const listeners = new Set<Listener>();

function emit() {
  const snapshot = [...queue];
  listeners.forEach((listener) => listener(snapshot));
}

export function subscribeAppAlerts(listener: Listener): () => void {
  listeners.add(listener);
  listener([...queue]);
  return () => {
    listeners.delete(listener);
  };
}

export function dismissAppAlert(id: number) {
  queue = queue.filter((item) => item.id !== id);
  emit();
}

/** Cross-platform replacement for React Native Alert.alert (which is a no-op on Web). */
export function appAlert(title: string, message?: string, buttons?: AppAlertButton[]) {
  if (Platform.OS !== 'web') {
    Alert.alert(title, message, buttons as AlertButton[] | undefined);
    return;
  }

  const normalizedButtons: AppAlertButton[] = buttons && buttons.length > 0
    ? buttons
    : [{ text: 'OK', style: 'default' }];

  queue = [
    ...queue,
    {
      id: nextId++,
      title,
      message,
      buttons: normalizedButtons,
    },
  ];
  emit();
}
