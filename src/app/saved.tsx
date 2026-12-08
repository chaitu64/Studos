import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CommunityPost, StudyResource } from '../types';
import { postService } from '../services/postService';
import { listSavedResources, saveResource } from '../services/resourceApi';
import { resourceReaderRoute } from '../navigation/resourceReader';
import { studentIdeaBookmarksService } from '../services/studentIdeaBookmarksService';
import { getIdeas, StudentIdea } from '../services/ideasService';
import { studentServicesService } from '../services/studentServicesService';
import { studentCommunityService, type StudentProblem, type StudentHelpRequest } from '../services/studentCommunityService';
import { problemInteractionService } from '../services/problemInteractionService';
import { subscribeSavedContentChanges } from '../services/savedContentEvents';
import type { StudentService } from '../services/homeDiscoveryData';
import { ResourceCard } from '../components/home/ResourceCard';
import { subscribeStudyResourceChanges } from '../services/studyResourceEvents';
import { Colors } from '../constants/theme';

type Category = 'All' | 'Ideas' | 'Posts' | 'Builds' | 'Problems' | 'Help Needed' | 'Services' | 'Polls' | 'PDFs';
type Entry = { id: string; category: Exclude<Category, 'All'>; savedAt?: string; title: string; subtitle: string; onOpen: () => void; onRemove: () => Promise<unknown>; resource?: StudyResource };

