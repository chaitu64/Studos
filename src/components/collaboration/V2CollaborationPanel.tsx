import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { Colors } from '../../constants/theme';
import { Skeleton, SkeletonGroup } from '../ui/Skeleton';
import { useV2Collaboration } from '../../hooks/v2/useV2Collaboration';
import { useAuth } from '../../context/AuthContext';
import { V2_COLLABORATION } from '../../services/v2/collaboration/v2CollaborationFlags';
import { v2CollaborationAdapter } from '../../services/v2/collaboration/v2CollaborationAdapter';
import { v2CollaborationRepository, type CollaborationTarget, type ConfirmedCollaborator, type PublicApplicantProfile } from '../../services/v2/collaboration/v2CollaborationRepository';

const statusLabels = { pending: 'Request pending', accepted: 'Request accepted', rejected: 'Request declined', withdrawn: 'Request withdrawn' } as const;

export function V2CollaborationPanel({ route }: { route: CollaborationTarget }) {
  const { session } = useAuth();
  const safeRoute = V2_COLLABORATION ? route : null;
  const { availability, request, incoming, loading, error, runGuarded } = useV2Collaboration(safeRoute);
  const [profiles, setProfiles] = useState<PublicApplicantProfile[]>([]);
  const [collaborators, setCollaborators] = useState<ConfirmedCollaborator[] | null>(null);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [roleDraft, setRoleDraft] = useState('');
  const [messageDraft, setMessageDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [groupConversationId, setGroupConversationId] = useState<string | null>(null);
  const perform = async (operation: () => Promise<unknown>) => {
    if (busy) return;
    setBusy(true); setActionError(null);
    try { await runGuarded(operation); setMessageDraft(''); }
    catch (cause) { setActionError(cause instanceof Error ? cause.message : 'The request could not be saved.'); }
    finally { setBusy(false); }
  };
  const incomingKey = useMemo(() => incoming.map((row) => row.applicant_id).join(','), [incoming]);

  const openGroup = async () => {
    if (!safeRoute || busy) return;
    setBusy(true); setActionError(null);
    try {
      const conversationId = await v2CollaborationRepository.openCollaborationGroup(safeRoute);
      if (!conversationId) throw new Error('The owner has not opened the collaboration group yet.');
      setGroupConversationId(conversationId);
      router.push(`/chat/${conversationId}` as never);
    } catch (cause) { setActionError(cause instanceof Error ? cause.message : 'The collaboration group could not be opened.'); }
    finally { setBusy(false); }
  };

  useEffect(() => {
    let active = true;
    if (!safeRoute || !incoming.length) { Promise.resolve().then(() => { if (active) { setProfiles([]); setProfileError(null); } }); }
    else v2CollaborationRepository.applicantProfiles(incoming.map((row) => row.applicant_id))
      .then((rows) => { if (active) { setProfiles(rows); setProfileError(null); } })
      .catch((cause: unknown) => { if (active) setProfileError(cause instanceof Error ? cause.message : 'Public applicant profiles could not be loaded.'); });
    if (!safeRoute) { Promise.resolve().then(() => { if (active) setCollaborators(null); }); return () => { active = false; }; }
    v2CollaborationRepository.confirmedCollaborators({ ...safeRoute, id: safeRoute.id.startsWith('opening:v2:') ? safeRoute.id.slice('opening:v2:'.length) : safeRoute.id.startsWith('v2:') ? safeRoute.id.slice(3) : safeRoute.id })
      .then((rows) => { if (active) setCollaborators(rows); })
      .catch(() => { if (active) setCollaborators(null); });
    const isOwner = availability?.content.author_id === session?.user.id;
    const accepted = incoming.some((row) => row.applicant_id === session?.user.id && row.status === 'accepted');
    if (!isOwner && accepted) v2CollaborationRepository.openCollaborationGroup(safeRoute).then((id) => { if (active) setGroupConversationId(id); }).catch(() => undefined);
    return () => { active = false; };
  }, [safeRoute, incoming, incomingKey, availability, session?.user.id]);

  if (!V2_COLLABORATION) return null;
  const box = { marginTop: 16, padding: 18, borderRadius: 18, backgroundColor: Colors.surface, borderWidth: 1, borderColor: Colors.border, gap: 12 } as const;
  if (loading) return (
    <View style={box} accessibilityLabel="Loading collaboration details">
      <SkeletonGroup style={{ gap: 10 }}>
        <Skeleton width="42%" height={15} phase={0} />
        <Skeleton width="76%" height={11} phase={0.08} />
        <Skeleton width="54%" height={11} phase={0.16} />
        <Skeleton width="100%" height={42} borderRadius={10} phase={0.24} style={{ marginTop: 4 }} />
      </SkeletonGroup>
    </View>
  );
  if (error) return <View style={box}><Text accessibilityRole="alert" style={{ color: Colors.textPrimary }}>Collaboration information unavailable.</Text><Text style={{ color: Colors.textSecondary }}>{error}</Text></View>;
  if (!availability) return <View style={box}><Text style={{ color: Colors.textSecondary }}>This collaboration record is unavailable to your account.</Text></View>;

  const skills = availability.requiredSkills;
  const ownStatus = request ? statusLabels[request.status] : 'No request';
  const isOwner = availability.content.author_id === session?.user.id;
  return <View style={box}>
    <Text style={{ color: Colors.textPrimary, fontSize: 16, fontWeight: '700' }}>Collaboration</Text>
    {availability.teamTitle ? <Text style={{ color: Colors.textPrimary }}>Team: {availability.teamTitle}</Text> : null}
    <Text accessibilityLiveRegion="polite" style={{ color: Colors.textSecondary }}>{availability.open ? 'Accepting requests' : availability.reason === 'deadline_passed' ? 'Application deadline passed' : 'Not currently accepting requests'}</Text>
    <Text style={{ color: Colors.textSecondary }}>Your status: {ownStatus}</Text>
    {availability.roles.length ? <Text style={{ color: Colors.textPrimary }}>Roles: {availability.roles.join(' · ')}</Text> : null}
    {skills.length ? <Text style={{ color: Colors.textPrimary }}>Required skills: {skills.join(' · ')}</Text> : null}
    {availability.positions !== null ? <Text style={{ color: Colors.textSecondary }}>Positions listed: {availability.positions}</Text> : null}
    {availability.deadline ? <Text style={{ color: Colors.textSecondary }}>Deadline: {new Date(availability.deadline).toLocaleDateString()}</Text> : null}
    {request?.message ? <Text style={{ color: Colors.textSecondary }}>Your message: {request.message}</Text> : null}
    {!isOwner && availability.open && (!request || request.status === 'rejected' || request.status === 'withdrawn') ? <>
      <TextInput accessibilityLabel="Requested collaboration role" value={roleDraft} onChangeText={setRoleDraft} placeholder="Role you are interested in (optional)" placeholderTextColor={Colors.textMuted} maxLength={200} style={{ color: Colors.textPrimary, borderWidth: 1, borderColor: Colors.border, borderRadius: 10, padding: 10 }} />
      <TextInput accessibilityLabel="Collaboration request message" value={messageDraft} onChangeText={setMessageDraft} placeholder="Prepare a short introduction (optional)" placeholderTextColor={Colors.textMuted} multiline maxLength={1000} style={{ color: Colors.textPrimary, borderWidth: 1, borderColor: Colors.border, borderRadius: 10, padding: 10, minHeight: 64, textAlignVertical: 'top' }} />
    </> : null}
    {!isOwner && (request?.status === 'pending' || (availability.open && request?.status !== 'accepted')) ? <Pressable accessibilityRole="button" accessibilityState={{ disabled: busy }} disabled={busy} onPress={() => void perform(() => request?.status === 'pending'
      ? v2CollaborationRepository.withdraw(request.id)
      : v2CollaborationAdapter.submit(route, roleDraft.trim() || null, messageDraft.trim() || null))}
      style={{ alignSelf: 'flex-start', paddingVertical: 10, paddingHorizontal: 14, borderRadius: 12, backgroundColor: Colors.background, borderWidth: 1, borderColor: Colors.border, opacity: busy ? 0.65 : 1 }}>
      <Text style={{ color: Colors.textSecondary, fontWeight: '600' }}>{busy ? 'Saving…' : request?.status === 'pending' ? 'Withdraw request' : 'Send request'}</Text>
    </Pressable> : null}
    {actionError ? <Text accessibilityRole="alert" style={{ color: Colors.error }}>{actionError}</Text> : null}
    {(isOwner && incoming.some((row) => row.status === 'accepted')) || request?.status === 'accepted' ? <View style={{ gap: 6, marginTop: 4 }}>
      <Text style={{ color: Colors.textSecondary }}>Accepted collaborators can discuss this content together in a private group chat controlled by you.</Text>
      <Pressable accessibilityRole="button" disabled={busy} onPress={() => void openGroup()} style={{ alignSelf: 'flex-start', paddingVertical: 10, paddingHorizontal: 14, borderRadius: 12, backgroundColor: Colors.primary, opacity: busy ? 0.65 : 1 }}>
        <Text style={{ color: Colors.textOnPrimary, fontWeight: '600' }}>{busy ? 'Opening…' : groupConversationId ? 'Open collaboration group' : isOwner ? 'Create collaboration group' : 'Open collaboration group'}</Text>
      </Pressable>
      {!isOwner && !groupConversationId ? <Text style={{ color: Colors.textMuted, fontSize: 11 }}>Waiting for the post owner to create the group.</Text> : null}
    </View> : null}
    {collaborators !== null ? <View style={{ gap: 5 }}><Text style={{ color: Colors.textSecondary }}>Confirmed collaborators visible to your account: {collaborators.length}</Text>{collaborators.map((collaborator) => <Text key={`${collaborator.relationship}:${collaborator.userId}`} style={{ color: Colors.textSecondary }}>{collaborator.role}</Text>)}</View> : null}
    {isOwner && incoming.length ? <View style={{ gap: 10, marginTop: 4 }}>
      <Text style={{ color: Colors.textPrimary, fontWeight: '700' }}>Request history, recent ({incoming.length})</Text>
      {incoming.map((row) => {
        const profile = profiles.find((person) => person.authUserId === row.applicant_id);
        return <View key={row.id} style={{ padding: 12, borderRadius: 12, borderWidth: 1, borderColor: Colors.border, gap: 5 }}>
          <Text style={{ color: Colors.textPrimary, fontWeight: '600' }}>{profile?.displayName || 'Applicant'}</Text>
          <Text style={{ color: Colors.textSecondary }}>{statusLabels[row.status]}</Text>
          {row.requested_role ? <Text style={{ color: Colors.textSecondary }}>Requested role: {row.requested_role}</Text> : null}
          {row.message ? <Text style={{ color: Colors.textSecondary }}>{row.message}</Text> : null}
          {profile?.publicProfileSkills.length ? <Text style={{ color: Colors.textSecondary }}>Skills listed on public profile: {profile.publicProfileSkills.join(' · ')}</Text> : null}
          {row.status === 'pending' ? <View style={{ flexDirection: 'row', gap: 10 }}>
            <Pressable accessibilityRole="button" disabled={busy} onPress={() => void perform(() => v2CollaborationRepository.review(row.id, true))}><Text style={{ color: Colors.primary }}>{busy ? 'Saving…' : 'Accept'}</Text></Pressable>
            <Pressable accessibilityRole="button" disabled={busy} onPress={() => void perform(() => v2CollaborationRepository.review(row.id, false))}><Text style={{ color: Colors.textSecondary }}>Reject</Text></Pressable>
          </View> : null}
        </View>;
      })}
      {profileError ? <Text accessibilityRole="alert" style={{ color: Colors.textSecondary }}>{profileError}</Text> : null}
    </View> : null}
  </View>;
}
