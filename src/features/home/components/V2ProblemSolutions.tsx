import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Colors, Typography } from '@/constants/theme';
import { CommentThreadSkeleton } from '@/components/ui/Skeleton';
import { useAuth } from '@/context/AuthContext';
import { isV2Enabled } from '@/services/v2/core/v2FeatureFlags';
import { v2InteractionRepository, type V2ProblemSolution } from '@/services/v2/interactions/v2InteractionRepository';
import { appAlert } from '@/utils/appAlert';

export function V2ProblemSolutions({ problemId, ownerId, acceptedSolutionId, resolutionStatus }: { problemId: string; ownerId: string; acceptedSolutionId?: string | null; resolutionStatus: string }) {
  const { session } = useAuth();
  const [rows, setRows] = useState<V2ProblemSolution[]>([]);
  const [accepted, setAccepted] = useState(acceptedSolutionId || null);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const canWrite = isV2Enabled('V2_INTERACTIONS') && resolutionStatus === 'open';
  const isOwner = session?.user.id === ownerId;
  const load = useCallback(async () => {
    setLoading(true); setError('');
    try { setRows(await v2InteractionRepository.problemSolutions(problemId)); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Solutions could not be loaded.'); }
    finally { setLoading(false); }
  }, [problemId]);
  useEffect(() => { void Promise.resolve().then(load); }, [load]);

  const submit = async () => {
    if (!canWrite || !body.trim() || busy) return;
    setBusy(true); setError('');
    try {
      await v2InteractionRepository.submitProblemSolution(problemId, body.trim(), title.trim() || undefined);
      setTitle(''); setBody(''); await load();
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Solution could not be submitted.'); }
    finally { setBusy(false); }
  };
  const accept = async (solution: V2ProblemSolution) => {
    if (!isOwner || !canWrite || busy) return;
    setBusy(true); setError('');
    try { await v2InteractionRepository.acceptProblemSolution(problemId, solution.id); setAccepted(solution.id); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Solution could not be accepted.'); }
    finally { setBusy(false); }
  };

  return <View style={styles.container}>
    <Text accessibilityRole="header" style={styles.heading}>Solutions</Text>
    {loading ? <CommentThreadSkeleton count={2} /> : rows.length ? rows.map((row) => <View key={row.id} style={styles.solution}>
      {row.title ? <Text style={styles.title}>{row.title}</Text> : null}
      <Text selectable style={styles.body}>{row.body}</Text>
      {accepted === row.id ? <Text style={styles.accepted}>Accepted solution</Text> : isOwner && resolutionStatus === 'open' ? <Pressable accessibilityRole="button" accessibilityState={{ disabled: busy || !canWrite }} disabled={busy || !canWrite} onPress={() => appAlert('Accept this solution?', 'This marks the problem as solved.', [{ text: 'Cancel', style: 'cancel' }, { text: 'Accept', onPress: () => void accept(row) }])}><Text style={styles.action}>Accept solution</Text></Pressable> : null}
    </View>) : <Text style={styles.empty}>No solutions yet.</Text>}
    {canWrite ? <View style={styles.form}>{isOwner ? <Text style={styles.note}>Problem owners can accept a solution. Solution acceptance remains separately permission guarded.</Text> : null}<TextInput accessibilityLabel="Solution title" value={title} onChangeText={setTitle} maxLength={200} placeholder="Title (optional)" placeholderTextColor={Colors.textMuted} style={styles.input}/><TextInput accessibilityLabel="Write a solution" value={body} onChangeText={setBody} multiline maxLength={10000} placeholder="Share a possible solution…" placeholderTextColor={Colors.textMuted} style={[styles.input, styles.bodyInput]}/><Pressable accessibilityRole="button" accessibilityState={{ disabled: busy || !body.trim() }} disabled={busy || !body.trim()} onPress={() => void submit()} style={styles.submit}><Text style={styles.submitText}>{busy ? 'Submitting…' : 'Submit solution'}</Text></Pressable></View> : null}
    {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
  </View>;
}

const styles = StyleSheet.create({
  container: { marginTop: 20, gap: 12 }, heading: { color: Colors.textPrimary, fontSize: 16, fontWeight: Typography.bold },
  solution: { paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: Colors.divider, gap: 7 }, title: { color: Colors.textPrimary, fontSize: 14, fontWeight: Typography.semiBold }, body: { color: Colors.textSecondary, fontSize: 14, lineHeight: 21 }, accepted: { color: Colors.primary, fontSize: 12, fontWeight: Typography.semiBold }, action: { color: Colors.primary, fontSize: 12, fontWeight: Typography.semiBold, paddingVertical: 7 }, empty: { color: Colors.textMuted, fontSize: 13 }, form: { gap: 8, paddingTop: 8 }, note: { color: Colors.textMuted, fontSize: 11, lineHeight: 16 }, input: { minHeight: 42, paddingHorizontal: 12, paddingVertical: 9, borderWidth: 1, borderColor: Colors.border, borderRadius: 12, color: Colors.textPrimary, fontSize: 13 }, bodyInput: { minHeight: 96, textAlignVertical: 'top' }, submit: { alignSelf: 'flex-start', minHeight: 38, justifyContent: 'center', paddingHorizontal: 14, borderRadius: 10, backgroundColor: Colors.primary }, submitText: { color: Colors.textOnPrimary, fontSize: 12, fontWeight: Typography.semiBold }, error: { color: Colors.error, fontSize: 12 },
});
