import React from 'react';
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  TextStyle,
  TouchableOpacityProps,
  ViewStyle,
} from 'react-native';
import { BorderRadius, Colors, Typography } from '../../constants/theme';
import { ScalePressable } from '../motion/MotionPrimitives';

interface ButtonProps extends TouchableOpacityProps {
  title: string;
  variant?: 'primary' | 'white' | 'secondary' | 'outline' | 'ghost' | 'danger';
  size?: 'sm' | 'md' | 'lg';
  loading?: boolean;
  icon?: React.ReactNode;
  iconPosition?: 'left' | 'right';
  style?: ViewStyle;
  textStyle?: TextStyle;
}

export const Button: React.FC<ButtonProps> = ({
  title,
  variant = 'primary',
  size = 'md',
  loading = false,
  icon,
  iconPosition = 'left',
  style,
  textStyle,
  disabled,
  onPress,
  ...rest
}) => {
  const handlePress = (e: any) => {
    if (disabled || loading) return;
    if (onPress) onPress(e);
  };

  const getContainerStyle = (): ViewStyle => {
    const base: ViewStyle = styles.base;
    let sizeStyle: ViewStyle = styles.sizeMd;
    if (size === 'sm') sizeStyle = styles.sizeSm;
    if (size === 'lg') sizeStyle = styles.sizeLg;

    let variantStyle: ViewStyle = styles.primary;
    if (variant === 'white') variantStyle = styles.white;
    if (variant === 'secondary') variantStyle = styles.secondary;
    if (variant === 'outline') variantStyle = styles.outline;
    if (variant === 'ghost') variantStyle = styles.ghost;
    if (variant === 'danger') variantStyle = styles.danger;

    const disabledStyle: ViewStyle = disabled ? styles.disabled : {};

    return { ...base, ...sizeStyle, ...variantStyle, ...disabledStyle, ...style };
  };

  const getTextStyle = (): TextStyle => {
    let sizeText: TextStyle = styles.textMd;
    if (size === 'sm') sizeText = styles.textSm;
    if (size === 'lg') sizeText = styles.textLg;

    let variantText: TextStyle = styles.textPrimary;
    if (variant === 'white') variantText = styles.textWhite;
    if (variant === 'secondary') variantText = styles.textSecondary;
    if (variant === 'outline') variantText = styles.textOutline;
    if (variant === 'ghost') variantText = styles.textGhost;
    if (variant === 'danger') variantText = styles.textDanger;

    return { ...sizeText, ...variantText, ...textStyle };
  };

  const spinnerColor = variant === 'white'
    ? Colors.textOnWhite
    : variant === 'primary' || variant === 'danger'
      ? Colors.textOnPrimary
      : Colors.primary;

  return (
    <ScalePressable
      accessibilityRole="button"
      accessibilityState={{ disabled: Boolean(disabled || loading) }}
      style={getContainerStyle()}
      onPress={handlePress}
      disabled={Boolean(disabled || loading)}
      pressedScale={0.975}
      {...(rest as any)}
    >
      {loading ? (
        <ActivityIndicator size="small" color={spinnerColor} />
      ) : (
        <>
          {icon && iconPosition === 'left' ? <>{icon}</> : null}
          <Text
            style={[
              getTextStyle(),
              icon && iconPosition === 'left' ? { marginLeft: 8 } : undefined,
              icon && iconPosition === 'right' ? { marginRight: 8 } : undefined,
            ]}
          >
            {title}
          </Text>
          {icon && iconPosition === 'right' ? <>{icon}</> : null}
        </>
      )}
    </ScalePressable>
  );
};

const styles = StyleSheet.create({
  base: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: BorderRadius.md,
  },
  sizeSm: {
    minHeight: 44,
    paddingVertical: 10,
    paddingHorizontal: 14,
  },
  sizeMd: {
    minHeight: 48,
    paddingVertical: 12,
    paddingHorizontal: 18,
  },
  sizeLg: {
    minHeight: 52,
    paddingVertical: 14,
    paddingHorizontal: 24,
  },
  primary: {
    backgroundColor: Colors.primary,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
  },
  white: {
    backgroundColor: Colors.white,
    borderWidth: 1,
    borderColor: Colors.white,
  },
  secondary: {
    backgroundColor: Colors.surfaceElevated,
    borderWidth: 1,
    borderColor: Colors.borderLight,
  },
  outline: {
    backgroundColor: 'transparent',
    borderWidth: 1,
    borderColor: Colors.borderLight,
  },
  ghost: {
    backgroundColor: 'transparent',
  },
  danger: {
    backgroundColor: Colors.error,
  },
  disabled: {
    opacity: 0.5,
    shadowOpacity: 0,
    elevation: 0,
  },
  textSm: {
    fontSize: Typography.subhead,
    fontWeight: Typography.semiBold,
  },
  textMd: {
    fontSize: Typography.body,
    fontWeight: Typography.semiBold,
  },
  textLg: {
    fontSize: Typography.headline,
    fontWeight: Typography.bold,
  },
  textPrimary: {
    color: Colors.textOnPrimary,
  },
  textWhite: {
    color: Colors.textOnWhite,
  },
  textSecondary: {
    color: Colors.textPrimary,
  },
  textOutline: {
    color: Colors.textPrimary,
  },
  textGhost: {
    color: Colors.textSecondary,
  },
  textDanger: {
    color: Colors.textOnPrimary,
  },
});
