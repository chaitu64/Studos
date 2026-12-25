import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { Ionicons } from '@expo/vector-icons';
import { BorderRadius, Colors, Typography } from '@/constants/theme';
import { trustScoreApi, type TrustScoreData } from '@/features/profile/services/trustScoreApi';

type Props = { profileAuthUserId: string; variant?: 'profile' | 'compact'; showPeerRating?: boolean };
type LoadState = { profileAuthUserId: string; status: 'loading' | 'ready' | 'error'; data: TrustScoreData | null; error?: string };

function ScoreRing({ score, size = 38 }: { score: number | null; size?: number }) {
  const stroke = size <= 30 ? 3 : 4;
  const radius = (size - stroke * 2) / 2;
  const circumference = 2 * Math.PI * radius;
  const progress = score == null ? 0 : Math.max(0, Math.min(100, score));
  return <Svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} accessibilityLabel={score == null ? 'Trust Score insufficient evidence' : `Trust Score ${score} out of 100`}>
    <Circle cx={size / 2} cy={size / 2} r={radius} stroke={Colors.border} strokeWidth={stroke} fill="none"/>
    <Circle cx={size / 2} cy={size / 2} r={radius} stroke={progress >= 70 ? Colors.primary : progress ? Colors.warning : Colors.border} strokeWidth={stroke} strokeLinecap="round" strokeDasharray={`${circumference} ${circumference}`} strokeDashoffset={circumference * (1 - progress / 100)} transform={`rotate(-90 ${size / 2} ${size / 2})`} fill="none"/>
  </Svg>;
}

function metric(value: number | null, suffix = '') { return value == null ? '—' : `${value}${suffix}`; }

