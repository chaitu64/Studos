import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Linking, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { Ionicons } from '@expo/vector-icons';
import { BorderRadius, Colors, Spacing, Typography } from '@/constants/theme';
import { confirmDestructiveAction } from '@/utils/confirmDestructiveAction';
import { githubAnalyticsApi } from '../../services/githubAnalyticsApi';
import type { CachedGitHubAnalytics, GitHubAnalytics, GitHubLanguageShare, PublicGitHubAnalytics } from '../../types/githubAnalytics';

type StatsMode = 'owner' | 'public';
type DisplayData = Omit<CachedGitHubAnalytics, 'analytics'> & { analytics: GitHubAnalytics | null };
type Props = { mode: StatsMode; profileUserId?: string; githubUrl?: string | null; onEditGithub?: () => void; onAccountDisconnected?: () => void | Promise<void> };

const languageColors = [Colors.accentCyan, Colors.accentPurple, Colors.accentGreen, Colors.accentAmber, Colors.info, Colors.primary, '#78A8C4', '#BF8C9A'];
const number = (value: number | null | undefined) => value == null ? 'Unavailable' : new Intl.NumberFormat().format(value);
const shortDate = (value?: string | null) => value ? new Date(value).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) : '—';
const shortSyncTime = (value?: string | null) => value ? new Date(value).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : 'Not synced';
const dateTime = (value?: string | null) => value ? new Date(value).toLocaleString() : 'Not synchronized';

export function ProfileStatsTab({ mode, profileUserId, githubUrl, onEditGithub, onAccountDisconnected }: Props) {
  const { width } = useWindowDimensions();
  const columns = width >= 760 ? 4 : 2;
  const [data, setData] = useState<DisplayData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState<'refresh' | 'publish' | 'disconnect' | null>(null);
  const [showCommits, setShowCommits] = useState(false);
  const [showTechnology, setShowTechnology] = useState(false);
  const [showAbout, setShowAbout] = useState(false);
  const controller = useRef<AbortController | null>(null);

  const load = useCallback(async (signal?: AbortSignal) => {
    if ((mode === 'owner' && !githubUrl) || (mode === 'public' && (!profileUserId || !githubUrl))) {
      setData(null); setError(''); setLoading(false); return;
    }
    setLoading(true); setError('');
    try {
      if (mode === 'owner') {
        setData(await githubAnalyticsApi.analyze(signal));
      } else {
        const result: PublicGitHubAnalytics = await githubAnalyticsApi.public(profileUserId!, signal);
        setData({ ...result, github_account_id: null, published: true, write_actions_enabled: false, refresh_available: false, refresh_cooldown_until: null, notice: null, temporary: false });
      }
    } catch (cause) {
      if (!signal?.aborted) { setError(cause instanceof Error ? cause.message : 'GitHub analytics could not be loaded.'); setData(null); }
    } finally { if (!signal?.aborted) setLoading(false); }
  }, [githubUrl, mode, profileUserId]);

  useEffect(() => {
    controller.current?.abort();
    const next = new AbortController(); controller.current = next;
    const timer = setTimeout(() => { void load(next.signal); }, 0);
    return () => { clearTimeout(timer); next.abort(); };
  }, [load]);

  const act = async (kind: 'refresh' | 'publish' | 'disconnect', action: () => Promise<unknown>) => {
    if (busy) return;
    setBusy(kind); setError('');
    try {
      const result = await action();
      if (kind === 'refresh' || kind === 'publish') setData(result as DisplayData);
      else { setData(null); void onAccountDisconnected?.(); }
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'The GitHub action could not be completed.'); }
    finally { setBusy(null); }
  };

  return <View style={styles.root}>
    {loading ? <LoadingState columns={columns}/> : null}
    {!loading && error && !data ? <ErrorState message={mode === 'public' ? 'Published GitHub analytics are unavailable for this profile.' : error} onRetry={() => void load()}/> : null}
    {!loading && mode === 'owner' && !githubUrl ? <EmptyState title="Connect GitHub" message="Add a public GitHub profile URL to see your portfolio analytics." action="Edit profile" onAction={onEditGithub}/> : null}
    {!loading && mode === 'owner' && data?.cache_state === 'invalid_url' ? <EmptyState title="Check your GitHub URL" message={data.notice || 'Enter a valid public GitHub profile URL.'} action="Edit profile" onAction={onEditGithub}/> : null}
    {!loading && mode === 'public' && !githubUrl ? <EmptyState title="No GitHub profile" message="This student has not added a GitHub profile."/> : null}
    {!loading && data?.analytics ? <>
      <GitHubIdentityHeader data={data} mode={mode} onRefresh={() => void act('refresh', githubAnalyticsApi.analyze)} onPublish={() => void act('publish', () => githubAnalyticsApi.publish(!data.published))} onDisconnect={() => void act('disconnect', githubAnalyticsApi.disconnect)} busy={busy}/>
      {error ? <Notice text={error} tone="warning"/> : null}
      <GitHubOverviewGrid analytics={data.analytics} columns={columns}/>
      <LanguageDonutChart shares={data.analytics.language_distribution}/>
      <LanguagePresenceBars analytics={data.analytics}/>
      <PublicActivityChart analytics={data.analytics}/>
      <PersonalCommitChart analytics={data.analytics} expanded={showCommits} onToggle={() => setShowCommits((value) => !value)}/>
      <TechnicalHighlights analytics={data.analytics}/>
      <ExpandableTechnologyMatrix analytics={data.analytics} expanded={showTechnology} onToggle={() => setShowTechnology((value) => !value)}/>
      <AnalyticsCoverageDetails data={data} expanded={showAbout} onToggle={() => setShowAbout((value) => !value)}/>
    </> : null}
    <CompactReputationCard/>
  </View>;
}

