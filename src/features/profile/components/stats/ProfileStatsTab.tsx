import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Animated, Linking, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { Ionicons } from '@expo/vector-icons';
import { BorderRadius, Colors, Typography } from '@/constants/theme';
import { createOwnerPortfolioProject } from '@/features/profile/services/portfolioApi';
import { githubPortfolioRepository, type GitHubRepository, type GitHubSnapshot } from '@/features/profile/services/githubPortfolioRepository';

const DAY = 24 * 60 * 60 * 1000;
const number = (value: unknown) => typeof value === 'number' && Number.isFinite(value) ? new Intl.NumberFormat().format(value) : '0';
const LANGUAGE_COLORS: Record<string, string> = {
  JavaScript: '#F1E05A', Python: '#3572A5', TypeScript: '#3178C6', HTML: '#E34C26', 'Jupyter Notebook': '#DA5B0B', Unclassified: '#666666',
  Java: '#B07219', Kotlin: '#A97BFF', Swift: '#F05138', Go: '#00ADD8', Rust: '#DEA584', C: '#555555', 'C++': '#F34B7D', 'C#': '#178600', PHP: '#4F5D95', Ruby: '#701516', Dart: '#00B4AB', CSS: '#663399', Shell: '#89E051', Vue: '#41B883', Svelte: '#FF3E00', Jupyter: '#DA5B0B',
};
const colorFor = (language: string) => LANGUAGE_COLORS[language] || '#8B8B95';
const syncMessages: Record<string, string> = {
  cooldown: 'GitHub was synced recently. Try again when the refresh is available.', invalid_link: 'Check the GitHub URL in Edit Profile and try again.',
  not_found: 'That GitHub account could not be found. Check the URL in Edit Profile.', rate_limited: 'GitHub is limiting requests right now. Try again later.',
  incomplete: 'GitHub returned partial data. Your saved analytics are still available.', unavailable: 'GitHub analytics are temporarily unavailable. Try again later.',
  storage: 'Your analytics could not be saved. Try again shortly.', superseded: 'A newer GitHub sync replaced this request. Refresh the analytics.',
};
type SortMode = 'recommended' | 'stars' | 'recent' | 'alphabetical';
type Props = {
  mode: 'owner' | 'public'; profileUserId?: string; githubUrl?: string | null; onEditGithub?: () => void;
  projectCount?: number; importedRepositoryIds?: number[]; publicProjects?: GitHubRepository[]; onProjectsImported?: () => void;
};
type LanguageSlice = { language: string; repositories: number; percentage: number; color: string };

function buildLanguageSlices(languages: Record<string, number> | null | undefined, repositoryCount: number): LanguageSlice[] {
  const counts = Object.entries(languages || {}).map(([language, repositories]) => ({ language, repositories: Math.max(0, Number(repositories) || 0) })).filter((item) => item.repositories > 0);
  const classified = counts.reduce((sum, item) => sum + item.repositories, 0);
  const unclassified = Math.max(0, repositoryCount - classified);
  if (unclassified) counts.push({ language: 'Unclassified', repositories: unclassified });
  if (!counts.length && repositoryCount > 0) counts.push({ language: 'Unclassified', repositories: repositoryCount });
  const denominator = Math.max(repositoryCount, counts.reduce((sum, item) => sum + item.repositories, 0));
  return counts.sort((a, b) => b.repositories - a.repositories).map((item) => ({ ...item, percentage: denominator ? item.repositories / denominator * 100 : 0, color: colorFor(item.language) }));
}

function relativeTime(value?: string | null) {
  if (!value) return 'Not synchronized';
  const date = new Date(value); const timestamp = date.getTime();
  if (!Number.isFinite(timestamp)) return 'Not synchronized';
  const minutes = Math.max(0, Math.floor((Date.now() - timestamp) / 60000));
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60); if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24); if (days < 30) return `${days}d ago`;
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: date.getFullYear() === new Date().getFullYear() ? undefined : 'numeric' });
}

