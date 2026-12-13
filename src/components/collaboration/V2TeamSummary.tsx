import React from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { Colors } from '../../constants/theme';
import { useV2Team } from '../../hooks/v2/useV2Team';
import { V2_COLLABORATION } from '../../services/v2/collaboration/v2CollaborationFlags';

export function V2TeamSummary() {
  const state = useV2Team(V2_COLLABORATION);
  if (!V2_COLLABORATION) return null;
  return <View style={{ marginBottom: 12, padding: 14, borderRadius: 16, backgroundColor: Colors.surface, borderColor: Colors.border, borderWidth: 1, gap: 6 }}>
    <Text style={{ color: Colors.textPrimary, fontWeight: '700', fontSize: 15 }}>V2 teams</Text>
    {state.loading ? <ActivityIndicator color={Colors.primary} /> : state.error ? <Text accessibilityRole="alert" style={{ color: Colors.textSecondary }}>{state.error}</Text> : <>
      <Text style={{ color: Colors.textSecondary }}>Owned teams: {state.owned.length}</Text>
      <Text style={{ color: Colors.textSecondary }}>Joined teams: {state.memberships.length}</Text>
      <Text style={{ color: Colors.textMuted, fontSize: 12 }}>Membership rows are limited to your account by database policy. V2 team administration is not enabled.</Text>
    </>}
  </View>;
}