function GitHubIdentityHeader({ data, mode, onRefresh, onPublish, onDisconnect, busy }: {
  data: DisplayData; mode: StatsMode; onRefresh: () => void; onPublish: () => void; onDisconnect: () => void;
  busy: 'refresh' | 'publish' | 'disconnect' | null;
}) {
  const [showAccount, setShowAccount] = useState(false);
  const analytics = data.analytics!;
  const refreshingDisabled = !data.refresh_available || Boolean(busy);
  return <View style={styles.identityCard}>
    <View style={styles.identityTop}>
      <View style={styles.githubMark}><Ionicons name="logo-github" size={22} color={Colors.textPrimary}/></View>
      <View style={styles.identityCopy}>
        <Text style={styles.username}>@{analytics.overview.github_username}</Text>
        <View style={styles.identityMeta}>
          <Text style={[styles.statusDot, data.cache_state === 'fresh' ? styles.statusFresh : styles.statusStale]}>●</Text>
          <Text style={styles.metaText}>{data.cache_state === 'fresh' ? `Synced ${shortSyncTime(data.fetched_at)}` : 'Stale'}</Text>
          <Text style={styles.metaDivider}>·</Text>
          <Text style={styles.metaText}>Unverified URL</Text>
        </View>
      </View>
      <Pressable accessibilityRole="link" accessibilityLabel="Open linked GitHub profile" onPress={() => void Linking.openURL(`https://github.com/${encodeURIComponent(analytics.overview.github_username)}`)} style={styles.iconButton}>
        <Ionicons name="open-outline" size={18} color={Colors.textSecondary}/>
      </Pressable>
      {mode === 'owner' ? <Pressable accessibilityRole="button" accessibilityLabel="Refresh GitHub analytics" accessibilityHint={data.refresh_cooldown_until && !data.refresh_available ? `Available after ${dateTime(data.refresh_cooldown_until)}` : undefined} accessibilityState={{ disabled: refreshingDisabled }} disabled={refreshingDisabled} onPress={onRefresh} style={[styles.iconButton, refreshingDisabled && styles.disabled]}>
        {busy === 'refresh' ? <ActivityIndicator color={Colors.primary}/> : <Ionicons name="refresh" size={18} color={Colors.primary}/>}
      </Pressable> : null}
    </View>
    {mode === 'owner' && !data.refresh_available ? <Text style={styles.cooldownHint}>{data.refresh_cooldown_until ? `Refresh available ${dateTime(data.refresh_cooldown_until)}` : 'Refresh is unavailable on this backend.'}</Text> : null}
    {analytics.profile && (analytics.profile.followers != null || analytics.profile.following != null) ? <>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: showAccount }} onPress={() => setShowAccount((value) => !value)} style={styles.accountDetailsToggle}><Text style={styles.textActionLabel}>Account details</Text><Ionicons name={showAccount ? 'chevron-up' : 'chevron-down'} size={15} color={Colors.textMuted}/></Pressable>
      {showAccount ? <View style={styles.followersRow}><FollowerMetric label="Followers" value={analytics.profile.followers}/><FollowerMetric label="Following" value={analytics.profile.following}/></View> : null}
    </> : null}
    {mode === 'owner' && data.write_actions_enabled && !data.temporary ? <View style={styles.ownerActions}>
      {data.github_username ? <Pressable accessibilityRole="button" onPress={onPublish} disabled={Boolean(busy)} style={styles.textAction}><Ionicons name={data.published ? 'eye-off-outline' : 'eye-outline'} size={15} color={Colors.textSecondary}/><Text style={styles.textActionLabel}>{data.published ? 'Hide analytics' : 'Publish analytics'}</Text></Pressable> : null}
      <Pressable accessibilityRole="button" onPress={() => confirmDestructiveAction({ title: 'Disconnect GitHub?', message: 'This removes the linked GitHub URL and cached analytics from your StudOS profile.', confirmLabel: 'Disconnect', onConfirm: onDisconnect })} disabled={Boolean(busy)} style={styles.textAction}><Ionicons name="unlink-outline" size={15} color={Colors.textMuted}/><Text style={styles.textActionLabel}>Disconnect</Text></Pressable>
    </View> : null}
  </View>;
}