function githubNameFromUrl(value?: string | null) {
  if (!value) return '';
  try { return new URL(/^https?:\/\//i.test(value) ? value : `https://${value}`).pathname.split('/').filter(Boolean)[0] || ''; }
  catch { return ''; }
}

function defaultRepositorySort(a: GitHubRepository, b: GitHubRepository) {
  return Number(a.fork) - Number(b.fork) || b.stars - a.stars || Date.parse(b.updated_at || '') - Date.parse(a.updated_at || '') || a.name.localeCompare(b.name);
}

export function ProfileStatsTab({ mode, profileUserId, githubUrl, onEditGithub, projectCount = 0, importedRepositoryIds = [], publicProjects = [], onProjectsImported }: Props) {
  const owner = mode === 'owner'; const userId = profileUserId || '';
  const [snapshot, setSnapshot] = useState<GitHubSnapshot | null>(null); const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<'sync' | 'publish' | 'import' | null>(null); const [message, setMessage] = useState('');
  const [browserOpen, setBrowserOpen] = useState(false); const [search, setSearch] = useState(''); const [browserLanguage, setBrowserLanguage] = useState('All Languages');
  const [sortMode, setSortMode] = useState<SortMode>('recommended'); const [selected, setSelected] = useState<number[]>([]); const [selectedLanguage, setSelectedLanguage] = useState('All Languages');
  const didAutoSync = useRef(new Set<string>()); const [chartOpacity] = useState(() => new Animated.Value(0)); const [chartScale] = useState(() => new Animated.Value(.94));

  const load = useCallback(async (refresh = false) => {
    if (!userId) { setSnapshot(null); setLoading(false); return null; }
    if (!refresh) setLoading(true);
    try { const next = await githubPortfolioRepository.snapshot(userId, refresh); setSnapshot(next); return next; }
    catch { setMessage('GitHub analytics could not be loaded. Please try again.'); return null; }
    finally { setLoading(false); }
  }, [userId]);

  useEffect(() => {
    let active = true;
    void githubPortfolioRepository.snapshot(userId).then(async (next) => {
      if (!active) return;
      setSnapshot(next);
      const fetched = next?.fetched_at ? Date.parse(next.fetched_at) : 0;
      if (owner && userId && next && fetched > 0 && Date.now() - fetched > DAY && !didAutoSync.current.has(userId)) {
        didAutoSync.current.add(userId);
        try {
          const result = await githubPortfolioRepository.sync();
          if (result.status === 'synced') { const fresh = await githubPortfolioRepository.snapshot(userId, true); if (active) setSnapshot(fresh); }
          else if (result.status !== 'cooldown' && active) setMessage(syncMessages[result.status] || 'GitHub analytics could not be refreshed.');
        } catch { if (active) setMessage('GitHub analytics could not be refreshed. Your saved data is still available.'); }
      }
    }).catch(() => { if (active) setMessage('GitHub analytics could not be loaded. Please try again.'); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [owner, userId]);

  const sync = async () => {
    if (!owner || busy) return;
    setBusy('sync'); setMessage('');
    try {
      const result = await githubPortfolioRepository.sync();
      if (result.status === 'synced') await load(true);
      else if (result.status === 'cooldown') setMessage(result.retry_at ? `Refresh available ${relativeTime(result.retry_at)}.` : syncMessages.cooldown);
      else setMessage(syncMessages[result.status] || 'GitHub analytics could not be refreshed.');
    } catch { setMessage('GitHub analytics could not be refreshed. Your saved data is still available.'); }
    finally { setBusy(null); }
  };

  const togglePublished = async () => {
    if (!owner || busy || !snapshot) return;
    setBusy('publish'); setMessage('');
    try { await githubPortfolioRepository.publish(!snapshot.published); setSnapshot({ ...snapshot, published: !snapshot.published }); }
    catch { setMessage('Analytics visibility could not be updated. Please try again.'); }
    finally { setBusy(null); }
  };

  const repos = useMemo(() => owner ? snapshot?.repositories || [] : publicProjects, [owner, publicProjects, snapshot?.repositories]);
  const slices = useMemo(() => buildLanguageSlices(snapshot?.analytics?.languages, repos.length || snapshot?.analytics?.public_repos || 0), [repos.length, snapshot?.analytics]);
  const languages = useMemo(() => [...new Set([...slices.map((item) => item.language), ...repos.map((repo) => repo.language).filter((language): language is string => Boolean(language))])].sort((a, b) => a.localeCompare(b)), [repos, slices]);
  const visibleRepositories = useMemo(() => {
    const matching = repos.filter((repo) => selectedLanguage === 'All Languages' || (selectedLanguage === 'Unclassified' ? !repo.language : repo.language === selectedLanguage));
    return [...matching].sort(defaultRepositorySort).slice(0, 3);
  }, [repos, selectedLanguage]);
  const browserRepositories = useMemo(() => {
    const term = search.trim().toLocaleLowerCase();
    const matching = repos.filter((repo) => (browserLanguage === 'All Languages' || (browserLanguage === 'Unclassified' ? !repo.language : repo.language === browserLanguage)) && (!term || `${repo.name} ${repo.full_name} ${repo.description || ''} ${repo.language || ''}`.toLocaleLowerCase().includes(term)));
    if (sortMode === 'stars') return matching.sort((a, b) => b.stars - a.stars || defaultRepositorySort(a, b));
    if (sortMode === 'recent') return matching.sort((a, b) => Date.parse(b.updated_at || '') - Date.parse(a.updated_at || '') || defaultRepositorySort(a, b));
    if (sortMode === 'alphabetical') return matching.sort((a, b) => a.name.localeCompare(b.name));
    return matching.sort(defaultRepositorySort);
  }, [browserLanguage, repos, search, sortMode]);

  useEffect(() => { chartOpacity.setValue(0); chartScale.setValue(.94); Animated.parallel([Animated.timing(chartOpacity, { toValue: 1, duration: 480, useNativeDriver: true }), Animated.spring(chartScale, { toValue: 1, speed: 16, bounciness: 5, useNativeDriver: true })]).start(); }, [chartOpacity, chartScale, slices.length]);

  const addProject = async (repo: GitHubRepository) => {
    if (!owner || !userId || busy || typeof repo.id !== 'number' || importedRepositoryIds.includes(repo.id)) return;
    if (projectCount >= 3) { setMessage('Your featured portfolio supports up to three projects.'); return; }
    setBusy('import'); setMessage('');
    try {
      await createOwnerPortfolioProject(userId, { title: repo.name, summary: repo.description || '', project_url: repo.html_url, source_type: 'github', github_repository_id: repo.id, github_repository_full_name: repo.full_name, technologies: repo.language ? [repo.language] : [] });
      onProjectsImported?.();
    } catch { setMessage('This repository could not be added to your portfolio.'); }
    finally { setBusy(null); }
  };
  const importSelected = async () => {
    if (!owner || !userId || busy || !selected.length) return;
    const availableSlots = Math.max(0, 3 - projectCount);
    if (selected.length > availableSlots) { setMessage(`Select up to ${availableSlots} more project${availableSlots === 1 ? '' : 's'} for your portfolio.`); return; }
    setBusy('import'); setMessage('');
    try {
      const chosen = repos.filter((repo) => typeof repo.id === 'number' && selected.includes(repo.id) && !importedRepositoryIds.includes(repo.id));
      for (const repo of chosen) await createOwnerPortfolioProject(userId, { title: repo.name, summary: repo.description || '', project_url: repo.html_url, source_type: 'github', github_repository_id: repo.id!, github_repository_full_name: repo.full_name, technologies: repo.language ? [repo.language] : [] });
      setBrowserOpen(false); setSelected([]); onProjectsImported?.();
    } catch { setMessage('Selected projects could not be imported. Your existing projects were kept.'); }
    finally { setBusy(null); }
  };
  const openBrowser = (language = 'All Languages') => { setSearch(''); setBrowserLanguage(language); setSortMode('recommended'); setSelected([]); setBrowserOpen(true); };

  if (loading) return <View style={styles.loading}><ActivityIndicator color={Colors.primary}/><Text style={styles.muted}>Loading GitHub portfolio…</Text></View>;
  if (!owner && snapshot && !snapshot.published) return null;
  if (!owner && (!snapshot?.published || !snapshot.analytics) && !publicProjects.length && !githubUrl) return null;
  if (owner && !githubUrl && !snapshot) return <View style={styles.empty}><Text style={styles.muted}>Add a GitHub profile URL to display your analytics and projects.</Text><Pressable onPress={onEditGithub} style={styles.outlineButton}><Text style={styles.actionText}>Edit Profile</Text></Pressable></View>;

  const analyticsVisible = Boolean(snapshot?.analytics && (owner || snapshot.published));
  const analytics = analyticsVisible ? snapshot!.analytics : null;
  const repoCount = analytics?.public_repos || repos.length;
  const openUrl = (url: string) => { if (url) void Linking.openURL(url); };

  return <View style={styles.root}>
    {analytics || snapshot?.username || repos.length || githubUrl ? <View style={styles.card}>
      <View style={styles.header}><View style={styles.githubIcon}><Ionicons name="logo-github" size={22} color={Colors.textPrimary}/></View><View style={styles.headerCopy}><Text style={styles.username}>@{snapshot?.username || githubNameFromUrl(githubUrl) || repos[0]?.full_name.split('/')[0] || 'GitHub'}</Text>{snapshot?.fetched_at ? <Text style={styles.synced}>Updated {relativeTime(snapshot.fetched_at)}</Text> : null}</View><Pressable accessibilityRole="link" accessibilityLabel="Open GitHub profile" onPress={() => openUrl(githubUrl || `https://github.com/${encodeURIComponent(snapshot?.username || repos[0]?.full_name.split('/')[0] || '')}`)} style={styles.iconButton}><Ionicons name="open-outline" size={18} color={Colors.primary}/></Pressable></View>
      {analytics ? <View style={styles.metricGrid}>{[
        { label: 'Repositories', value: analytics.public_repos, icon: 'folder-open-outline' as const }, { label: 'Stars', value: analytics.stars, icon: 'star-outline' as const },
        { label: 'Forks', value: analytics.forks, icon: 'git-network-outline' as const }, { label: 'Followers', value: analytics.followers, icon: 'people-outline' as const },
      ].map((metric) => <View key={metric.label} style={styles.metric}><View style={styles.metricTitle}><Ionicons name={metric.icon} size={14} color={Colors.primary}/><Text style={styles.metricLabel}>{metric.label}</Text></View><Text style={styles.metricValue}>{number(metric.value)}</Text></View>)}</View> : null}
      {slices.length ? <View style={styles.chartSection}><View style={styles.sectionHead}><Text style={styles.sectionTitle}>Languages</Text><Text style={styles.sectionHint}>Repositories by primary language</Text></View><View style={styles.chartLayout}>
        <Animated.View style={{ opacity: chartOpacity, transform: [{ scale: chartScale }] }}><DonutChart slices={slices} total={repoCount} selectedLanguage={selectedLanguage} onReset={() => setSelectedLanguage('All Languages')}/></Animated.View>
        <View style={styles.legend}>{slices.map((slice) => <Pressable key={slice.language} accessibilityRole="button" accessibilityState={{ selected: selectedLanguage === slice.language }} onPress={() => setSelectedLanguage(selectedLanguage === slice.language ? 'All Languages' : slice.language)} style={[styles.legendRow, selectedLanguage === slice.language && styles.legendSelected]}><View style={[styles.legendSwatch, { backgroundColor: slice.color }]}/><Text numberOfLines={1} style={styles.legendName}>{slice.language}</Text><Text style={styles.legendCount}>{slice.repositories} · {slice.percentage.toFixed(0)}%</Text></Pressable>)}</View>
      </View>{selectedLanguage !== 'All Languages' ? <Pressable accessibilityRole="button" onPress={() => setSelectedLanguage('All Languages')} style={styles.resetLanguage}><Ionicons name="close-circle-outline" size={14} color={Colors.primary}/><Text style={styles.actionText}>All Languages</Text></Pressable> : null}</View> : null}
      {owner ? <View style={styles.ownerControls}><Pressable accessibilityRole="button" disabled={Boolean(busy)} onPress={() => void sync()} style={styles.control}><Ionicons name="refresh" size={15} color={Colors.primary}/><Text style={styles.actionText}>{busy === 'sync' ? 'Refreshing…' : 'Refresh Analytics'}</Text></Pressable><Pressable accessibilityRole="button" disabled={!snapshot?.repositories.length} onPress={() => openBrowser()} style={styles.control}><Ionicons name="add-circle-outline" size={16} color={Colors.primary}/><Text style={styles.actionText}>Import Projects</Text></Pressable>{snapshot?.analytics ? <Pressable accessibilityRole="switch" accessibilityState={{ checked: Boolean(snapshot.published) }} disabled={Boolean(busy)} onPress={() => void togglePublished()} style={styles.control}><Ionicons name={snapshot?.published ? 'eye-outline' : 'eye-off-outline'} size={15} color={Colors.primary}/><Text style={styles.actionText}>{snapshot?.published ? 'Analytics Public' : 'Show Analytics Publicly'}</Text></Pressable> : null}</View> : null}
      {message ? <Text accessibilityRole="alert" style={styles.error}>{message}</Text> : null}
    </View> : owner ? <View style={styles.empty}><Text style={styles.muted}>Sync your GitHub account to display analytics.</Text><Pressable accessibilityRole="button" disabled={Boolean(busy)} onPress={() => void sync()} style={styles.primary}>{busy === 'sync' ? <ActivityIndicator color={Colors.textOnPrimary}/> : <Text style={styles.primaryText}>Sync Now</Text>}</Pressable>{message ? <Text style={styles.error}>{message}</Text> : null}</View> : null}

    {repos.length ? <View style={styles.projectsSection}><View style={styles.projectsHead}><View><Text style={styles.projectsTitle}>GitHub Projects <Text style={styles.projectsCount}>({number(repos.length)})</Text></Text>{selectedLanguage !== 'All Languages' ? <Text style={styles.projectsSubtitle}>Filtered by {selectedLanguage}</Text> : null}</View><Pressable accessibilityRole="button" onPress={() => openBrowser(selectedLanguage)} style={styles.viewAll}><Text style={styles.actionText}>View All Projects</Text><Ionicons name="chevron-forward" size={15} color={Colors.primary}/></Pressable></View>
      {visibleRepositories.length ? visibleRepositories.map((repo) => <RepositoryCard key={`${repo.id ?? repo.full_name}`} repo={repo} owner={owner} imported={typeof repo.id === 'number' && importedRepositoryIds.includes(repo.id)} busy={busy === 'import'} onAdd={() => void addProject(repo)}/>) : <Text style={styles.muted}>No repositories match this language.</Text>}
    </View> : null}

    <RepositoryBrowser visible={browserOpen} repositories={browserRepositories} languages={languages} selectedLanguage={browserLanguage} onLanguage={setBrowserLanguage} query={search} onQuery={setSearch} sortMode={sortMode} onSort={setSortMode} selected={selected} onSelected={setSelected} owner={owner} importedIds={importedRepositoryIds} projectCount={projectCount} busy={busy === 'import'} onAdd={(repo) => void addProject(repo)} onImport={() => void importSelected()} onClose={() => setBrowserOpen(false)}/>
  </View>;
}

function DonutChart({ slices, total, selectedLanguage, onReset }: { slices: LanguageSlice[]; total: number; selectedLanguage: string; onReset: () => void }) {
  const size = 152; const stroke = 16; const radius = (size - stroke) / 2; const circumference = 2 * Math.PI * radius;
  return <Pressable accessibilityRole="button" accessibilityLabel={`${number(total)} repositories. Tap to show all languages.`} onPress={onReset} style={styles.donutWrap}>
    <Svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
      <Circle cx={size / 2} cy={size / 2} r={radius} stroke={Colors.surfaceHighlight} strokeWidth={stroke} fill="none"/>
      {slices.map((slice, index) => {
        const arc = Math.max(0, circumference * slice.percentage / 100); const currentOffset = slices.slice(0, index).reduce((sum, item) => sum + circumference * item.percentage / 100, 0);
        return <Circle key={slice.language} cx={size / 2} cy={size / 2} r={radius} stroke={slice.color} strokeWidth={selectedLanguage === slice.language || selectedLanguage === 'All Languages' ? stroke : stroke - 5} strokeDasharray={`${arc} ${circumference - arc}`} strokeDashoffset={-currentOffset} strokeLinecap="butt" fill="none" rotation="-90" origin={`${size / 2}, ${size / 2}`}/>;
      })}
    </Svg>
    <View pointerEvents="none" style={styles.donutCenter}><Text style={styles.donutTotal}>{number(total)}</Text><Text style={styles.donutCaption}>repositories</Text></View>
  </Pressable>;
}

function RepositoryCard({ repo, owner, imported, busy, onAdd }: { repo: GitHubRepository; owner: boolean; imported: boolean; busy: boolean; onAdd: () => void }) {
  const language = repo.language || 'Unclassified';
  return <View style={styles.projectCard}>
    <View style={styles.projectTop}><View style={styles.repositoryIcon}><Ionicons name="book-outline" size={17} color={Colors.primary}/></View><View style={styles.projectCopy}><Text numberOfLines={1} style={styles.repositoryName}>{repo.name}</Text>{repo.fork ? <View style={styles.forkBadge}><Ionicons name="git-branch-outline" size={11} color={Colors.textMuted}/><Text style={styles.forkText}>Fork</Text></View> : null}</View><Pressable accessibilityRole="link" accessibilityLabel={`Open ${repo.full_name} on GitHub`} disabled={!repo.html_url} onPress={() => { if (repo.html_url) void Linking.openURL(repo.html_url); }} style={styles.projectExternal}><Ionicons name="open-outline" size={16} color={Colors.primary}/></Pressable></View>
    {repo.description ? <Text numberOfLines={3} style={styles.projectDescription}>{repo.description}</Text> : null}
    <View style={styles.projectMeta}><View style={styles.languageMeta}><View style={[styles.languageDot, { backgroundColor: colorFor(language) }]}/><Text numberOfLines={1} style={styles.projectMetaText}>{language}</Text></View><Text style={styles.projectMetaText}>★ {number(repo.stars)}</Text><Text style={styles.projectMetaText}>⑂ {number(repo.forks)}</Text><Text numberOfLines={1} style={styles.projectUpdated}>{repo.updated_at ? `Updated ${relativeTime(repo.updated_at)}` : 'Update time unavailable'}</Text></View>
    {owner ? <Pressable accessibilityRole="button" disabled={imported || busy || repo.id == null} onPress={onAdd} style={[styles.addProject, (imported || busy || repo.id == null) && styles.addProjectDisabled]}><Ionicons name={imported ? 'checkmark-circle-outline' : 'add-circle-outline'} size={15} color={imported ? Colors.textMuted : Colors.primary}/><Text style={[styles.addProjectText, imported && styles.addProjectMuted]}>{imported ? 'Added to Portfolio' : 'Add to Portfolio'}</Text></Pressable> : null}
  </View>;
}

function RepositoryBrowser({ visible, repositories, languages, selectedLanguage, onLanguage, query, onQuery, sortMode, onSort, selected, onSelected, owner, importedIds, projectCount, busy, onAdd, onImport, onClose }: {
  visible: boolean; repositories: GitHubRepository[]; languages: string[]; selectedLanguage: string; onLanguage: (value: string) => void; query: string; onQuery: (value: string) => void; sortMode: SortMode; onSort: (value: SortMode) => void; selected: number[]; onSelected: React.Dispatch<React.SetStateAction<number[]>>; owner: boolean; importedIds: number[]; projectCount: number; busy: boolean; onAdd: (repo: GitHubRepository) => void; onImport: () => void; onClose: () => void;
}) {
  const options: { id: SortMode; label: string }[] = [{ id: 'recommended', label: 'Recommended' }, { id: 'stars', label: 'Most stars' }, { id: 'recent', label: 'Recently updated' }, { id: 'alphabetical', label: 'A–Z' }];
  return <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}><View style={styles.scrim}><View style={styles.browser}><View style={styles.browserHeader}><View><Text style={styles.projectsTitle}>GitHub Projects</Text><Text style={styles.muted}>{repositories.length} repositories</Text></View><Pressable accessibilityRole="button" accessibilityLabel="Close projects" onPress={onClose} style={styles.iconButton}><Ionicons name="close" size={21} color={Colors.textSecondary}/></Pressable></View>
    <TextInput accessibilityLabel="Search repositories" value={query} onChangeText={onQuery} placeholder="Search repositories" placeholderTextColor={Colors.textMuted} style={styles.search}/>
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow}>{['All Languages', ...languages].map((language) => <Pressable key={language} accessibilityRole="button" accessibilityState={{ selected: selectedLanguage === language }} onPress={() => onLanguage(language)} style={[styles.filterChip, selectedLanguage === language && styles.filterSelected]}><Text style={[styles.filterText, selectedLanguage === language && styles.filterTextSelected]}>{language}</Text></Pressable>)}</ScrollView>
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.sortRow}>{options.map((option) => <Pressable key={option.id} accessibilityRole="button" accessibilityState={{ selected: sortMode === option.id }} onPress={() => onSort(option.id)} style={[styles.sortChip, sortMode === option.id && styles.sortSelected]}><Text style={[styles.sortText, sortMode === option.id && styles.sortTextSelected]}>{option.label}</Text></Pressable>)}</ScrollView>
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.browserList}>{repositories.map((repo) => <View key={`${repo.id ?? repo.full_name}`} style={styles.browserRepo}><View style={{ flex: 1 }}><RepositoryCard repo={repo} owner={owner} imported={typeof repo.id === 'number' && importedIds.includes(repo.id)} busy={busy} onAdd={() => onAdd(repo)}/></View>{owner && typeof repo.id === 'number' && !importedIds.includes(repo.id) ? <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: selected.includes(repo.id), disabled: projectCount + selected.length >= 3 && !selected.includes(repo.id) }} disabled={projectCount + selected.length >= 3 && !selected.includes(repo.id)} onPress={() => onSelected((ids) => ids.includes(repo.id!) ? ids.filter((id) => id !== repo.id) : [...ids, repo.id!])} style={styles.selectRepo}><Ionicons name={selected.includes(repo.id) ? 'checkbox' : 'square-outline'} size={20} color={selected.includes(repo.id) ? Colors.primary : Colors.textMuted}/></Pressable> : null}</View>)}{!repositories.length ? <Text style={styles.muted}>No repositories match your search.</Text> : null}</ScrollView>
    {owner ? <Pressable accessibilityRole="button" disabled={!selected.length || busy} onPress={onImport} style={[styles.primary, (!selected.length || busy) && styles.disabled]}>{busy ? <ActivityIndicator color={Colors.textOnPrimary}/> : <Text style={styles.primaryText}>Add selected to Portfolio ({selected.length})</Text>}</Pressable> : null}
  </View></View></Modal>;
}