export function TrustScore({ profileAuthUserId, variant = 'profile', showPeerRating = false }: Props) {
  const [state, setState] = useState<LoadState>({ profileAuthUserId: '', status: 'loading', data: null });
  const [open, setOpen] = useState(false);
  const [retryCount, setRetryCount] = useState(0);
  useEffect(() => {
    let active = true;
    const timer = setTimeout(() => {
      void trustScoreApi.get(profileAuthUserId, retryCount > 0).then((data) => {
        if (active) setState({ profileAuthUserId, status: 'ready', data });
      }).catch((cause: unknown) => {
        if (active) setState({ profileAuthUserId, status: 'error', data: null, error: cause instanceof Error ? cause.message : String(cause) });
      });
    }, 0);
    return () => { active = false; clearTimeout(timer); };
  }, [profileAuthUserId, retryCount]);

  const current = state.profileAuthUserId === profileAuthUserId ? state : { profileAuthUserId, status: 'loading' as const, data: null };
  const data = current.data;
  const score = data?.status === 'insufficient_evidence' ? null : data?.score ?? null;
  const rating = data?.average_peer_rating == null ? '—' : data.average_peer_rating.toFixed(1);
  const label = current.status === 'loading' ? 'Loading Trust Score' : current.status === 'error' ? 'Trust Score unavailable' : score == null ? 'Insufficient evidence' : `Trust Score ${score} out of 100`;

  return <>
    <Pressable accessibilityRole="button" accessibilityLabel={`${label}. Open Trust Score breakdown.`} accessibilityHint="Shows completed work, ratings, contributions, reliability, achievements, and collaborator feedback." onPress={() => setOpen(true)} style={[styles.trigger, variant === 'profile' ? styles.profileTrigger : styles.compactTrigger]}>
      <View style={styles.ring}>{current.status === 'loading' ? <ActivityIndicator size="small" color={Colors.primary}/> : <><ScoreRing score={score} size={variant === 'profile' ? 38 : 28}/>{score != null ? <Text style={[styles.ringScore, variant === 'compact' && styles.ringScoreCompact]}>{score}</Text> : null}</>}</View>
      {variant === 'profile' ? <View style={styles.profileCopy}><View style={styles.profileTitleRow}><Text style={styles.profileTitle}>Trust Score</Text>{data?.simulated ? <TestDataBadge/> : null}</View><Text style={score == null ? styles.muted : styles.scoreLabel}>{current.status === 'loading' ? 'Loading…' : current.status === 'error' ? 'Unavailable' : score == null ? 'Insufficient evidence' : `${score} / 100`}</Text><Text numberOfLines={1} style={styles.profileMeta}>{current.status === 'ready' && data ? `${data.completed_works} completed works · ${rating} peer rating · ${data.review_count} reviews` : 'StudOS collaboration summary'}</Text></View> : <View style={styles.compactCopy}><View style={styles.compactLabelRow}><Text style={styles.compactLabel}>{score == null ? current.status === 'error' ? 'Trust unavailable' : 'Insufficient evidence' : `Trust Score · ${score}`}</Text>{data?.simulated ? <TestDataBadge/> : null}</View>{showPeerRating && data ? <Text style={styles.compactMeta}>Peer {rating} · {data.review_count} reviews</Text> : null}</View>}
      <Ionicons name="chevron-forward" size={15} color={Colors.textMuted}/>
    </Pressable>

    <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
      <View style={styles.scrim}><View style={styles.modal}>
        <View style={styles.modalHead}><View><Text style={styles.modalTitle}>Trust Score</Text><Text style={styles.muted}>Based on verified StudOS collaboration records</Text></View><Pressable accessibilityRole="button" accessibilityLabel="Close Trust Score details" onPress={() => setOpen(false)} style={styles.close}><Ionicons name="close" size={22} color={Colors.textPrimary}/></Pressable></View>
        <ScrollView contentContainerStyle={styles.modalBody}>
          {current.status === 'loading' ? <View style={styles.loading}><ActivityIndicator color={Colors.primary}/><Text style={styles.muted}>Loading trust details…</Text></View> : current.status === 'error' ? <View style={styles.notice}><Text style={styles.noticeText}>{__DEV__ && current.error ? current.error : 'Trust information is unavailable right now.'}</Text><Pressable accessibilityRole="button" onPress={() => setRetryCount(value => value + 1)}><Text style={styles.action}>Retry</Text></Pressable></View> : data ? <>
            {data.simulated ? <View style={styles.simulatedBanner}><Ionicons name="information-circle-outline" size={16} color={Colors.warning}/><Text style={styles.simulatedText}>Demo score uses simulated data and is not based on verified activity.</Text></View> : null}
            <View style={styles.scoreOverview}><ScoreRing score={score} size={56}/><View><Text style={styles.overviewScore}>{score == null ? '— / 100' : `${score} / 100`}</Text><Text style={score == null ? styles.muted : styles.scoreLabel}>{score == null ? 'Insufficient evidence' : 'Trust Score'}</Text></View></View>
            {score == null ? <Text style={styles.muted}>More confirmed collaboration evidence is needed before a score can be shown.</Text> : null}
            <View style={styles.metricsGrid}><Metric label="Completed works" value={String(data.completed_works)}/><Metric label="Average peer rating" value={metric(data.average_peer_rating, ' / 5')}/><Metric label="Review count" value={String(data.review_count)}/></View>
            {data.components ? <View style={styles.section}><Text style={styles.sectionTitle}>Score signals</Text>{data.components.project_evidence_score != null ? <Breakdown label="Project evidence" points={data.components.project_evidence_score} max={100}/> : null}{data.components.peer_review_score != null ? <Breakdown label="Peer reviews" points={data.components.peer_review_score} max={100}/> : null}{data.components.reliability_score != null ? <Breakdown label="Reliability" points={data.components.reliability_score} max={100}/> : null}</View> : null}
            {data.confidence ? <Text style={styles.muted}>Evidence: {data.confidence.replaceAll('_', ' ')}</Text> : null}
          </> : null}
        </ScrollView>
      </View></View>
    </Modal>
  </>;
}

function TestDataBadge() {
  return <View style={styles.testDataBadge}><Text style={styles.testDataText}>Test data</Text></View>;
}

