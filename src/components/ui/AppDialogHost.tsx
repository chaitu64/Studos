import React, { useEffect, useState } from 'react';
import { Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { BorderRadius, Colors, Typography } from '@/constants/theme';
import {
  dismissAppAlert,
  subscribeAppAlerts,
  type AppAlertButton,
  type QueuedAlert,
} from '@/utils/appAlert';
import { getModalAccessibilityProps } from '@/utils/modalAccessibility';

/**
 * Renders queued in-app dialogs on Web where react-native-web's Alert.alert is a no-op.
 * Styled strictly in the Pitch Obsidian / Crisp White / Bold Crimson system palette.
 */
export function AppDialogHost() {
  const [queue, setQueue] = useState<QueuedAlert[]>([]);

  useEffect(() => subscribeAppAlerts(setQueue), []);

  const current = queue[0] ?? null;

  useEffect(() => {
    if (!current || Platform.OS !== 'web' || typeof window === 'undefined') return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      const cancelBtn = current.buttons.find((btn) => btn.style === 'cancel');
      dismissAppAlert(current.id);
      cancelBtn?.onPress?.();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [current]);

  if (Platform.OS !== 'web' || !current) return null;

  const choose = (button: AppAlertButton) => {
    dismissAppAlert(current.id);
    try {
      button.onPress?.();
    } catch (cause) {
      if (__DEV__) console.error('[AppDialogHost] Alert callback error', cause);
    }
  };

  const dismissViaBackdrop = () => {
    const cancelBtn = current.buttons.find((btn) => btn.style === 'cancel');
    if (cancelBtn) {
      choose(cancelBtn);
      return;
    }
    if (current.buttons.length === 1) {
      choose(current.buttons[0]);
      return;
    }
    dismissAppAlert(current.id);
  };

  const stackVertically = current.buttons.length > 2;

  return (
    <Modal
      visible
      transparent
      animationType="fade"
      onRequestClose={dismissViaBackdrop}
    >
      <View style={styles.scrim}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Dismiss dialog"
          style={StyleSheet.absoluteFill}
          onPress={dismissViaBackdrop}
        />
        <View
          {...getModalAccessibilityProps('alertdialog')}
          style={styles.card}
        >
          <View style={styles.accentBar} />
          <View style={styles.body}>
            <Text style={styles.title}>{current.title}</Text>
            {current.message ? <Text style={styles.message}>{current.message}</Text> : null}
          </View>
          <View style={[styles.actions, stackVertically ? styles.actionsStacked : styles.actionsRow]}>
            {current.buttons.map((button, index) => {
              const isDestructive = button.style === 'destructive';
              const isCancel = button.style === 'cancel';
              const isSinglePrimary = !isDestructive && !isCancel && index === current.buttons.length - 1;
              return (
                <Pressable
                  key={`${button.text || 'ok'}-${index}`}
                  accessibilityRole="button"
                  onPress={() => choose(button)}
                  style={(state) => {
                    const hovered = 'hovered' in state ? Boolean((state as { hovered?: boolean }).hovered) : false;
                    return [
                      styles.button,
                      !stackVertically && styles.buttonFlex,
                      isDestructive
                        ? styles.buttonDestructive
                        : isCancel
                          ? styles.buttonCancel
                          : isSinglePrimary
                            ? styles.buttonPrimary
                            : styles.buttonSecondary,
                      hovered && (isSinglePrimary ? styles.primaryHover : styles.buttonHover),
                      state.pressed && styles.buttonPressed,
                    ];
                  }}
                >
                  <Text
                    style={[
                      styles.buttonText,
                      isDestructive
                        ? styles.textDestructive
                        : isCancel
                          ? styles.textCancel
                          : isSinglePrimary
                            ? styles.textPrimary
                            : styles.textSecondary,
                    ]}
                  >
                    {button.text || 'OK'}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  scrim: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
    backgroundColor: Colors.overlay,
    zIndex: 999,
  },
  card: {
    width: '100%',
    maxWidth: 400,
    borderRadius: BorderRadius.xl,
    backgroundColor: Colors.card,
    borderWidth: 1,
    borderColor: Colors.borderLight,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 18 },
    shadowOpacity: 0.65,
    shadowRadius: 32,
  },
  accentBar: {
    height: 3,
    width: '100%',
    backgroundColor: Colors.primary,
  },
  body: {
    paddingHorizontal: 20,
    paddingTop: 18,
    paddingBottom: 16,
    gap: 8,
  },
  title: {
    color: Colors.textPrimary,
    fontSize: 17,
    lineHeight: 23,
    fontWeight: Typography.bold,
  },
  message: {
    color: Colors.textSecondary,
    fontSize: 13.5,
    lineHeight: 20,
  },
  actions: {
    paddingHorizontal: 16,
    paddingBottom: 16,
    gap: 8,
  },
  actionsRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
  },
  actionsStacked: {
    flexDirection: 'column',
  },
  button: {
    minHeight: 42,
    borderRadius: BorderRadius.md,
    paddingHorizontal: 14,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    cursor: 'pointer' as any,
  },
  buttonFlex: {
    flex: 1,
  },
  buttonPrimary: {
    backgroundColor: Colors.white,
    borderColor: Colors.white,
  },
  buttonSecondary: {
    backgroundColor: Colors.surfaceElevated,
    borderColor: Colors.borderLight,
  },
  buttonCancel: {
    backgroundColor: Colors.surface,
    borderColor: Colors.border,
  },
  buttonDestructive: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primaryBorder,
  },
  buttonHover: {
    opacity: 0.9,
  },
  primaryHover: {
    backgroundColor: Colors.textSecondary,
  },
  buttonPressed: {
    transform: [{ scale: 0.97 }],
  },
  buttonText: {
    fontSize: 13,
    fontWeight: Typography.bold,
  },
  textPrimary: {
    color: Colors.textOnWhite,
  },
  textSecondary: {
    color: Colors.textPrimary,
  },
  textCancel: {
    color: Colors.textSecondary,
    fontWeight: Typography.semiBold,
  },
  textDestructive: {
    color: Colors.textOnPrimary,
  },
});