function GitHubOverviewGrid({ analytics, columns }: { analytics: GitHubAnalytics; columns: number }) {
  const metrics = [
    { label: 'Repositories', value: number(analytics.overview.public_repositories), icon: 'folder-open-outline' as const },
    { label: 'Stars', value: number(analytics.overview.stars_received), icon: 'star-outline' as const },
    { label: 'Forks', value: number(analytics.overview.forks_received), icon: 'git-branch-outline' as const },
    { label: 'Languages', value: number(analytics.overview.languages_used), icon: 'code-slash-outline' as const },
  ];
  return <View style={styles.section}>
    <SectionTitle title="Portfolio overview"/>
    <View style={styles.metricGrid}>{metrics.map((item) => <View key={item.label} style={[styles.metric, { width: `${100 / columns - (columns === 2 ? 3 : 1.5)}%` }]}>
      <View style={styles.metricHead}><Ionicons name={item.icon} size={16} color={Colors.primary}/><Text style={styles.metricLabel}>{item.label}</Text></View>
      <Text style={styles.metricValue}>{item.value}</Text>
    </View>)}</View>
  </View>;
}

function LanguageDonutChart({ shares }: { shares: GitHubLanguageShare[] }) {
  const distribution = useMemo(() => {
    const ordered = [...shares].sort((a, b) => b.bytes - a.bytes);
    const visible = ordered.filter((row) => row.percentage >= 3).slice(0, 7);
    const keep = new Set(visible.map((row) => row.language));
    const smaller = ordered.filter((row) => !keep.has(row.language));
    if (smaller.length) visible.push({ language: 'Other', bytes: smaller.reduce((sum, row) => sum + row.bytes, 0), percentage: smaller.reduce((sum, row) => sum + row.percentage, 0) });
    return visible;
  }, [shares]);
  const [selected, setSelected] = useState<string | null>(null);
  const selectedItem = distribution.find((item) => item.language === selected);
  const size = 164; const stroke = 18; const radius = (size - stroke) / 2; const circumference = 2 * Math.PI * radius;
  const total = distribution.reduce((sum, item) => sum + item.percentage, 0);
  return <View style={styles.section}>
    <View style={styles.sectionHead}><SectionTitle title="Language mix"/><Text style={styles.sectionAside}>CODE BYTES</Text></View>
    <Text style={styles.sectionCaption}>Share of measured language bytes</Text>
    {!shares.length ? <Unavailable text="Language composition is unavailable."/> : <View style={styles.donutLayout}>
      <View style={styles.donutWrap}>
        <Svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} accessible accessibilityRole="image" accessibilityLabel={`Language composition chart. ${shares.slice(0, 6).map((item) => `${item.language} ${item.percentage.toFixed(1)} percent`).join(', ')}`}>
          <Circle cx={size / 2} cy={size / 2} r={radius} stroke={Colors.border} strokeWidth={stroke} fill="none"/>
          {distribution.map((item, index) => {
            const segment = circumference * item.percentage / Math.max(total, 0.01);
            const offset = distribution.slice(0, index).reduce((sum, prev) => sum + circumference * prev.percentage / Math.max(total, 0.01), 0);
            return <Circle key={item.language} cx={size / 2} cy={size / 2} r={radius} stroke={languageColors[index % languageColors.length]} strokeWidth={stroke} strokeDasharray={`${segment} ${circumference - segment}`} strokeDashoffset={-offset} transform={`rotate(-90 ${size / 2} ${size / 2})`} fill="none"/>;
          })}
        </Svg>
        <View pointerEvents="none" style={styles.donutCenter}><Text style={styles.donutValue}>{selectedItem ? `${selectedItem.percentage.toFixed(1)}%` : `${shares.length}`}</Text><Text style={styles.donutCenterLabel}>{selectedItem?.language || 'languages'}</Text></View>
      </View>
      <View style={styles.legend}>{distribution.map((item, index) => <Pressable key={item.language} accessibilityRole="button" accessibilityLabel={`${item.language}, ${item.percentage.toFixed(1)} percent of measured code bytes`} accessibilityState={{ selected: selected === item.language }} onPress={() => setSelected((value) => value === item.language ? null : item.language)} style={styles.legendRow}>
        <View style={[styles.legendDot, { backgroundColor: languageColors[index % languageColors.length] }]} /><Text numberOfLines={1} style={styles.legendName}>{item.language}</Text><Text style={styles.legendPercent}>{item.percentage.toFixed(1)}%</Text>
      </Pressable>)}</View>
    </View>}
  </View>;
}