function Metric({ label, value }: { label: string; value: string }) {
  return <View style={styles.metric}><Text style={styles.metricValue}>{value}</Text><Text style={styles.metricLabel}>{label}</Text></View>;
}
function Breakdown({ label, points, max }: { label: string; points: number; max: number }) {
  return <View style={styles.breakdown}><Text style={styles.breakdownLabel}>{label}</Text><View style={styles.breakdownTrack}><View style={[styles.breakdownFill, { width: `${Math.max(0, Math.min(100, points / max * 100))}%` }]}/></View><Text style={styles.breakdownValue}>{points} / {max}</Text></View>;
}
const styles = StyleSheet.create({
  trigger: { flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderColor: Colors.cardBorder, backgroundColor: Colors.surface, borderRadius: BorderRadius.md },
  profileTrigger: { minHeight: 52, alignSelf: 'flex-start', maxWidth: '100%', paddingHorizontal: 9, paddingVertical: 6, marginTop: 4 },
  compactTrigger: { minHeight: 34, alignSelf: 'flex-start', maxWidth: '100%', paddingHorizontal: 8, paddingVertical: 4 },
  ring: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center' },
  ringScore: { position: 'absolute', color: Colors.textPrimary, fontSize: 10, fontWeight: Typography.bold }, ringScoreCompact: { fontSize: 8 },
  profileCopy: { flexShrink: 1, minWidth: 0, gap: 1 }, profileTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 5 }, profileTitle: { color: Colors.textSecondary, fontSize: 10, fontWeight: Typography.semiBold },
  scoreLabel: { color: Colors.primary, fontSize: 11, fontWeight: Typography.bold }, muted: { color: Colors.textMuted, fontSize: 10, lineHeight: 15 }, profileMeta: { color: Colors.textMuted, fontSize: 9, lineHeight: 13 },
  compactCopy: { flexShrink: 1, minWidth: 0, gap: 1 }, compactLabelRow: { flexDirection: 'row', alignItems: 'center', gap: 5 }, compactLabel: { flexShrink: 1, color: Colors.textPrimary, fontSize: 10, fontWeight: Typography.semiBold }, compactMeta: { color: Colors.textMuted, fontSize: 9 }, testDataBadge: { alignSelf: 'flex-start', paddingHorizontal: 5, paddingVertical: 2, borderRadius: 6, backgroundColor: Colors.warningSubtle }, testDataText: { color: Colors.warning, fontSize: 8, fontWeight: Typography.semiBold },
  scrim: { flex: 1, justifyContent: 'center', padding: 14, backgroundColor: Colors.overlay }, modal: { width: '100%', maxWidth: 560, maxHeight: '88%', alignSelf: 'center', overflow: 'hidden', borderRadius: 18, backgroundColor: Colors.surfaceElevated, borderWidth: 1, borderColor: Colors.cardBorder },
  modalHead: { minHeight: 62, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, paddingHorizontal: 16, borderBottomWidth: 1, borderBottomColor: Colors.border }, modalTitle: { color: Colors.textPrimary, fontSize: 16, fontWeight: Typography.bold }, close: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' }, modalBody: { gap: 14, padding: 16, paddingBottom: 24 }, loading: { minHeight: 90, alignItems: 'center', justifyContent: 'center', gap: 8 },
  scoreOverview: { flexDirection: 'row', alignItems: 'center', gap: 10 }, overviewScore: { color: Colors.textPrimary, fontSize: 20, fontWeight: Typography.bold, fontVariant: ['tabular-nums'] }, notice: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }, noticeText: { flex: 1, color: Colors.textSecondary, fontSize: 12 }, action: { color: Colors.primary, fontSize: 12, fontWeight: Typography.semiBold }, simulatedBanner: { flexDirection: 'row', alignItems: 'center', gap: 5, padding: 8, backgroundColor: Colors.warningSubtle, borderRadius: 8 }, simulatedText: { color: Colors.warning, fontSize: 10, fontWeight: Typography.semiBold },
  metricsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 }, metric: { flexGrow: 1, flexBasis: '30%', minWidth: 105, padding: 9, gap: 2, borderRadius: 10, borderWidth: 1, borderColor: Colors.cardBorder, backgroundColor: Colors.surface }, metricValue: { color: Colors.textPrimary, fontSize: 13, fontWeight: Typography.bold }, metricLabel: { color: Colors.textMuted, fontSize: 9 },
  section: { gap: 8 }, sectionTitle: { color: Colors.textPrimary, fontSize: 12, fontWeight: Typography.semiBold }, breakdown: { minHeight: 22, flexDirection: 'row', alignItems: 'center', gap: 7 }, breakdownLabel: { width: 112, color: Colors.textSecondary, fontSize: 9 }, breakdownTrack: { flex: 1, height: 5, overflow: 'hidden', borderRadius: 5, backgroundColor: Colors.border }, breakdownFill: { height: 5, borderRadius: 5, backgroundColor: Colors.primary }, breakdownValue: { width: 40, textAlign: 'right', color: Colors.textMuted, fontSize: 9, fontVariant: ['tabular-nums'] },
  historyRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, paddingVertical: 4 }, historyDot: { width: 7, height: 7, marginTop: 5, borderRadius: 5, backgroundColor: Colors.primary }, historyCopy: { flex: 1, minWidth: 0, gap: 1 }, historyTitle: { color: Colors.textPrimary, fontSize: 11, fontWeight: Typography.medium }, feedback: { gap: 5, padding: 10, borderWidth: 1, borderColor: Colors.cardBorder, borderRadius: 10, backgroundColor: Colors.surface }, feedbackHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }, feedbackRating: { color: Colors.primary, fontSize: 11, fontWeight: Typography.bold }, feedbackReliability: { color: Colors.textSecondary, fontSize: 10 }, feedbackText: { color: Colors.textPrimary, fontSize: 11, lineHeight: 16 }, feedbackByline: { color: Colors.textMuted, fontSize: 9 },
});
