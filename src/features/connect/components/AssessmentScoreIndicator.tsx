import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { Ionicons } from '@expo/vector-icons';
import { BorderRadius, Colors, Typography } from '@/constants/theme';
import { skillAssessmentScoreApi, type SkillAssessmentScore } from '@/features/connect/services/skillAssessmentScoreApi';

type Props = { profileAuthUserId: string };
type LoadState = { profileAuthUserId: string; status: 'loading' | 'ready' | 'error'; data: SkillAssessmentScore | null };

function ScoreRing({ score, size = 28 }: { score: number | null; size?: number }) {
  const stroke = 3;
  const radius = (size - stroke * 2) / 2;
  const circumference = 2 * Math.PI * radius;
  const progress = score == null ? 0 : Math.max(0, Math.min(100, score));
  return <Svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} accessibilityLabel={score == null ? 'Test score not assessed' : `Test score ${score} out of 100`}>
    <Circle cx={size / 2} cy={size / 2} r={radius} stroke={Colors.border} strokeWidth={stroke} fill="none"/>
    <Circle cx={size / 2} cy={size / 2} r={radius} stroke={progress >= 70 ? Colors.primary : progress ? Colors.warning : Colors.border} strokeWidth={stroke} strokeLinecap="round" strokeDasharray={`${circumference} ${circumference}`} strokeDashoffset={circumference * (1 - progress / 100)} transform={`rotate(-90 ${size / 2} ${size / 2})`} fill="none"/>
  </Svg>;
}

export function AssessmentScoreIndicator({ profileAuthUserId }: Props) {
  const [state, setState] = useState<LoadState>({ profileAuthUserId: '', status: 'loading', data: null });
  const [open, setOpen] = useState(false);
  const [retryCount, setRetryCount] = useState(0);

  useEffect(() => {
    let active = true;
    void skillAssessmentScoreApi.get(profileAuthUserId, retryCount > 0)
      .then((data) => { if (active) setState({ profileAuthUserId, status: 'ready', data }); })
      .catch(() => { if (active) setState({ profileAuthUserId, status: 'error', data: null }); });
    return () => { active = false; };
  }, [profileAuthUserId, retryCount]);

  const current = state.profileAuthUserId === profileAuthUserId ? state : { profileAuthUserId, status: 'loading' as const, data: null };
  const score = current.data?.score ?? null;
  const label = current.status === 'loading'
    ? 'Loading test score'
    : current.status === 'error'
      ? 'Test score unavailable'
      : score == null
        ? 'Not Assessed'
        : `Test Score · ${score}`;

  return <>
    <Pressable accessibilityRole="button" accessibilityLabel={`${label}. Open assessment details.`} onPress={() => setOpen(true)} style={styles.trigger}>
      <View style={styles.ring}>{current.status === 'loading' ? <ActivityIndicator size="small" color={Colors.primary}/> : <><ScoreRing score={score}/>{score != null ? <Text style={styles.ringScore}>{score}</Text> : null}</>}</View>
      <Text numberOfLines={1} style={styles.label}>{label}</Text>
      <Ionicons name="chevron-forward" size={15} color={Colors.textMuted}/>
    </Pressable>

    <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
      <View style={styles.scrim}><View style={styles.modal}>
        <View style={styles.modalHead}><View><Text style={styles.modalTitle}>Test Score</Text><Text style={styles.muted}>Based on the latest published skill assessment</Text></View><Pressable accessibilityRole="button" accessibilityLabel="Close test score details" onPress={() => setOpen(false)} style={styles.close}><Ionicons name="close" size={22} color={Colors.textPrimary}/></Pressable></View>
        <ScrollView contentContainerStyle={styles.modalBody}>
          {current.status === 'loading' ? <View style={styles.loading}><ActivityIndicator color={Colors.primary}/><Text style={styles.muted}>Loading assessment result…</Text></View> : current.status === 'error' ? <View style={styles.notice}><Text style={styles.noticeText}>Test score is unavailable right now.</Text><Pressable accessibilityRole="button" onPress={() => setRetryCount((value) => value + 1)}><Text style={styles.action}>Retry</Text></Pressable></View> : score == null ? <Text style={styles.muted}>Not Assessed</Text> : <View style={styles.result}><ScoreRing score={score} size={56}/><View><Text style={styles.score}>{score} / 100</Text><Text style={styles.muted}>{current.data?.domainName || 'Skill assessment'}</Text>{current.data?.completedAt ? <Text style={styles.muted}>Completed {new Date(current.data.completedAt).toLocaleDateString()}</Text> : null}</View></View>}
        </ScrollView>
      </View></View>
    </Modal>
  </>;
}

const styles = StyleSheet.create({
  trigger: { minHeight: 34, alignSelf: 'flex-start', maxWidth: '100%', flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 8, paddingVertical: 4, borderWidth: 1, borderColor: Colors.cardBorder, backgroundColor: Colors.surface, borderRadius: BorderRadius.md },
  ring: { width: 28, height: 28, alignItems: 'center', justifyContent: 'center' },
  ringScore: { position: 'absolute', color: Colors.textPrimary, fontSize: 8, fontWeight: Typography.bold },
  label: { flexShrink: 1, color: Colors.textPrimary, fontSize: 10, fontWeight: Typography.semiBold },
  scrim: { flex: 1, justifyContent: 'center', padding: 14, backgroundColor: Colors.overlay },
  modal: { width: '100%', maxWidth: 560, maxHeight: '88%', alignSelf: 'center', overflow: 'hidden', borderRadius: 18, backgroundColor: Colors.surfaceElevated, borderWidth: 1, borderColor: Colors.cardBorder },
  modalHead: { minHeight: 62, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, paddingHorizontal: 16, borderBottomWidth: 1, borderBottomColor: Colors.border },
  modalTitle: { color: Colors.textPrimary, fontSize: 16, fontWeight: Typography.bold },
  close: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  modalBody: { gap: 14, padding: 16, paddingBottom: 24 },
  loading: { minHeight: 90, alignItems: 'center', justifyContent: 'center', gap: 8 },
  muted: { color: Colors.textMuted, fontSize: 10, lineHeight: 15 },
  result: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 64 },
  score: { color: Colors.textPrimary, fontSize: 20, fontWeight: Typography.bold, fontVariant: ['tabular-nums'] },
  notice: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  noticeText: { flex: 1, color: Colors.textSecondary, fontSize: 12 },
  action: { color: Colors.primary, fontSize: 12, fontWeight: Typography.semiBold },
});