function LanguagePresenceBars({ analytics }: { analytics: GitHubAnalytics }) {
  const rows = analytics.language_project_counts.slice(0, 7);
  const max = Math.max(1, ...rows.map((row) => row.repositories));
  const primary = new Map(analytics.primary_languages.map((row) => [row.language, row.repositories]));
  const [expanded, setExpanded] = useState<string | null>(null);
  return <View style={styles.section}>
    <SectionTitle title="Language presence"/>
    {!rows.length ? <Unavailable text="No repository language data is available."/> : rows.map((row) => <Pressable key={row.language} accessibilityRole="button" accessibilityLabel={`${row.language}: present in ${row.repositories} analyzed repositories; primary language in ${primary.get(row.language) ?? 0}`} accessibilityHint="Show primary-language repository count" accessibilityState={{ expanded: expanded === row.language }} onPress={() => setExpanded((value) => value === row.language ? null : row.language)} style={styles.languageRow}>
      <View style={styles.languageRowTop}><Text style={styles.languageName}>{row.language}</Text><Text style={styles.languageCount}>{row.repositories}</Text></View>
      <View style={styles.barTrack}><View style={[styles.barFill, { width: `${Math.max(3, row.repositories / max * 100)}%` }]}/></View>
      {expanded === row.language ? <Text style={styles.expandedHint}>{primary.get(row.language) ?? 0} primary-language repositories</Text> : null}
    </Pressable>)}
  </View>;
}

function PublicActivityChart({ analytics }: { analytics: GitHubAnalytics }) {
  const daily = analytics.daily_activity;
  const monthly = analytics.monthly_activity.months.slice(-8);
  const days = daily.days.slice(-10);
  const usesDaily = daily.available && days.length > 0;
  const values = usesDaily ? days.map((day) => day.events) : monthly.map((month) => month.events);
  const max = Math.max(1, ...values);
  return <View style={styles.section}>
    <View style={styles.sectionHead}><SectionTitle title="Public activity"/><Text style={styles.sectionAside}>{usesDaily ? 'RECENT DAYS' : 'RECENT MONTHS'}</Text></View>
    {!daily.available && !monthly.length ? <Unavailable text="Public event activity is unavailable."/> : values.length === 0 ? <Text style={styles.quietText}>No events were returned in this sample.</Text> : <>
      <View accessible accessibilityRole="image" accessibilityLabel={`${usesDaily ? 'Recent event days' : 'Monthly public event totals'} chart; ${values.reduce((sum, value) => sum + value, 0)} observed events`} style={styles.activityChart}>
        {(usesDaily ? days : monthly).map((item, index) => {
          const value = item.events;
          const label = usesDaily ? shortDate((item as { date: string }).date) : (item as { month: string }).month.slice(5);
          return <View key={usesDaily ? (item as { date: string }).date : (item as { month: string }).month} accessible accessibilityLabel={`${label}: ${value} public events`} style={styles.activityColumn}>
            <Text style={styles.activityCount}>{value}</Text><View style={styles.activityTrack}><View style={[styles.activityBar, { height: `${Math.max(value > 0 ? 7 : 2, value / max * 100)}%`, opacity: value > 0 ? 1 : 0.35, backgroundColor: languageColors[index % languageColors.length] }]}/></View><Text style={styles.activityLabel}>{label}</Text>
          </View>;
        })}
      </View>
      <Text style={styles.chartFootnote}>{usesDaily ? `${number(daily.events_collected)} events · ${daily.range_start || '—'} to ${daily.range_end || '—'}` : `${number(monthly.reduce((sum, month) => sum + month.events, 0))} events in recent monthly sample`}</Text>
    </>}
    {analytics.contribution_calendar?.available ? null : <View style={styles.calendarNote}><Ionicons name="calendar-outline" size={14} color={Colors.textMuted}/><Text style={styles.calendarNoteText}>Contribution calendar unavailable</Text></View>}
  </View>;
}

function PersonalCommitChart({ analytics, expanded, onToggle }: { analytics: GitHubAnalytics; expanded: boolean; onToggle: () => void }) {
  const contribution = analytics.personal_contributions;
  const rows = [...contribution.repositories_in_sample].sort((a, b) => b.commits_in_sample - a.commits_in_sample);
  const top = rows.slice(0, 4);
  const max = Math.max(1, ...rows.map((row) => row.commits_in_sample));
  return <View style={styles.section}>
    <SectionTitle title="Personal commits"/>
    {!contribution.available ? <Unavailable text="Account-attributed commit counts are unavailable."/> : <>
      <View style={styles.commitSummary}><View style={styles.commitTotal}><Text style={styles.commitNumber}>{number(contribution.account_attributed_commits_in_sample)}</Text><Text style={styles.sectionCaption}>sampled commits</Text></View><View style={styles.commitSample}><Text style={styles.sampleNumber}>{number(contribution.sample_size)}</Text><Text style={styles.sectionCaption}>repositories measured</Text></View></View>
      {rows.length ? <View style={styles.commitBars}>{(expanded ? rows : top).map((row) => <View key={row.repository} style={styles.commitBarRow}><Text numberOfLines={1} style={styles.commitRepo}>{row.repository}</Text><View style={styles.commitTrack}><View style={[styles.commitFill, { width: `${Math.max(row.commits_in_sample > 0 ? 4 : 0, row.commits_in_sample / max * 100)}%` }]}/></View><Text style={styles.commitValue}>{number(row.commits_in_sample)}</Text></View>)}</View> : <Text style={styles.quietText}>No repositories were measured.</Text>}
      {rows.length ? <ExpandButton title={expanded ? 'Show top repositories' : 'All measured repositories'} expanded={expanded} onPress={onToggle} subtitle={expanded ? `${rows.length} repositories` : undefined}/> : null}
    </>}
  </View>;
}