export default function SavedContentScreen() {
  const [posts, setPosts] = useState<CommunityPost[]>([]); const [resources, setResources] = useState<StudyResource[]>([]);
  const [ideas, setIdeas] = useState<StudentIdea[]>([]); const [services, setServices] = useState<StudentService[]>([]);
  const [problems, setProblems] = useState<StudentProblem[]>([]); const [helpRequests, setHelpRequests] = useState<StudentHelpRequest[]>([]);
  const [savedAt, setSavedAt] = useState<Record<string, string>>({}); const [errors, setErrors] = useState<string[]>([]);
  const [loading, setLoading] = useState(true); const [category, setCategory] = useState<Category>('All'); const [search, setSearch] = useState(false); const [query, setQuery] = useState('');
  const load = useCallback(async () => {
    setLoading(true); setErrors([]);
    const results = await Promise.allSettled([postService.saved(), listSavedResources(), studentIdeaBookmarksService.savedRows(), studentServicesService.savedRows(), problemInteractionService.savedRows(), studentCommunityService.savedHelpRows()]);
    const failures: string[] = [];
    const get = <T,>(index: number, fallback: T): T => { const result = results[index]; if (result.status === 'fulfilled') return result.value as T; failures.push(result.reason instanceof Error ? result.reason.message : 'A saved category could not be loaded.'); return fallback; };
    const savedPosts = get<CommunityPost[]>(0, []); const savedResources = get<StudyResource[]>(1, []);
    const ideaRows = get<{ idea_id: string; created_at: string }[]>(2, []); const serviceRows = get<{ service_id: string; created_at: string }[]>(3, []);
    const problemRows = get<{ problem_id: string; created_at: string }[]>(4, []); const helpRows = get<{ help_request_id: string; created_at: string }[]>(5, []);
    const [ideaResult, serviceResult, problemResult, helpResult] = await Promise.allSettled([
      ideaRows.length ? getIdeas({ ideaIds: ideaRows.map((row) => row.idea_id), limit: 100 }) : Promise.resolve({ items: [] as StudentIdea[] }),
      serviceRows.length ? studentServicesService.list({ ids: serviceRows.map((row) => row.service_id), includeInactive: true }) : Promise.resolve([] as StudentService[]),
      problemRows.length ? studentCommunityService.problemsByIds(problemRows.map((row) => row.problem_id)) : Promise.resolve([] as StudentProblem[]),
      helpRows.length ? studentCommunityService.helpRequestsByIds(helpRows.map((row) => row.help_request_id)) : Promise.resolve([] as StudentHelpRequest[]),
    ]);
    if (ideaResult.status === 'rejected') failures.push(ideaResult.reason instanceof Error ? ideaResult.reason.message : 'Saved ideas could not be loaded.');
    if (serviceResult.status === 'rejected') failures.push(serviceResult.reason instanceof Error ? serviceResult.reason.message : 'Saved services could not be loaded.');
    if (problemResult.status === 'rejected') failures.push(problemResult.reason instanceof Error ? problemResult.reason.message : 'Saved problems could not be loaded.');
    if (helpResult.status === 'rejected') failures.push(helpResult.reason instanceof Error ? helpResult.reason.message : 'Saved help requests could not be loaded.');
    const times: Record<string, string> = {};
    ideaRows.forEach((row) => { times[`idea:${row.idea_id}`] = row.created_at; }); serviceRows.forEach((row) => { times[`service:${row.service_id}`] = row.created_at; });
    problemRows.forEach((row) => { times[`problem:${row.problem_id}`] = row.created_at; }); helpRows.forEach((row) => { times[`help:${row.help_request_id}`] = row.created_at; });
    savedPosts.forEach((row: any) => { times[`post:${row.id}`] = row.savedAt || row.createdAt || ''; }); savedResources.forEach((row: any) => { times[`pdf:${row.id}`] = row.savedAt || row.createdAt || ''; });
    setPosts(savedPosts); setResources(savedResources); setIdeas(ideaResult.status === 'fulfilled' ? ideaResult.value.items : []); setServices(serviceResult.status === 'fulfilled' ? serviceResult.value : []); setProblems(problemResult.status === 'fulfilled' ? problemResult.value : []); setHelpRequests(helpResult.status === 'fulfilled' ? helpResult.value : []); setSavedAt(times); setErrors(failures); setLoading(false);
  }, []);
  useEffect(() => { const timer = setTimeout(() => { void load(); }, 0); return () => clearTimeout(timer); }, [load]);
  useEffect(() => subscribeSavedContentChanges(() => { void load(); }), [load]);
  useEffect(() => subscribeStudyResourceChanges(() => { void load(); }), [load]);
  const entries = useMemo<Entry[]>(() => [
    ...ideas.map((idea) => ({ id: `idea:${idea.id}`, category: 'Ideas' as const, savedAt: savedAt[`idea:${idea.id}`] || idea.createdAt, title: idea.title, subtitle: idea.description, onOpen: () => router.push({ pathname: '/ideahub/[id]', params: { id: idea.id } }), onRemove: () => studentIdeaBookmarksService.toggle(idea.id) })),
    ...posts.map((post) => ({ id: `post:${post.id}`, category: (post.type === 'project' ? 'Builds' : post.type === 'question' ? 'Problems' : post.type === 'event_collab' ? 'Help Needed' : post.type === 'poll' ? 'Polls' : 'Posts') as Exclude<Category, 'All'>, savedAt: savedAt[`post:${post.id}`] || post.createdAt, title: post.title, subtitle: post.content, onOpen: () => router.push({ pathname: '/post/[id]', params: { id: post.id } }), onRemove: () => postService.toggleSave(post.id) })),
    ...problems.map((problem) => ({ id: `problem:${problem.id}`, category: 'Problems' as const, savedAt: savedAt[`problem:${problem.id}`] || problem.createdAt, title: problem.title, subtitle: problem.description, onOpen: () => router.push({ pathname: '/community/[kind]/[id]', params: { kind: 'problem', id: problem.id } }), onRemove: () => problemInteractionService.toggleSaved(problem.id) })),
    ...helpRequests.map((help) => ({ id: `help:${help.id}`, category: 'Help Needed' as const, savedAt: savedAt[`help:${help.id}`] || help.createdAt, title: help.title, subtitle: help.description, onOpen: () => router.push({ pathname: '/community/[kind]/[id]', params: { kind: 'help', id: help.id } }), onRemove: () => studentCommunityService.toggleHelpSaved(help.id) })),
    ...services.map((service) => ({ id: `service:${service.id}`, category: 'Services' as const, savedAt: savedAt[`service:${service.id}`], title: service.title, subtitle: service.description, onOpen: () => router.push({ pathname: '/service/[id]', params: { id: service.id } }), onRemove: () => studentServicesService.toggleSaved(service.id) })),
    ...resources.map((resource) => ({ id: `pdf:${resource.id}`, category: 'PDFs' as const, savedAt: savedAt[`pdf:${resource.id}`] || resource.createdAt, title: resource.title, subtitle: [resource.subject, resource.studyYear ? `Year ${resource.studyYear}` : null, resource.semester ? `Semester ${resource.semester}` : null].filter(Boolean).join(' · '), onOpen: () => router.push(resourceReaderRoute(resource)), onRemove: () => saveResource(resource.id, false), resource })),
  ].sort((a, b) => new Date(b.savedAt || 0).getTime() - new Date(a.savedAt || 0).getTime()), [ideas, posts, problems, helpRequests, resources, services, savedAt]);
  const visible = entries.filter((entry) => (category === 'All' || entry.category === category) && `${entry.title} ${entry.subtitle}`.toLowerCase().includes(query.toLowerCase()));
  const remove = async (entry: Entry) => { try { await entry.onRemove(); await load(); } catch (cause) { setErrors([cause instanceof Error ? cause.message : 'Could not remove bookmark.']); } };
  return <SafeAreaView style={styles.safe}><ScrollView contentContainerStyle={styles.content}>
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow}>{(['All', 'Ideas', 'Posts', 'Builds', 'Problems', 'Help Needed', 'Services', 'Polls', 'PDFs'] as Category[]).map((item) => <Pressable key={item} onPress={() => setCategory(item)} style={[styles.filter, category === item && styles.filterActive]}><Text style={[styles.filterText, category === item && styles.filterTextActive]}>{item}</Text></Pressable>)}</ScrollView>
    <View style={styles.searchRow}>{search ? <><Ionicons name="search-outline" size={17} color="#A5ACBA"/><TextInput accessibilityLabel="Search saved content" value={query} onChangeText={setQuery} placeholder="Search saved content" placeholderTextColor="#7F8797" style={styles.searchInput}/><TouchableOpacity onPress={() => { setSearch(false); setQuery(''); }}><Ionicons name="close" size={18} color="#A5ACBA"/></TouchableOpacity></> : <Pressable onPress={() => setSearch(true)} style={styles.searchTrigger}><Ionicons name="search-outline" size={17} color="#A5ACBA"/><Text style={styles.searchText}>Search saved content</Text></Pressable>}</View>
    {loading ? <View style={styles.state}><ActivityIndicator color={Colors.primary}/></View> : null}
    {!loading && errors.length ? <View style={styles.errorBox}><Text style={styles.error}>{errors[0]}</Text><Pressable onPress={() => void load()}><Text style={styles.retry}>Retry</Text></Pressable></View> : null}
    {!loading && visible.map((entry) => entry.resource
      ? <ResourceCard key={entry.id} compact resource={entry.resource} onOpen={entry.onOpen} onBookmark={() => void remove(entry)} />
      : <View key={entry.id} style={styles.card}><TouchableOpacity onPress={entry.onOpen}><Text style={styles.section}>{entry.category}</Text><Text style={styles.cardTitle}>{entry.title}</Text>{entry.subtitle ? <Text style={styles.cardBody} numberOfLines={3}>{entry.subtitle}</Text> : null}</TouchableOpacity><Pressable accessibilityRole="button" accessibilityLabel={`Remove saved ${entry.category.toLowerCase()}`} onPress={() => void remove(entry)} style={styles.remove}><Ionicons name="bookmark" size={17} color={Colors.primary}/></Pressable></View>)}
    {!loading && visible.length === 0 && !errors.length ? <Text style={styles.empty}>{entries.length ? 'No items in this category.' : 'Nothing saved yet.'}</Text> : null}
  </ScrollView></SafeAreaView>;
}

