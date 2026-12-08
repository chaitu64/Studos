import React, { useEffect, useState } from 'react';
import { ActivityIndicator, GestureResponderEvent, Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { Colors, BorderRadius, Typography } from '../../constants/theme';
import { pollService, type CommunityPoll } from '../../services/pollService';

export function CommunityPollCard({ pollId, duplicateDescription, onInteraction }: { pollId: string; duplicateDescription?: string; onInteraction?: (event: GestureResponderEvent) => void }) {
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
  if (loading) return <View style={styles.state}><ActivityIndicator size="small" color={Colors.primary}/></View>;
  if (error && !poll) return <View style={styles.state}><Text accessibilityRole="alert" style={styles.error}>Poll could not be loaded.</Text><Pressable accessibilityRole="button" onPress={() => { setError(''); setLoading(true); setRetryKey((value) => value + 1); }}><Text style={styles.retry}>Retry</Text></Pressable></View>;
  if (!poll) return null;
  const totalVotes = poll.options.reduce((sum, option) => sum + option.votes, 0);
  const showResults = poll.has_voted || poll.closed;
  return <View style={styles.card}>
    {poll.description && poll.description.trim() !== duplicateDescription?.trim() ? <Text style={styles.description}>{poll.description}</Text> : null}
    {poll.external_url ? <Pressable accessibilityRole="link" onPress={(event) => { onInteraction?.(event); void Linking.openURL(poll.external_url!); }} style={styles.external}><Text style={styles.externalText}>Open survey</Text></Pressable> : poll.options.map((option) => {
      const percent = totalVotes ? Math.round(option.votes / totalVotes * 100) : 0;
      return <Pressable key={option.id} accessibilityRole="button" accessibilityState={{ disabled: busy || showResults }} disabled={busy || showResults} onPress={(event) => { onInteraction?.(event); void vote(option.id); }} style={styles.option}>
        {showResults ? <View style={[styles.resultBar, { width: `${percent}%` }]} /> : null}
        <Text style={styles.optionText}>{option.text}</Text>
        {showResults ? <Text style={styles.percent}>{percent}% · {option.votes}</Text> : null}
      </Pressable>;
    })}
    <Text style={styles.meta}>{showResults ? `${totalVotes} ${totalVotes === 1 ? 'vote' : 'votes'}` : ''}{poll.closed ? ' · Closed' : poll.closes_at ? ` · Closes ${new Date(poll.closes_at).toLocaleDateString()}` : ''}</Text>
    {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
  </View>;
}

const styles = StyleSheet.create({
  card: { gap: 5, padding: 7, borderWidth: 0, borderRadius: BorderRadius.md, backgroundColor: Colors.surface, marginTop: 5 },
  description: { color: Colors.textSecondary, fontSize: Typography.footnote, lineHeight: 19 },
  option: { minHeight: 44, justifyContent: 'center', overflow: 'hidden', paddingHorizontal: 10, borderRadius: 7, borderWidth: 1, borderColor: Colors.border, backgroundColor: Colors.background },
  resultBar: { position: 'absolute', left: 0, top: 0, bottom: 0, backgroundColor: Colors.primarySubtle },
  optionText: { color: Colors.textPrimary, fontSize: Typography.footnote, fontWeight: Typography.medium },
  percent: { position: 'absolute', right: 9, color: Colors.textMuted, fontSize: Typography.caption },
  external: { minHeight: 42, alignItems: 'center', justifyContent: 'center', borderRadius: 8, backgroundColor: Colors.primarySubtle },
  externalText: { color: Colors.primary, fontSize: Typography.footnote, fontWeight: Typography.bold },
  meta: { color: Colors.textMuted, fontSize: Typography.caption },
  state: { minHeight: 50, justifyContent: 'center' },
  error: { color: Colors.error, fontSize: Typography.caption },
  retry: { color: Colors.primary, fontSize: Typography.footnote, paddingVertical: 10 },
});