function TechnicalHighlights({ analytics }: { analytics: GitHubAnalytics }) {
  const highlights = analytics.technical_insights || [];
  const kinds = ['primary_language', 'repository_stars', 'sampled_commits'];
  const rows = kinds.map((kind) => highlights.find((item) => item.kind === kind)).filter((item): item is NonNullable<typeof item> => Boolean(item));
  if (!rows.length) return null;
  return <View style={styles.section}><SectionTitle title="Technical highlights"/>{rows.map((item, index) => <View key={item.kind} style={styles.highlightRow}><View style={styles.highlightIcon}><Ionicons name={(['code-slash-outline', 'star-outline', 'git-commit-outline'] as const)[index]} size={16} color={Colors.primary}/></View><Text style={styles.highlightTitle}>{item.title}</Text><Text numberOfLines={2} style={styles.highlightDetail}>{item.detail}</Text></View>)}</View>;
}

function ExpandableTechnologyMatrix({ analytics, expanded, onToggle }: { analytics: GitHubAnalytics; expanded: boolean; onToggle: () => void }) {
  const rows = analytics.technology_matrix || [];
  if (!rows.length) return null;
  return <View style={styles.expandCard}>
    <ExpandButton title="Explore project technologies" expanded={expanded} onPress={onToggle} subtitle={`${rows.length} analyzed projects`}/>
    {expanded ? <View style={styles.expandedList}>{rows.map((row) => <View key={row.repository_id} style={styles.projectRow}><View style={styles.projectHeading}><Text numberOfLines={1} style={styles.projectName}>{row.repository_name}</Text>{row.personal_default_branch_commits == null ? null : <Text style={styles.projectCommits}>{number(row.personal_default_branch_commits)} commits</Text>}</View><View style={styles.tags}>{row.analysis_status === 'analyzed' ? row.languages.length ? row.languages.map((language) => <View key={language} style={styles.languageTag}><Text style={styles.languageTagText}>{language}</Text></View>) : <Text style={styles.quietText}>No language bytes reported</Text> : <Text style={styles.quietText}>{row.analysis_status === 'failed' ? 'Analysis unavailable' : 'Not analyzed'}</Text>}</View></View>)}</View> : null}
  </View>;
}

function AnalyticsCoverageDetails({ data, expanded, onToggle }: { data: DisplayData; expanded: boolean; onToggle: () => void }) {
  const analytics = data.analytics!;
  const contribution = analytics.personal_contributions;
  const daily = analytics.daily_activity;
  return <View style={styles.expandCard}>
    <ExpandButton title="About these statistics" expanded={expanded} onPress={onToggle} subtitle="Sources, coverage and limitations"/>
    {expanded ? <View style={styles.aboutList}>
      <AboutRow label="Source" value={`${analytics.source_metadata.provider} · API ${analytics.source_metadata.api_version}`}/>
      <AboutRow label="Collected" value={dateTime(analytics.generated_at || analytics.source_metadata.fetched_at)}/>
      <AboutRow label="Repositories" value={`${analytics.repository_counts.public_repositories_listed} listed · ${analytics.repository_counts.owned_non_fork_repositories} non-fork · ${analytics.repository_counts.forked_repositories} forks${analytics.repository_counts.repository_listing_complete ? '' : ' · partial listing'}`}/>
      <AboutRow label="Language analysis" value={`${analytics.analysis_coverage.language_repositories_analyzed} of ${analytics.analysis_coverage.eligible_non_fork_repositories} eligible repositories`}/>
      <AboutRow label="Language mix" value="Percentages are shares of analyzed code bytes, not individual proficiency."/>
      <AboutRow label="Personal commits" value={`${contribution.source}; sampled default-branch matches, not lifetime contributions. ${number(contribution.sample_size)} repositories measured.`}/>
      <AboutRow label="Public events" value={`${daily.source}${daily.range_start ? ` · ${daily.range_start} to ${daily.range_end}` : ''}${daily.events_collected == null ? '' : ` · ${daily.events_collected} observed`}`}/>
      <AboutRow label="Contribution calendar" value={analytics.contribution_calendar?.available ? 'Available' : 'Unavailable; no heatmap shown'}/>
      <AboutRow label="Account verification" value={data.association_verified ? 'GitHub account ownership verified' : 'Manually linked URL; ownership is not verified'}/>
      <AboutRow label="Cache" value={data.temporary ? 'Temporary backend memory; may be cleared on restart and is not public.' : 'Persisted analytics cache.'}/>
      {analytics.warnings.map((warning, index) => <AboutRow key={`${index}:${warning}`} label={index === 0 ? 'Collection notes' : ''} value={warning}/>)}
    </View> : null}
  </View>;
}

