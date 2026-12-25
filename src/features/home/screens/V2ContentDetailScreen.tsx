import React, { useEffect, useState } from 'react';
import { Modal, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { DetailHeader } from '@/components/navigation/Header';
import { HomeFeedItem } from '@/features/home/components/HomeFeedItem';
import { DetailPageSkeleton } from '@/components/ui/Skeleton';
import { Colors } from '@/constants/theme';
import { v2FeedRepository, type V2FeedItem } from '@/services/v2/content/v2FeedRepository';
import { toV2HomeEntry } from '@/services/v2/content/v2FeedAdapter';
import { v2IdeaHubRepository } from '@/services/v2/discovery/v2IdeaHubRepository';
import type { StudentIdea } from '@/services/ideasService';
import { V2CommentThread } from '@/features/home/components/V2CommentThread';
import { V2ProblemSolutions } from '@/features/home/components/V2ProblemSolutions';
import { V2CollaborationPanel } from '@/components/collaboration/V2CollaborationPanel';
import { isV2Enabled } from '@/services/v2/core/v2FeatureFlags';
import { V2_COLLABORATION } from '@/services/v2/collaboration/v2CollaborationFlags';
import { v2ProfileHistoryService } from '@/services/v2/profile/v2ProfileHistoryService';
import { useApp } from '@/context/AppContext';
import { updateStudentIdea } from '@/services/ideasService';

function contentPreviewEnabled() {
  return isV2Enabled('V2_HOME_FEED') || isV2Enabled('V2_IDEA_HUB') || isV2Enabled('V2_SWIPE')
    || isV2Enabled('V2_INTERACTIONS') || isV2Enabled('V2_PROFILE') || V2_COLLABORATION;
}

const requestLabels: Record<NonNullable<StudentIdea['requestStatus']>, string> = {
  pending: 'Collaboration request pending',
  accepted: 'Collaboration request accepted',
  rejected: 'Collaboration request rejected',
  withdrawn: 'Collaboration request withdrawn',
};

function IdeaDetails({ idea }: { idea: StudentIdea }) {
  const metadata = [idea.category, idea.ideaType, idea.stage].filter(Boolean);
  const sections = [
    ['Problem', idea.problemStatement],
    ['Proposed solution', idea.proposedSolution],
    ['Target audience', idea.targetAudience],
  ] as const;
  return <View style={{ marginTop: 16, padding: 18, borderRadius: 18, backgroundColor: Colors.surface, borderWidth: 1, borderColor: Colors.border, gap: 16 }}>
    {metadata.length ? <Text style={{ color: Colors.textSecondary, fontSize: 13 }}>{metadata.join(' · ')}</Text> : null}
    {sections.map(([label, value]) => value ? <View key={label} style={{ gap: 6 }}><Text style={{ color: Colors.textSecondary, fontSize: 11, fontWeight: '700', letterSpacing: 0.8 }}>{label.toUpperCase()}</Text><Text selectable style={{ color: Colors.textPrimary, fontSize: 15, lineHeight: 22 }}>{value}</Text></View> : null)}
    {idea.skillsNeeded.length ? <View style={{ gap: 7 }}><Text style={{ color: Colors.textSecondary, fontSize: 11, fontWeight: '700', letterSpacing: 0.8 }}>REQUIRED SKILLS</Text><Text style={{ color: Colors.textPrimary, fontSize: 14, lineHeight: 21 }}>{idea.skillsNeeded.join(' · ')}</Text></View> : null}
    {idea.rolesNeeded.length ? <View style={{ gap: 7 }}><Text style={{ color: Colors.textSecondary, fontSize: 11, fontWeight: '700', letterSpacing: 0.8 }}>ROLES NEEDED</Text><Text style={{ color: Colors.textPrimary, fontSize: 14, lineHeight: 21 }}>{idea.rolesNeeded.join(' · ')}</Text></View> : null}
    {idea.collaborationOpen || idea.requestStatus ? <Text accessibilityLiveRegion="polite" style={{ color: Colors.primary, fontSize: 13, fontWeight: '600' }}>{idea.requestStatus ? requestLabels[idea.requestStatus] : 'Open to collaborators'}</Text> : null}
  </View>;
}

/** V2 detail route; legacy detail routes never receive V2 IDs. */
export default function V2ContentDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [item, setItem] = useState<V2FeedItem | null>(null);
  const [idea, setIdea] = useState<StudentIdea | null>(null);
  const [ideaDetailsError, setIdeaDetailsError] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [loadedId, setLoadedId] = useState<string | null>(null);
  const { user, refreshAll } = useApp();
  const [editOpen, setEditOpen] = useState(false);
  const [editTitle, setEditTitle] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editBusy, setEditBusy] = useState(false);
  const [editError, setEditError] = useState('');
  const previewEnabled = contentPreviewEnabled();
  useEffect(() => {
    let active = true;
    void Promise.resolve().then(async () => {
      if (!active) return;
      setLoading(true);
      setItem(null); setIdea(null); setIdeaDetailsError(''); setError('');
      if (!previewEnabled) { setError('The V2 content preview is disabled.'); setLoadedId(id || null); setLoading(false); return; }
      if (!id) { setError('Content ID is missing.'); setLoadedId(null); setLoading(false); return; }
      try {
        const result = await v2FeedRepository.detail(id);
        if (!active) return;
        if (result) void v2ProfileHistoryService.recordContentView(id).catch(() => undefined);
        if (result?.content.content_type === 'resource') {
          setItem(null);
          setError('Academic resources must be opened through Study Hub.');
          return;
        }
        setItem(result);
        setError(result ? '' : 'This content is unavailable.');
        if (result?.content.content_type === 'idea') {
          try {
            const details = await v2IdeaHubRepository.detail(id);
            if (active) { setIdea(details); setIdeaDetailsError(details ? '' : 'Some idea details are unavailable.'); }
          } catch (cause) {
            if (active) setIdeaDetailsError(cause instanceof Error ? cause.message : 'Idea details could not be loaded.');
          }
        } else if (active) { setIdea(null); setIdeaDetailsError(''); }
      } catch (cause) {
        if (active) setError(cause instanceof Error ? cause.message : 'Content could not be loaded.');
      } finally {
        if (active) { setLoadedId(id); setLoading(false); }
      }
    });
    return () => { active = false; };
  }, [id, previewEnabled]);
  const routeLoading = loading || loadedId !== (id || null);
  const detailTitle = item ? ({
    post: 'Post', story: 'Story', achievement: 'Achievement', project: 'Project', idea: 'Idea',
    problem: 'Problem', poll: 'Poll', team_opening: 'Team', help_request: 'Help Request',
  } as Record<string, string>)[item.content.content_type] || 'Post' : 'Post';
  const ownsIdea = Boolean(item?.content.content_type === 'idea' && item.content.author_id === user.id && idea);
  const saveIdeaEdit = async () => {
    if (!idea || !ownsIdea || editBusy) return;
    setEditBusy(true); setEditError('');
    try {
      const updated = await updateStudentIdea(idea.id, { title: editTitle, description: editDescription });
      setIdea(updated);
      setItem((current) => current ? { ...current, content: { ...current.content, title: updated.title, description: updated.description } } : current);
      setEditOpen(false);
      await refreshAll();
    } catch (cause) { setEditError(cause instanceof Error ? cause.message : 'Idea could not be updated.'); }
    finally { setEditBusy(false); }
  };
  return <SafeAreaView style={{ flex: 1, backgroundColor: Colors.background }} edges={['top']}>
    <DetailHeader title={detailTitle} />
    <ScrollView contentContainerStyle={{ width: '100%', maxWidth: 840, alignSelf: 'center', paddingHorizontal: 20, paddingBottom: 32 }}>
      {routeLoading ? <DetailPageSkeleton showHeader={false} showImage /> : error ? <Text accessibilityRole="alert" style={{ color: Colors.textPrimary }}>{error}</Text> : item ? <>
        <HomeFeedItem entry={toV2HomeEntry(item)} presentation="detail" onOpen={() => {}} onAuthor={() => router.push(`/student/real/${item.content.author_id}` as never)} />
        {ownsIdea ? <Pressable accessibilityRole="button" onPress={() => { setEditTitle(idea?.title || ''); setEditDescription(idea?.description || ''); setEditError(''); setEditOpen(true); }} style={{ alignSelf: 'flex-start', marginTop: 12, paddingHorizontal: 14, paddingVertical: 10, borderRadius: 12, backgroundColor: Colors.surface, borderWidth: 1, borderColor: Colors.border }}><Text style={{ color: Colors.textPrimary, fontWeight: '600' }}>Edit Idea</Text></Pressable> : null}
        <V2CommentThread contentId={item.content.id} />
        {item.content.content_type === 'problem' && item.problem ? <V2ProblemSolutions problemId={item.content.id} ownerId={item.content.author_id} acceptedSolutionId={item.problem.accepted_solution_id} resolutionStatus={item.problem.resolution_status} /> : null}
        {item.content.content_type === 'idea' && idea ? <IdeaDetails idea={idea}/> : null}
        {item.content.content_type === 'idea' || item.content.content_type === 'project' || item.content.content_type === 'problem' || item.content.content_type === 'team_opening' ? <V2CollaborationPanel route={{ source: 'v2', id: item.content.id, contentType: item.content.content_type }} /> : null}
        {ideaDetailsError ? <Text accessibilityRole="alert" style={{ color: Colors.textSecondary, marginTop: 12 }}>{ideaDetailsError}</Text> : null}
      </> : null}
    </ScrollView>
    <Modal visible={editOpen} transparent animationType="slide" onRequestClose={() => { if (!editBusy) setEditOpen(false); }}>
      <View style={{ flex: 1, justifyContent: 'center', padding: 20, backgroundColor: 'rgba(0,0,0,0.72)' }}><View style={{ width: '100%', maxWidth: 560, alignSelf: 'center', padding: 20, gap: 12, borderRadius: 18, backgroundColor: Colors.surface }}>
        <Text style={{ color: Colors.textPrimary, fontSize: 18, fontWeight: '700' }}>Edit Idea</Text>
        <TextInput accessibilityLabel="Idea title" value={editTitle} onChangeText={setEditTitle} maxLength={160} placeholder="Title" placeholderTextColor={Colors.textMuted} style={{ color: Colors.textPrimary, borderWidth: 1, borderColor: Colors.border, borderRadius: 10, padding: 12 }} />
        <TextInput accessibilityLabel="Idea description" value={editDescription} onChangeText={setEditDescription} maxLength={5000} multiline placeholder="Description" placeholderTextColor={Colors.textMuted} style={{ minHeight: 120, color: Colors.textPrimary, borderWidth: 1, borderColor: Colors.border, borderRadius: 10, padding: 12, textAlignVertical: 'top' }} />
        {editError ? <Text accessibilityRole="alert" style={{ color: Colors.error }}>{editError}</Text> : null}
        <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 10 }}><Pressable disabled={editBusy} onPress={() => setEditOpen(false)} style={{ padding: 12 }}><Text style={{ color: Colors.textSecondary }}>Cancel</Text></Pressable><Pressable accessibilityRole="button" disabled={editBusy || !editTitle.trim()} onPress={() => void saveIdeaEdit()} style={{ padding: 12, borderRadius: 10, backgroundColor: Colors.primary, opacity: editBusy || !editTitle.trim() ? .55 : 1 }}><Text style={{ color: Colors.textOnPrimary, fontWeight: '700' }}>{editBusy ? 'Saving…' : 'Save changes'}</Text></Pressable></View>
      </View></View>
    </Modal>
  </SafeAreaView>;
}
