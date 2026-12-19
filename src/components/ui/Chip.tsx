import React from 'react';
import { Text, StyleSheet, ViewStyle, TextStyle } from 'react-native';
import { Colors, BorderRadius, Typography } from '../../constants/theme';
import { ScalePressable } from '../motion/MotionPrimitives';

interface ChipProps {
  label: string;
  selected?: boolean;
  onPress?: () => void;
  icon?: React.ReactNode;
  style?: ViewStyle;
  textStyle?: TextStyle;
  count?: number;
  accessibilityLabel?: string;
}

export const Chip: React.FC<ChipProps> = ({
  label,
  selected = false,
  onPress,
  icon,
  style,
  textStyle,
  count,
  accessibilityLabel,
}) => {
  const handlePress = () => {
    if (onPress) onPress();
  };

  return (
    <ScalePressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel || `${label}${typeof count === 'number' ? `, ${count}` : ''}`}
      accessibilityState={{ selected, disabled: !onPress }}
      disabled={!onPress}
      onPress={handlePress}
      pressedScale={0.95}
      style={[
        styles.chip,
        selected ? styles.chipSelected : styles.chipUnselected,
        style,
      ]}
    >
      {icon ? <>{icon}</> : null}
      <Text
        style={[
          styles.text,
          selected ? styles.textSelected : styles.textUnselected,
          icon ? { marginLeft: 6 } : undefined,
          textStyle,
        ]}
      >
        {label}
      </Text>
      {typeof count === 'number' ? (
        <Text
          style={[
            styles.countText,
            selected ? styles.countSelected : styles.countUnselected,
          ]}
        >
          {count}
        </Text>
      ) : null}
    </ScalePressable>
  );
};

const styles = StyleSheet.create({
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 36,
    paddingVertical: 6,
    paddingHorizontal: 14,
    borderRadius: BorderRadius.full,
    marginRight: 8,
    borderWidth: 1,
  },
  chipUnselected: {
    backgroundColor: Colors.surface,
    borderColor: Colors.border,
  },
  chipSelected: {
    backgroundColor: Colors.white,
    borderColor: Colors.white,
  },
  text: {
    fontSize: Typography.caption,
    fontWeight: Typography.medium,
  },
  textUnselected: {
    color: Colors.textSecondary,
  },
  textSelected: {
    color: Colors.textOnWhite,
    fontWeight: Typography.bold,
  },
  countText: {
    fontSize: Typography.caption,
    marginLeft: 6,
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: BorderRadius.full,
    overflow: 'hidden',
  },
  countUnselected: {
    backgroundColor: Colors.surfaceHighlight,
    color: Colors.textMuted,
  },
  countSelected: {
    backgroundColor: 'rgba(0, 0, 0, 0.14)',
    color: Colors.textOnWhite,
    fontWeight: Typography.bold,
  },
});