const styles = StyleSheet.create({
  root: { gap: 12 }, loading: { minHeight: 58, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  card: { gap: 12, padding: 13, borderRadius: BorderRadius.lg, borderWidth: 1, borderColor: Colors.cardBorder, backgroundColor: Colors.surface },
  header: { minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 9 }, githubIcon: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center', borderRadius: 11, backgroundColor: Colors.surfaceHighlight }, headerCopy: { flex: 1, gap: 2 }, username: { color: Colors.textPrimary, fontSize: 15, fontWeight: Typography.semiBold }, synced: { color: Colors.textMuted, fontSize: 10 }, iconButton: { minWidth: 40, minHeight: 40, alignItems: 'center', justifyContent: 'center' },
  metricGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 }, metric: { width: '48%', flexGrow: 1, minWidth: 112, gap: 4, padding: 9, borderRadius: 10, borderWidth: 1, borderColor: Colors.cardBorder, backgroundColor: Colors.surfaceElevated }, metricTitle: { flexDirection: 'row', alignItems: 'center', gap: 5 }, metricLabel: { color: Colors.textMuted, fontSize: 10 }, metricValue: { color: Colors.textPrimary, fontSize: 19, lineHeight: 23, fontWeight: Typography.bold, fontVariant: ['tabular-nums'] },
  chartSection: { gap: 7, paddingTop: 3 }, sectionHead: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 5 }, sectionTitle: { color: Colors.textPrimary, fontSize: 12, fontWeight: Typography.semiBold }, sectionHint: { color: Colors.textMuted, fontSize: 9 }, chartLayout: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 }, donutWrap: { width: 152, height: 152, alignItems: 'center', justifyContent: 'center' }, donutCenter: { position: 'absolute', alignItems: 'center', justifyContent: 'center' }, donutTotal: { color: Colors.textPrimary, fontSize: 21, lineHeight: 25, fontWeight: Typography.bold }, donutCaption: { color: Colors.textMuted, fontSize: 9 }, legend: { flex: 1, minWidth: 0, gap: 1 }, legendRow: { minHeight: 25, flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 4, borderRadius: 5 }, legendSelected: { backgroundColor: Colors.surfaceHighlight }, legendSwatch: { width: 7, height: 7, borderRadius: 4 }, legendName: { flex: 1, minWidth: 0, color: Colors.textSecondary, fontSize: 9 }, legendCount: { color: Colors.textMuted, fontSize: 8, fontVariant: ['tabular-nums'] }, resetLanguage: { minHeight: 28, alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 5 },
  ownerControls: { flexDirection: 'row', flexWrap: 'wrap', gap: 2, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: Colors.border, paddingTop: 4 }, control: { minHeight: 34, flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 5 }, actionText: { color: Colors.primary, fontSize: 10, fontWeight: Typography.semiBold }, error: { color: Colors.warning, fontSize: 10, lineHeight: 15 },
  projectsSection: { gap: 8 }, projectsHead: { minHeight: 34, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }, projectsTitle: { color: Colors.textPrimary, fontSize: 14, fontWeight: Typography.semiBold }, projectsCount: { color: Colors.textMuted, fontSize: 12, fontWeight: Typography.medium }, projectsSubtitle: { color: Colors.textMuted, fontSize: 10, marginTop: 2 }, viewAll: { minHeight: 38, flexDirection: 'row', alignItems: 'center', gap: 2, paddingHorizontal: 3 },
  projectCard: { gap: 7, padding: 11, borderRadius: 12, borderWidth: 1, borderColor: Colors.cardBorder, backgroundColor: Colors.surface }, projectTop: { flexDirection: 'row', alignItems: 'center', gap: 8 }, repositoryIcon: { width: 30, height: 30, alignItems: 'center', justifyContent: 'center', borderRadius: 9, backgroundColor: Colors.primarySubtle }, projectCopy: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 6 }, repositoryName: { flexShrink: 1, color: Colors.textPrimary, fontSize: 12, fontWeight: Typography.semiBold }, forkBadge: { flexDirection: 'row', alignItems: 'center', gap: 2, paddingHorizontal: 5, paddingVertical: 2, borderRadius: 8, backgroundColor: Colors.surfaceHighlight }, forkText: { color: Colors.textMuted, fontSize: 8 }, projectExternal: { width: 34, height: 34, alignItems: 'center', justifyContent: 'center' }, projectDescription: { color: Colors.textSecondary, fontSize: 10, lineHeight: 15 }, projectMeta: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 9 }, languageMeta: { maxWidth: '38%', flexDirection: 'row', alignItems: 'center', gap: 4 }, languageDot: { width: 7, height: 7, borderRadius: 4 }, projectMetaText: { color: Colors.textMuted, fontSize: 9 }, projectUpdated: { flex: 1, minWidth: 66, color: Colors.textMuted, fontSize: 9, textAlign: 'right' }, addProject: { minHeight: 31, alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 3 }, addProjectDisabled: { opacity: .7 }, addProjectText: { color: Colors.primary, fontSize: 10, fontWeight: Typography.semiBold }, addProjectMuted: { color: Colors.textMuted },
  empty: { gap: 8, padding: 12, borderRadius: 12, borderWidth: 1, borderColor: Colors.cardBorder, backgroundColor: Colors.surface }, outlineButton: { minHeight: 34, alignSelf: 'flex-start', justifyContent: 'center', paddingHorizontal: 7 }, primary: { minHeight: 42, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, paddingHorizontal: 12, borderRadius: 10, backgroundColor: Colors.primary }, primaryText: { color: Colors.textOnPrimary, fontSize: 11, fontWeight: Typography.semiBold }, muted: { color: Colors.textMuted, fontSize: 10, lineHeight: 15 }, disabled: { opacity: .45 },
  scrim: { flex: 1, justifyContent: 'flex-end', backgroundColor: Colors.overlay }, browser: { width: '100%', maxWidth: 720, height: '94%', alignSelf: 'center', gap: 8, padding: 14, paddingBottom: 24, borderTopLeftRadius: 20, borderTopRightRadius: 20, backgroundColor: Colors.surfaceElevated }, browserHeader: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }, search: { minHeight: 42, paddingHorizontal: 11, color: Colors.textPrimary, borderWidth: 1, borderColor: Colors.border, borderRadius: 10, backgroundColor: Colors.surface }, filterRow: { gap: 5, paddingVertical: 2 }, filterChip: { minHeight: 29, justifyContent: 'center', paddingHorizontal: 9, borderRadius: 15, borderWidth: 1, borderColor: Colors.border }, filterSelected: { borderColor: Colors.primary, backgroundColor: Colors.primarySubtle }, filterText: { color: Colors.textMuted, fontSize: 9 }, filterTextSelected: { color: Colors.primary }, sortRow: { gap: 4 }, sortChip: { minHeight: 27, justifyContent: 'center', paddingHorizontal: 7, borderRadius: 8, backgroundColor: Colors.surface }, sortSelected: { backgroundColor: Colors.surfaceHighlight }, sortText: { color: Colors.textMuted, fontSize: 9 }, sortTextSelected: { color: Colors.textPrimary }, browserList: { gap: 7, paddingBottom: 6 }, browserRepo: { flexDirection: 'row', alignItems: 'center', gap: 3 }, selectRepo: { width: 36, minHeight: 46, alignItems: 'center', justifyContent: 'center' },
});
