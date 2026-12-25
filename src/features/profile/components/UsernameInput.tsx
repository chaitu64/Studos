import React, { useEffect, useState } from 'react';
import { Text, TextInput, View } from 'react-native';
import { Colors } from '@/constants/theme';
import { normalizeUsername, validateUsername } from '@/utils/username';
import { checkUsernameAvailability } from '@/services/shared/profiles/profileService';

type Props = { value: string; ownAuthId?: string; original?: string; onChange: (value: string) => void; accessibilityLabel?: string };

export function UsernameInput({ value, ownAuthId, original = '', onChange, accessibilityLabel = 'Username' }: Props) {
  const [availability, setAvailability] = useState<{ username: string; status: 'available' | 'taken' | 'unknown' }>({ username: '', status: 'unknown' });
  const normalized = normalizeUsername(value);
  const localError = validateUsername(normalized);
  useEffect(() => {
    let active = true;
    if (!normalized || localError || normalized === original) return () => { active = false; };
    const timer = setTimeout(() => {
      void checkUsernameAvailability(normalized, ownAuthId).then((available) => { if (active) setAvailability({ username: normalized, status: available ? 'available' : 'taken' }); }).catch(() => { if (active) setAvailability({ username: normalized, status: 'unknown' }); });
    }, 400);
    return () => { active = false; clearTimeout(timer); };
  }, [localError, normalized, original, ownAuthId]);
  const status = !normalized || localError || normalized === original ? 'idle' : availability.username === normalized ? availability.status : 'checking';
  const message = localError || (status === 'available' ? 'Username available' : status === 'taken' ? 'Username already taken' : status === 'checking' ? 'Checking availability…' : status === 'unknown' ? 'Availability could not be checked; save will verify it' : '3–30 characters · letters, numbers and underscores');
  const color = localError || status === 'taken' ? Colors.error : status === 'available' ? Colors.accentGreen : Colors.textMuted;
  return <View style={{ marginVertical: 5 }}>
    <Text style={{ color: Colors.textSecondary, fontSize: 12, marginBottom: 5 }}>{accessibilityLabel}</Text>
    <View style={{ minHeight: 44, flexDirection: 'row', alignItems: 'center', borderRadius: 10, borderWidth: 1, borderColor: localError || status === 'taken' ? Colors.error : Colors.border, backgroundColor: Colors.surfaceElevated, paddingHorizontal: 12 }}>
      <Text style={{ color: Colors.textMuted, fontSize: 14 }}>@</Text>
      <TextInput accessibilityLabel={accessibilityLabel} value={value} onChangeText={(next) => onChange(normalizeUsername(next).slice(0, 30))} placeholder="username" placeholderTextColor={Colors.textSubtle} autoCapitalize="none" autoCorrect={false} spellCheck={false} maxLength={30} style={{ flex: 1, color: Colors.textPrimary, paddingVertical: 10, paddingLeft: 3 }} />
    </View>
    <Text accessibilityLiveRegion="polite" style={{ color, fontSize: 11, marginTop: 4 }}>{message}</Text>
  </View>;
}
