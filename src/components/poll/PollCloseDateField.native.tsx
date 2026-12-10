import React, { useState } from 'react';
import { DateTimePickerAndroid, default as DateTimePicker } from '@react-native-community/datetimepicker';
import { Ionicons } from '@expo/vector-icons';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { BorderRadius, Colors, Spacing, Typography } from '../../constants/theme';
import { formatLocalDateInput, localStartOfToday, parseLocalDateInput } from './pollComposerUtils';

type Props = {
  value: string;
  onChange: (value: string) => void;
};

export function PollCloseDateField({ value, onChange }: Props) {
  const [pickerVisible, setPickerVisible] = useState(false);
  const selectedDate = parseLocalDateInput(value);
  const minimumDate = localStartOfToday();

  const openPicker = () => {
    if (Platform.OS === 'android') {
      DateTimePickerAndroid.open({
        value: selectedDate,
        mode: 'date',
        display: 'default',
        minimumDate,
        onValueChange: (_event, date) => {
          if (date) onChange(formatLocalDateInput(date));
        },
      });
      return;
    }
    setPickerVisible(true);
  };

  return (
    <View style={styles.container}>
      <View style={styles.row}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={value ? `Close date: ${value}` : 'Choose close date'}
          onPress={openPicker}
          style={({ pressed }) => [styles.dateButton, pressed && styles.pressed]}
        >
          <Ionicons name="calendar-outline" size={17} color={Colors.textSecondary} />
          <Text style={[styles.dateText, !value && styles.placeholder]}>{value || 'Add close date'}</Text>
          <Ionicons name="chevron-down" size={15} color={Colors.textMuted} />
        </Pressable>
        {value ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Clear close date"
            onPress={() => onChange('')}
            style={styles.clearButton}
          >
            <Ionicons name="close" size={17} color={Colors.textSecondary} />
          </Pressable>
        ) : null}
      </View>
      {Platform.OS === 'ios' && pickerVisible ? (
        <DateTimePicker
          value={selectedDate}
          mode="date"
          display="compact"
          minimumDate={minimumDate}
          onValueChange={(_event, date) => {
            if (date) {
              onChange(formatLocalDateInput(date));
              setPickerVisible(false);
            }
          }}
          onDismiss={() => setPickerVisible(false)}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: Spacing.xs },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  dateButton: {
    flex: 1,
    minHeight: 46,
    paddingHorizontal: 13,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: BorderRadius.md,
    backgroundColor: Colors.surface,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
  },
  dateText: { flex: 1, color: Colors.textPrimary, fontSize: Typography.footnote },
  placeholder: { color: Colors.textMuted },
  clearButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.8 },
});
