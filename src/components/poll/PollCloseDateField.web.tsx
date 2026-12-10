import React from 'react';
import type { CSSProperties, ChangeEvent } from 'react';
import { Colors, BorderRadius, Typography } from '../../constants/theme';

type Props = {
  value: string;
  onChange: (value: string) => void;
};

const inputStyle: CSSProperties = {
  boxSizing: 'border-box',
  width: '100%',
  minHeight: 46,
  padding: '10px 13px',
  border: `1px solid ${Colors.border}`,
  borderRadius: BorderRadius.md,
  backgroundColor: Colors.surface,
  color: Colors.textPrimary,
  fontSize: Typography.footnote,
  colorScheme: 'dark',
};

export function PollCloseDateField({ value, onChange }: Props) {
  const today = new Date();
  const minimumDate = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;

  return (
    <input
      aria-label="Close date"
      type="date"
      value={value}
      min={minimumDate}
      onChange={(event: ChangeEvent<HTMLInputElement>) => onChange(event.currentTarget.value)}
      style={inputStyle}
    />
  );
}