function CompactReputationCard() {
  return <View style={styles.reputation}><View style={styles.reputationIcon}><Ionicons name="people-outline" size={16} color={Colors.textMuted}/></View><View style={styles.reputationCopy}><Text style={styles.reputationTitle}>Community reputation</Text><Text style={styles.reputationText}>No reviews yet</Text></View></View>;
}

function LoadingState({ columns }: { columns: number }) {
  return <View style={styles.loadingStack} accessibilityRole="progressbar" accessibilityLabel="Loading GitHub analytics">
    <View style={styles.skeletonIdentity}/><View style={styles.metricGrid}>{Array.from({ length: 4 }, (_, index) => <View key={index} style={[styles.skeletonMetric, { width: `${100 / columns - 3}%` }]}/>)}</View><View style={styles.skeletonPanel}/><View style={styles.skeletonPanelShort}/>
  </View>;
}

function ErrorState({ message, onRetry }: { message: string; onRetry: () => void }) {
  return <View accessibilityRole="alert" style={styles.empty}><Ionicons name="cloud-offline-outline" size={22} color={Colors.textMuted}/><Text style={styles.cardTitle}>Analytics unavailable</Text><Text style={styles.quietText}>{message}</Text><Pressable accessibilityRole="button" onPress={onRetry} style={styles.primaryButton}><Text style={styles.primaryButtonText}>Try again</Text></Pressable></View>;
}

function EmptyState({ title, message, action, onAction }: { title: string; message: string; action?: string; onAction?: () => void }) {
  return <View style={styles.empty}><Text style={styles.cardTitle}>{title}</Text><Text style={styles.quietText}>{message}</Text>{action ? <Pressable accessibilityRole="button" disabled={!onAction} onPress={onAction} style={[styles.primaryButton, !onAction && styles.disabled]}><Text style={styles.primaryButtonText}>{action}</Text></Pressable> : null}</View>;
}

function SectionTitle({ title }: { title: string }) { return <Text style={styles.sectionTitle}>{title}</Text>; }
function FollowerMetric({ label, value }: { label: string; value: number | null }) { return <View style={styles.followerMetric}><Text style={styles.followerValue}>{number(value)}</Text><Text style={styles.sectionCaption}>{label}</Text></View>; }
function Unavailable({ text }: { text: string }) { return <Text style={styles.quietText}>{text}</Text>; }
function Notice({ text, tone }: { text: string; tone: 'warning' | 'info' }) { return <View style={[styles.notice, tone === 'warning' && styles.noticeWarning]}><Ionicons name="information-circle-outline" size={16} color={tone === 'warning' ? Colors.warning : Colors.info}/><Text style={styles.noticeText}>{text}</Text></View>; }
function AboutRow({ label, value }: { label: string; value: string }) { return <View style={styles.aboutRow}>{label ? <Text style={styles.aboutLabel}>{label}</Text> : null}<Text style={styles.aboutValue}>{value}</Text></View>; }
function ExpandButton({ title, expanded, onPress, subtitle }: { title: string; expanded: boolean; onPress: () => void; subtitle?: string }) { return <Pressable accessibilityRole="button" accessibilityState={{ expanded }} onPress={onPress} style={styles.expandButton}><View style={styles.expandCopy}><Text style={styles.expandTitle}>{title}</Text>{subtitle ? <Text style={styles.expandSubtitle}>{subtitle}</Text> : null}</View><Ionicons name={expanded ? 'chevron-up' : 'chevron-down'} size={18} color={Colors.textMuted}/></Pressable>; }

