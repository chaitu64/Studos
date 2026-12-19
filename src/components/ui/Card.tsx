import React from 'react';
import { View, StyleSheet, ViewStyle, StyleProp, TouchableOpacityProps } from 'react-native';
import { Colors, BorderRadius, Shadows } from '../../constants/theme';
import { ScalePressable } from '../motion/MotionPrimitives';

interface CardProps extends TouchableOpacityProps {
  children: React.ReactNode;
  variant?: 'default' | 'elevated' | 'interactive' | 'outline' | 'highlight';
  style?: StyleProp<ViewStyle>;
}

export const Card: React.FC<CardProps> = ({
  children,
  variant = 'default',
  style,
  onPress,
  ...rest
}) => {
  const getCardStyle = (): ViewStyle => {
    switch (variant) {
      case 'elevated':
        return {
          backgroundColor: Colors.surfaceElevated,
          borderColor: Colors.borderLight,
          ...Shadows.subtle,
        };
      case 'highlight':
        return {
          backgroundColor: Colors.card,
          borderColor: Colors.primaryBorder,
          ...Shadows.subtle,
        };
      case 'outline':
        return {
          backgroundColor: 'transparent',
          borderColor: Colors.border,
        };
      default:
        return {
          backgroundColor: Colors.card,
          borderColor: Colors.cardBorder,
        };
    }
  };

  if (onPress) {
    return (
      <ScalePressable
        onPress={onPress as any}
        pressedScale={0.992}
        pressedOpacity={0.92}
        hoverStyle={styles.hover}
        style={[styles.base, getCardStyle(), style]}
        {...(rest as any)}
      >
        {children}
      </ScalePressable>
    );
  }

  return <View style={[styles.base, getCardStyle(), style]}>{children}</View>;
};

const styles = StyleSheet.create({
  base: {
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    padding: 18,
  },
  hover: {
    borderColor: Colors.cardBorderHover,
    backgroundColor: Colors.surfaceElevated,
  },
});
