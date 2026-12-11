import React, { useEffect, useState } from 'react';
import { ActivityIndicator, GestureResponderEvent, Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { Colors, BorderRadius, Typography } from '../../constants/theme';
import { DetailColors } from '../../constants/detailTheme';
import { pollService, type CommunityPoll } from '../../services/pollService';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';

export function CommunityPollCard({ pollId, duplicateDescription, onInteraction, variant = 'feed' }: { pollId: string; duplicateDescription?: string; onInteraction?: (event: GestureResponderEvent) => void; variant?: 'feed' | 'detail' }) {
  const isDetail = variant === 'detail';
  const [poll, setPoll] = useState<CommunityPoll | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [retryKey, setRetryKey] = useState(0);
  useEffect(() => {
    let active = true;
    pollService.get(pollId).then((result) => { if (active) setPoll(result); })
      .catch((cause) => { if (active) setError(cause instanceof Error ? cause.message : 'Poll results could not be loaded.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [pollId, retryKey]);
  const vote = async (optionId: string) => {
    if (busy || !poll || poll.closed || poll.has_voted) return;
    setBusy(true);
    try { setPoll(await pollService.vote(pollId, optionId)); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Your vote could not be saved.'); }
    finally { setBusy(false); }
  };
  if (loading) return <View style={[styles.state, isDetail && styles.detailState]}><ActivityIndicator size="small" color={isDetail ? DetailColors.accent : Colors.primary}/></View>;
  if (error && !poll) return <View style={[styles.state, isDetail && styles.detailState]}><Text accessibilityRole="alert" style={[styles.error, isDetail && styles.detailError]}>Poll could not be loaded.</Text><Pressable accessibilityRole="button" onPress={(event) => { onInteraction?.(event); setError(''); setLoading(true); setRetryKey((value) => value + 1); }}><Text style={[styles.retry, isDetail && styles.detailRetry]}>Retry</Text></Pressable></View>;
  if (!poll) return null;
  const totalVotes = poll.options.reduce((sum, option) => sum + option.votes, 0);
  const showResults = poll.has_voted || poll.closed;
  return <View style={[styles.card, isDetail && styles.detailCard]}>
    {poll.description && poll.description.trim() !== duplicateDescription?.trim() ? <Text style={[styles.description, isDetail && styles.detailDescription]}>{poll.description}</Text> : null}
    {isDetail && poll.tags.length ? <View style={styles.tags}>{poll.tags.map((tag) => <Text key={tag} style={styles.tag}>#{tag.replace(/^#/, '')}</Text>)}</View> : null}
    {poll.external_url ? <Pressable accessibilityRole="link" onPress={(event) => { onInteraction?.(event); void Linking.openURL(poll.external_url!); }} style={[styles.external, isDetail && styles.detailExternal]}><Text style={[styles.externalText, isDetail && styles.detailExternalText]}>Open survey</Text></Pressable> : poll.options.map((option) => {
      const percent = totalVotes ? Math.round(option.votes / totalVotes * 100) : 0;
      return <Pressable key={option.id} accessibilityRole="button" accessibilityLabel={`${option.text}${showResults ? `, ${percent} percent, ${option.votes} votes` : ''}`} accessibilityState={{ disabled: busy || showResults }} disabled={busy || showResults} onPress={(event) => { onInteraction?.(event); void vote(option.id); }} style={({ pressed }) => [styles.option, isDetail && styles.detailOption, pressed && !showResults && styles.optionPressed]}>
        {showResults ? isDetail ? <PollResultBar percent={percent}/> : <View style={[styles.resultBar, { width: `${percent}%` }]} /> : null}
        <Text style={[styles.optionText, isDetail && styles.detailOptionText]}>{option.text}</Text>
        {showResults ? <Text style={[styles.percent, isDetail && styles.detailPercent]}>{percent}% · {option.votes}</Text> : null}
      </Pressable>;
    })}
    <Text style={[styles.meta, isDetail && styles.detailMeta]}>{showResults ? `${totalVotes} ${totalVotes === 1 ? 'vote' : 'votes'}` : ''}{poll.closed ? ' · Closed' : poll.closes_at ? ` · Closes ${new Date(poll.closes_at).toLocaleDateString()}` : ''}</Text>
    {error ? <Text accessibilityRole="alert" style={[styles.error, isDetail && styles.detailError]}>{error}</Text> : null}
  </View>;
}

function PollResultBar({ percent }: { percent: number }) {
  const reduceMotion = useReducedMotion();
  const progress = useSharedValue(0);
  const animatedStyle = useAnimatedStyle(() => ({ width: `${progress.value}%` }));

  useEffect(() => {
    progress.value = reduceMotion ? percent : withTiming(percent, { duration: 260 });
  }, [percent, progress, reduceMotion]);

  return <Animated.View style={[styles.detailResultBar, animatedStyle]} />;
}

const styles = StyleSheet.create({
  card: { gap: 5, padding: 7, borderWidth: 0, borderRadius: BorderRadius.md, backgroundColor: Colors.surface, marginTop: 5 },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 7, marginBottom: 4 },
  tag: { color: Colors.primary, fontSize: Typography.caption, lineHeight: 18 },
  description: { color: Colors.textSecondary, fontSize: Typography.footnote, lineHeight: 19 },
  option: { minHeight: 44, justifyContent: 'center', overflow: 'hidden', paddingHorizontal: 10, borderRadius: 7, borderWidth: 1, borderColor: Colors.border, backgroundColor: Colors.background },
  resultBar: { position: 'absolute', left: 0, top: 0, bottom: 0, backgroundColor: Colors.primarySubtle },
  optionPressed: { opacity: 0.78 },
  optionText: { color: Colors.textPrimary, fontSize: Typography.footnote, fontWeight: Typography.medium },
  percent: { position: 'absolute', right: 9, color: Colors.textMuted, fontSize: Typography.caption },
  external: { minHeight: 42, alignItems: 'center', justifyContent: 'center', borderRadius: 8, backgroundColor: Colors.primarySubtle },
  externalText: { color: Colors.primary, fontSize: Typography.footnote, fontWeight: Typography.bold },
  meta: { color: Colors.textMuted, fontSize: Typography.caption },
  state: { minHeight: 50, justifyContent: 'center' },
  error: { color: Colors.error, fontSize: Typography.caption },
  retry: { color: Colors.primary, fontSize: Typography.footnote, paddingVertical: 10 },
  detailCard: { gap: 10, marginTop: 3, padding: 0, backgroundColor: 'transparent' },
  detailDescription: { color: DetailColors.textSecondary, fontSize: 14, lineHeight: 22 },
  detailOption: { minHeight: 54, paddingHorizontal: 14, borderRadius: 12, borderColor: DetailColors.border, backgroundColor: DetailColors.surfaceSecondary },
  detailResultBar: { position: 'absolute', left: 0, top: 0, bottom: 0, backgroundColor: 'rgba(228, 119, 112, 0.16)' },
  detailOptionText: { paddingRight: 104, color: DetailColors.textPrimary, fontSize: 14, lineHeight: 20 },
  detailPercent: { right: 12, color: DetailColors.textSecondary, fontSize: 12, fontWeight: '500' },
  detailMeta: { color: DetailColors.textMuted, fontSize: 12, lineHeight: 18, marginTop: 1 },
  detailExternal: { minHeight: 48, borderRadius: 12, backgroundColor: DetailColors.accentSubtle },
  detailExternalText: { color: DetailColors.accent, fontSize: 14, fontWeight: '600' },
  detailState: { minHeight: 72, justifyContent: 'center', borderRadius: 14, backgroundColor: DetailColors.surfaceSecondary },
  detailError: { color: DetailColors.danger, fontSize: 13, lineHeight: 19 },
  detailRetry: { color: DetailColors.accent, fontSize: 13, fontWeight: '600', paddingVertical: 10 },
});