const styles = StyleSheet.create({
  root: { width: '100%', maxWidth: 940, alignSelf: 'center', gap: 14, paddingBottom: Spacing.xl },
  section: { gap: 11, padding: 15, borderRadius: BorderRadius.lg, borderWidth: 1, borderColor: Colors.cardBorder, backgroundColor: Colors.surface },
  sectionHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  sectionTitle: { color: Colors.textPrimary, fontSize: 15, fontWeight: Typography.semiBold }, sectionAside: { color: Colors.textMuted, fontSize: 9, letterSpacing: 1, fontWeight: Typography.semiBold }, sectionCaption: { color: Colors.textMuted, fontSize: 11, lineHeight: 15 },
  identityCard: { gap: 8, paddingHorizontal: 14, paddingVertical: 11, borderRadius: BorderRadius.lg, borderWidth: 1, borderColor: Colors.cardBorder, backgroundColor: Colors.surface },
  identityTop: { flexDirection: 'row', alignItems: 'center', gap: 10 }, githubMark: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: Colors.surfaceHighlight },
  identityCopy: { flex: 1, minWidth: 0, gap: 4 }, username: { color: Colors.textPrimary, fontSize: 16, fontWeight: Typography.bold }, identityMeta: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 5 }, statusDot: { fontSize: 8 }, statusFresh: { color: Colors.success }, statusStale: { color: Colors.warning }, metaText: { color: Colors.textMuted, fontSize: 10 }, metaDivider: { color: Colors.textSubtle, fontSize: 11 }, iconButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: BorderRadius.md, backgroundColor: Colors.surfaceSubtle },
  accountDetailsToggle: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginLeft: 48, paddingHorizontal: 8 }, followersRow: { flexDirection: 'row', gap: 26, marginLeft: 56, paddingBottom: 4 }, followerMetric: { gap: 2 }, followerValue: { color: Colors.textPrimary, fontSize: 14, fontWeight: Typography.semiBold, fontVariant: ['tabular-nums'] },
  cooldownHint: { marginLeft: 48, color: Colors.textMuted, fontSize: 10 }, ownerActions: { flexDirection: 'row', gap: 8, marginLeft: 48 }, textAction: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 8 }, textActionLabel: { color: Colors.textSecondary, fontSize: 11 },
  metricGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: 8 }, metric: { minHeight: 86, justifyContent: 'space-between', gap: 10, padding: 12, borderRadius: BorderRadius.md, borderWidth: 1, borderColor: Colors.cardBorder, backgroundColor: Colors.surfaceElevated }, metricHead: { flexDirection: 'row', alignItems: 'center', gap: 6 }, metricLabel: { color: Colors.textMuted, fontSize: 10 }, metricValue: { color: Colors.textPrimary, fontSize: 25, lineHeight: 30, fontWeight: Typography.bold },
  donutLayout: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', flexWrap: 'wrap', gap: 10 }, donutWrap: { width: 164, height: 164, alignItems: 'center', justifyContent: 'center' }, donutCenter: { position: 'absolute', width: 92, alignItems: 'center', justifyContent: 'center' }, donutValue: { color: Colors.textPrimary, fontSize: 22, fontWeight: Typography.bold }, donutCenterLabel: { color: Colors.textMuted, fontSize: 10 }, legend: { flex: 1, minWidth: 138, gap: 1 }, legendRow: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 7, paddingHorizontal: 4, borderRadius: BorderRadius.sm }, legendDot: { width: 8, height: 8, borderRadius: 4 }, legendName: { flex: 1, color: Colors.textSecondary, fontSize: 11 }, legendPercent: { width: 43, color: Colors.textPrimary, fontSize: 11, textAlign: 'right', fontVariant: ['tabular-nums'] },
  languageRow: { minHeight: 44, justifyContent: 'center', gap: 5, paddingVertical: 3 }, languageRowTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }, languageName: { color: Colors.textSecondary, fontSize: 12 }, languageCount: { color: Colors.textPrimary, fontSize: 11, fontVariant: ['tabular-nums'] }, barTrack: { height: 6, overflow: 'hidden', borderRadius: 4, backgroundColor: Colors.surfaceHighlight }, barFill: { height: '100%', borderRadius: 4, backgroundColor: Colors.primary }, expandedHint: { color: Colors.textMuted, fontSize: 10 },
  activityChart: { height: 128, flexDirection: 'row', alignItems: 'flex-end', gap: 5, paddingTop: 6 }, activityColumn: { flex: 1, minWidth: 0, height: '100%', alignItems: 'center', justifyContent: 'flex-end', gap: 5 }, activityCount: { color: Colors.textMuted, fontSize: 9, fontVariant: ['tabular-nums'] }, activityTrack: { width: '74%', flex: 1, justifyContent: 'flex-end', overflow: 'hidden', borderRadius: 5, backgroundColor: Colors.surfaceHighlight }, activityBar: { width: '100%', minHeight: 2, borderRadius: 5 }, activityLabel: { color: Colors.textMuted, fontSize: 8 }, chartFootnote: { color: Colors.textMuted, fontSize: 10 }, calendarNote: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingTop: 2 }, calendarNoteText: { color: Colors.textMuted, fontSize: 10 },
  commitSummary: { flexDirection: 'row', alignItems: 'center', gap: 22, paddingVertical: 2 }, commitTotal: { gap: 1 }, commitNumber: { color: Colors.textPrimary, fontSize: 28, lineHeight: 33, fontWeight: Typography.bold, fontVariant: ['tabular-nums'] }, commitSample: { gap: 2 }, sampleNumber: { color: Colors.textSecondary, fontSize: 17, fontWeight: Typography.semiBold, fontVariant: ['tabular-nums'] }, commitBars: { gap: 10 }, commitBarRow: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 25 }, commitRepo: { width: '28%', color: Colors.textSecondary, fontSize: 10 }, commitTrack: { flex: 1, height: 7, overflow: 'hidden', borderRadius: 4, backgroundColor: Colors.surfaceHighlight }, commitFill: { height: '100%', borderRadius: 4, backgroundColor: Colors.accentCyan }, commitValue: { width: 34, color: Colors.textPrimary, fontSize: 10, textAlign: 'right', fontVariant: ['tabular-nums'] }, expandButton: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }, expandCopy: { flex: 1, gap: 2 }, expandTitle: { color: Colors.textPrimary, fontSize: 12, fontWeight: Typography.semiBold }, expandSubtitle: { color: Colors.textMuted, fontSize: 10 }, commitDetails: { gap: 8, paddingTop: 3 }, commitDetailRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 }, detailLabel: { flex: 1, color: Colors.textSecondary, fontSize: 11 }, detailValue: { color: Colors.textPrimary, fontSize: 11, fontVariant: ['tabular-nums'] },
  highlightRow: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 5, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: Colors.border }, highlightIcon: { width: 28, height: 28, alignItems: 'center', justifyContent: 'center', borderRadius: 9, backgroundColor: Colors.primarySubtle }, highlightTitle: { width: '31%', color: Colors.textSecondary, fontSize: 10, fontWeight: Typography.semiBold }, highlightDetail: { flex: 1, color: Colors.textMuted, fontSize: 10, lineHeight: 14 },
  expandCard: { paddingHorizontal: 15, paddingVertical: 4, borderRadius: BorderRadius.lg, borderWidth: 1, borderColor: Colors.cardBorder, backgroundColor: Colors.surface }, expandedList: { gap: 2, paddingBottom: 10 }, projectRow: { gap: 6, paddingVertical: 10, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: Colors.border }, projectHeading: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 }, projectName: { flex: 1, color: Colors.textPrimary, fontSize: 11, fontWeight: Typography.semiBold }, projectCommits: { color: Colors.textMuted, fontSize: 9 }, tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 5 }, languageTag: { paddingHorizontal: 7, paddingVertical: 4, borderRadius: 6, backgroundColor: Colors.primarySubtle }, languageTagText: { color: Colors.primary, fontSize: 9 },
  aboutList: { gap: 1, paddingBottom: 10 }, aboutRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, paddingVertical: 8, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: Colors.border }, aboutLabel: { width: 102, color: Colors.textMuted, fontSize: 10 }, aboutValue: { flex: 1, color: Colors.textSecondary, fontSize: 10, lineHeight: 15 },
  reputation: { minHeight: 54, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 13, borderRadius: BorderRadius.md, backgroundColor: Colors.surfaceSubtle }, reputationIcon: { width: 30, height: 30, alignItems: 'center', justifyContent: 'center', borderRadius: 9, backgroundColor: Colors.surfaceHighlight }, reputationCopy: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }, reputationTitle: { color: Colors.textSecondary, fontSize: 11, fontWeight: Typography.semiBold }, reputationText: { color: Colors.textMuted, fontSize: 10 },
  loadingStack: { gap: 12 }, skeletonIdentity: { height: 62, borderRadius: BorderRadius.lg, backgroundColor: Colors.skeleton }, skeletonMetric: { height: 86, borderRadius: BorderRadius.md, backgroundColor: Colors.skeleton }, skeletonPanel: { height: 230, borderRadius: BorderRadius.lg, backgroundColor: Colors.skeleton }, skeletonPanelShort: { height: 145, borderRadius: BorderRadius.lg, backgroundColor: Colors.skeleton },
  empty: { alignItems: 'flex-start', gap: 9, padding: Spacing.lg, borderRadius: BorderRadius.lg, borderWidth: 1, borderColor: Colors.cardBorder, backgroundColor: Colors.surface }, cardTitle: { color: Colors.textPrimary, fontSize: 14, fontWeight: Typography.semiBold }, quietText: { color: Colors.textMuted, fontSize: 11, lineHeight: 16 }, primaryButton: { minHeight: 44, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 14, borderRadius: BorderRadius.md, backgroundColor: Colors.primary }, primaryButtonText: { color: Colors.textOnPrimary, fontSize: 11, fontWeight: Typography.semiBold }, disabled: { opacity: 0.45 }, notice: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, padding: 11, borderRadius: BorderRadius.md, backgroundColor: Colors.infoSubtle }, noticeWarning: { backgroundColor: Colors.warningSubtle }, noticeText: { flex: 1, color: Colors.textSecondary, fontSize: 11, lineHeight: 15 },
});