const styles = StyleSheet.create({ safe: { flex: 1, backgroundColor: '#090B0F' }, content: { padding: 16, paddingBottom: 32 }, heading: { color: '#FFF', fontSize: 22, fontWeight: '800', marginBottom: 12 }, filterRow: { flexDirection: 'row', gap: 7, marginBottom: 11 }, filter: { borderRadius: 18, backgroundColor: '#151923', paddingHorizontal: 13, paddingVertical: 8 }, filterActive: { backgroundColor: '#FF3B30' }, filterText: { color: '#A5ACBA', fontWeight: '600', fontSize: 12 }, filterTextActive: { color: '#FFF' }, searchRow: { minHeight: 38, flexDirection: 'row', gap: 8, alignItems: 'center', borderRadius: 10, backgroundColor: '#121624', paddingHorizontal: 10, marginBottom: 12 }, searchTrigger: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8 }, searchText: { color: '#A5ACBA', fontSize: 13, flex: 1 }, searchInput: { color: '#FFF', flex: 1, paddingVertical: 7 }, section: { color: '#FF7770', fontWeight: '800', fontSize: 10, letterSpacing: .5, marginBottom: 4 }, card: { position: 'relative', backgroundColor: '#121624', borderColor: '#252C3D', borderWidth: 1, borderRadius: 12, padding: 12, paddingRight: 44, marginBottom: 8 }, cardTitle: { color: '#FFF', fontWeight: '700', fontSize: 14 }, cardBody: { color: '#C3C8D2', lineHeight: 18, fontSize: 12, marginTop: 4 }, empty: { color: '#A5ACBA', paddingVertical: 16, fontSize: 13, textAlign: 'center' }, state: { padding: 24, alignItems: 'center' }, error: { color: '#FF8C86', flex: 1, fontSize: 12 }, errorBox: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8 }, retry: { color: '#FF7770', fontWeight: '700' }, remove: { position: 'absolute', right: 9, top: 10, minWidth: 32, minHeight: 32, alignItems: 'center', justifyContent: 'center' } });
