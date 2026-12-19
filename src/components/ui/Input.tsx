import React from 'react';
import {
  View,
  TextInput,
  Text,
  StyleSheet,
  TextInputProps,
  StyleProp,
  ViewStyle,
  TextStyle,
} from 'react-native';
import { Colors, BorderRadius, Typography } from '../../constants/theme';

export interface InputProps extends TextInputProps {
  label?: string;
  error?: string;
  helperText?: string;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
  containerStyle?: ViewStyle;
  inputWrapperStyle?: StyleProp<ViewStyle>;
  inputStyle?: TextStyle;
}

export const Input: React.FC<InputProps> = ({
  label,
  error,
  helperText,
  leftIcon,
  rightIcon,
  containerStyle,
  inputWrapperStyle,
  inputStyle,
  style,
  onFocus,
  onBlur,
  ...rest
}) => {
  const [focused, setFocused] = React.useState(false);
  return (
    <View style={[styles.container, containerStyle]}>
      {label ? <Text style={styles.label}>{label}</Text> : null}
      <View
        style={[
          styles.inputWrapper,
          rest.multiline ? styles.multilineWrapper : undefined,
          inputWrapperStyle,
          focused && styles.inputFocused,
          error ? styles.inputError : undefined,
        ]}
      >
        {leftIcon ? <View style={styles.iconLeft}>{leftIcon}</View> : null}
        <TextInput
          accessibilityLabel={rest.accessibilityLabel || label}
          accessibilityHint={rest.accessibilityHint || helperText}
          placeholderTextColor={Colors.textSubtle}
          {...rest}
          onFocus={(event) => { setFocused(true); onFocus?.(event); }}
          onBlur={(event) => { setFocused(false); onBlur?.(event); }}
          style={[styles.input, rest.multiline && styles.multilineInput, inputStyle, style]}
        />
        {rightIcon ? <View style={styles.iconRight}>{rightIcon}</View> : null}
      </View>
      {error ? (
        <Text accessibilityRole="alert" style={styles.errorText}>{error}</Text>
      ) : helperText ? (
        <Text style={styles.helperText}>{helperText}</Text>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    marginBottom: 16,
  },
  label: {
    fontSize: Typography.subhead,
    fontWeight: Typography.medium,
    color: Colors.textSecondary,
    marginBottom: 6,
  },
  inputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: BorderRadius.md,
    paddingHorizontal: 14,
    minHeight: 50,
  },
  multilineWrapper: {
    alignItems: 'flex-start',
    paddingVertical: 10,
    minHeight: 94,
  },
  inputError: { borderColor: Colors.error, borderBottomColor: Colors.error },
  inputFocused: { borderColor: Colors.primary, borderBottomColor: Colors.primary, backgroundColor: Colors.surfaceElevated },
  input: {
    flex: 1,
    color: Colors.textPrimary,
    fontSize: Typography.body,
    paddingVertical: 8,
    outlineStyle: 'none' as TextStyle['outlineStyle'],
  },
  multilineInput: { width: '100%', textAlignVertical: 'top' },
  iconLeft: {
    marginRight: 8,
  },
  iconRight: {
    marginLeft: 8,
  },
  errorText: {
    color: Colors.error,
    fontSize: Typography.caption,
    marginTop: 4,
  },
  helperText: {
    color: Colors.textSubtle,
    fontSize: Typography.caption,
    marginTop: 4,
  },
});
