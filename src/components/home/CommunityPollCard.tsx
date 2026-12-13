import React, { useEffect, useState } from 'react';
import { ActivityIndicator, GestureResponderEvent, Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { Colors, BorderRadius, Typography } from '../../constants/theme';
import { DetailColors } from '../../constants/detailTheme';
import { pollService, type CommunityPoll } from '../../services/pollService';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { v2InteractionRepository, type V2PollResult } from '../../services/v2/interactions/v2InteractionRepository';
import { isV2Enabled } from '../../services/v2/core/v2FeatureFlags';

export function CommunityPollCard({ pollId, duplicateDescription, onInteraction, variant = 'feed', v2Options, v2ResultError, v2PollId, v2PollMode, v2PollClosesAt, v2PollExternalUrl }: { pollId: string; duplicateDescription?: string; onInteraction?: (event: GestureResponderEvent) => void; variant?: 'feed' | 'detail'; v2Options?: { id: string; text: string; votes?: number }[]; v2ResultError?: string; v2PollId?: string; v2PollMode?: string; v2PollClosesAt?: string | null; v2PollExternalUrl?: string | null }) {
  const isDetail = variant === 'detail';
  const [poll, setPoll] = useState<CommunityPoll | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [retryKey, setRetryKey] = useState(0);
  const [v2Vote, setV2Vote] = useState<string | null>(null);
  const [v2Results, setV2Results] = useState<V2PollResult[] | null>(null);
  const [v2Loading, setV2Loading] = useState(Boolean(v2PollId));
  const [v2Error, setV2Error] = useState(v2ResultError || '');
  const [currentTime, setCurrentTime] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setCurrentTime(Date.now()), 15000);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => {
    if (v2Options) {
      let active = true;
      if (!v2PollId) { Promise.resolve().then(() => { if (active) setV2Loading(false); }); return () => { active = false; }; }
      Promise.resolve().then(() => { if (active) setV2Loading(true); });
      Promise.allSettled([v2InteractionRepository.currentPollVote(v2PollId), v2InteractionRepository.pollResults(v2PollId)]).then(([voteResult, resultsResult]) => {
        if (!active) return;
        let nextError = '';
        if (voteResult.status === 'fulfilled') setV2Vote(voteResult.value);
        else nextError = voteResult.reason instanceof Error ? voteResult.reason.message : 'Your poll vote could not be loaded.';
        if (resultsResult.status === 'fulfilled') setV2Results(resultsResult.value);
        else nextError = v2ResultError || (resultsResult.reason instanceof Error ? resultsResult.reason.message : nextError || 'Poll results are not available yet.');
        setV2Error(nextError);
      }).finally(() => { if (active) setV2Loading(false); });
      return () => { active = false; };
    }
    let active = true;
    pollService.get(pollId).then((result) => { if (active) setPoll(result); })
      .catch((cause) => { if (active) setError(cause instanceof Error ? cause.message : 'Poll results could not be loaded.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [pollId, retryKey, v2Options, v2PollId, v2ResultError]);
  const vote = async (optionId: string) => {
    if (v2Options && v2PollId) {
      if (busy || v2Vote || v2PollMode !== 'native' || (v2PollClosesAt && Date.parse(v2PollClosesAt) <= currentTime)) return;
      setBusy(true); setV2Error('');
      try {
        const confirmedOptionId = await v2InteractionRepository.castPollVote(v2PollId, optionId);
        setV2Vote(confirmedOptionId);
        try { setV2Results(await v2InteractionRepository.pollResults(v2PollId)); }
        catch (cause) { setV2Results(null); setV2Error(cause instanceof Error ? cause.message : 'Results are not available yet.'); }
      } catch (cause) { setV2Error(cause instanceof Error ? cause.message : 'Your vote could not be saved.'); }
      finally { setBusy(false); }
      return;
    }
    if (busy || !poll || poll.closed || poll.has_voted) return;
    setBusy(true);
    try { setPoll(await pollService.vote(pollId, optionId)); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Your vote could not be saved.'); }
    finally { setBusy(false); }
  };
  if (v2Options) {
    if (v2PollId) {
      if (v2PollMode === 'external' && v2PollExternalUrl) return <View style={[styles.card, isDetail && styles.detailCard]}><Pressable accessibilityRole="link" onPress={(event) => { onInteraction?.(event); void Linking.openURL(v2PollExternalUrl); }} style={[styles.external, isDetail && styles.detailExternal]}><Text style={[styles.externalText, isDetail && styles.detailExternalText]}>Open survey</Text></Pressable></View>;
      const resultMap = new Map((v2Results || []).map((row) => [row.option_id, row.vote_count]));
      const hasResults = v2Results !== null;
      const total = hasResults ? v2Results.reduce((sum, row) => sum + row.vote_count, 0) : 0;
      const closed = Boolean(v2PollClosesAt && Date.parse(v2PollClosesAt) <= currentTime);
      const canVote = v2PollMode === 'native' && !v2Vote && !closed && isV2Enabled('V2_INTERACTIONS');
      return <View style={[styles.card, isDetail && styles.detailCard]}>
        {v2Loading ? <ActivityIndicator size="small" color={isDetail ? DetailColors.accent : Colors.primary}/> : v2Options.map((option) => {
          const count = resultMap.get(option.id);
          const percent = total && count != null ? Math.round(count / total * 100) : 0;
          const optionContent = <>{hasResults && count != null ? <View style={[styles.resultBar, { width: `${percent}%` }]} /> : null}<Text style={[styles.optionText, isDetail && styles.detailOptionText]}>{option.text}</Text>{hasResults && count != null ? <Text style={[styles.percent, isDetail && styles.detailPercent]}>{percent}% · {count}</Text> : null}</>;
          return canVote ? <Pressable key={option.id} accessibilityRole="button" accessibilityLabel={`Vote for ${option.text}`} accessibilityState={{ disabled: busy }} disabled={busy} onPress={(event) => { onInteraction?.(event); void vote(option.id); }} style={[styles.option, isDetail && styles.detailOption]}>{optionContent}</Pressable>
            : <View key={option.id} style={[styles.option, isDetail && styles.detailOption]}>{optionContent}</View>;
        })}
        {hasResults ? <Text style={[styles.meta, isDetail && styles.detailMeta]}>{total} {total === 1 ? 'vote' : 'votes'}</Text> : null}
        {v2Vote && !hasResults ? <Text style={[styles.meta, isDetail && styles.detailMeta]}>Your vote is recorded. Results are restricted.</Text> : null}
        {closed ? <Text style={[styles.meta, isDetail && styles.detailMeta]}>Closed</Text> : null}
        {v2Error && !v2Loading && !v2Vote ? <Text accessibilityRole="alert" style={[styles.error, isDetail && styles.detailError]}>{v2Error}</Text> : null}
      </View>;
    }
    const hasResults = v2Options.every((option) => typeof option.votes === 'number');
    const total = hasResults ? v2Options.reduce((sum, option) => sum + (option.votes || 0), 0) : 0;
    return <View style={[styles.card, isDetail && styles.detailCard]}>{v2Options.map((option) => {
      const percent = total ? Math.round((option.votes || 0) / total * 100) : 0;
      return <View key={option.id} style={[styles.option, isDetail && styles.detailOption]}>{hasResults ? <View style={[styles.resultBar, { width: `${percent}%` }]} /> : null}<Text style={[styles.optionText, isDetail && styles.detailOptionText]}>{option.text}</Text>{hasResults ? <Text style={[styles.percent, isDetail && styles.detailPercent]}>{percent}% · {option.votes}</Text> : null}</View>;
    })}{hasResults ? <Text style={[styles.meta, isDetail && styles.detailMeta]}>{total} {total === 1 ? 'vote' : 'votes'}</Text> : null}{v2ResultError ? <Text accessibilityRole="alert" style={[styles.error, isDetail && styles.detailError]}>{v2ResultError}</Text> : null}</View>;
  }
  if (loading) return <View style={[styles.state, isDetail && styles.detailState]}><ActivityIndicator size="small" color={isDetail ? DetailColors.accent : Colors.primary}/></View>;
  if (error && !poll) return <View style={[styles.state, isDetail && styles.detailState]}><Text accessibilityRole="alert" style={[styles.error, isDetail && styles.detailError]}>Poll could not be loaded.</Text><Pressable accessibilityRole="button" onPress={(event) => { onInteraction?.(event); setError(''); setLoading(true); setRetryKey((value) => value + 1); }}><Text style={[styles.retry, isDetail && styles.detailRetry]}>Retry</Text></Pressable></View>;
  if (!poll) return null;
  const totalVotes = poll.options.reduce((sum, option) => sum + option.votes, 0);
  const showResults = !poll.resultsRestricted && (poll.has_voted || poll.closed);
  return <View style={[styles.card, isDetail && styles.detailCard]}>
    {poll.description && poll.description.trim() !== duplicateDescription?.trim() ? <Text style={[styles.description, isDetail && styles.detailDescription]}>{poll.description}</Text> : null}
    {isDetail && poll.tags.length ? <View style={styles.tags}>{poll.tags.map((tag) => <Text key={tag} style={styles.tag}>#{tag.replace(/^#/, '')}</Text>)}</View> : null}
    {poll.external_url ? <Pressable accessibilityRole="link" onPress={(event) => { onInteraction?.(event); void Linking.openURL(poll.external_url!); }} style={[styles.external, isDetail && styles.detailExternal]}><Text style={[styles.externalText, isDetail && styles.detailExternalText]}>Open survey</Text></Pressable> : poll.options.map((option) => {
      const percent = totalVotes ? Math.round(option.votes / totalVotes * 100) : 0;
      return <Pressable key={option.id} accessibilityRole="button" accessibilityLabel={`${option.text}${showResults ? `, ${percent} percent, ${option.votes} votes` : ''}`} accessibilityState={{ disabled: busy || showResults || poll.has_voted || poll.closed }} disabled={busy || showResults || poll.has_voted || poll.closed} onPress={(event) => { onInteraction?.(event); void vote(option.id); }} style={({ pressed }) => [styles.option, isDetail && styles.detailOption, pressed && !showResults && styles.optionPressed]}>
        {showResults ? isDetail ? <PollResultBar percent={percent}/> : <View style={[styles.resultBar, { width: `${percent}%` }]} /> : null}
        <Text style={[styles.optionText, isDetail && styles.detailOptionText]}>{option.text}</Text>
        {showResults ? <Text style={[styles.percent, isDetail && styles.detailPercent]}>{percent}% · {option.votes}</Text> : null}
      </Pressable>;
    })}
    <Text style={[styles.meta, isDetail && styles.detailMeta]}>{showResults ? `${totalVotes} ${totalVotes === 1 ? 'vote' : 'votes'}` : ''}{poll.closed ? ' · Closed' : poll.closes_at ? ` · Closes ${new Date(poll.closes_at).toLocaleDateString()}` : ''}</Text>
    {poll.resultsRestricted && poll.has_voted ? <Text style={[styles.meta, isDetail && styles.detailMeta]}>Your vote is recorded. Results are restricted.</Text> : null}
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
