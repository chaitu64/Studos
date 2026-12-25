import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { formatAcademicInfo } from '@/utils/academicDisplay';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { Colors, Typography } from '@/constants/theme';
import { FeedCardSkeleton } from '@/components/ui/Skeleton';
import { v2TeamRepository, type V2OwnedTeam, type V2TeamMembership, type V2TeamOpening } from '@/services/v2/teams/v2TeamRepository';
import { v2CollaborationRepository, type CollaborationRequest, type PublicApplicantProfile } from '@/services/v2/collaboration/v2CollaborationRepository';
import { v2TeamOpeningRepository } from '@/services/v2/content/v2TeamOpeningRepository';
import { v2OpenToTeamsRepository, type TeamInvitation } from '@/services/v2/teams/v2OpenToTeamsRepository';
import { useAuth } from '@/context/AuthContext';

type TeamRow = { team: V2OwnedTeam; owner: boolean; role: string };
type ReviewRow = { request: CollaborationRequest; profile?: PublicApplicantProfile; opening: V2TeamOpening };

export function MyTeamsExperience({ searchTerm = '' }: { searchTerm?: string }) {
  const { session } = useAuth();
  const [teams, setTeams] = useState<TeamRow[]>([]);
  const [openings, setOpenings] = useState<V2TeamOpening[]>([]);
  const [reviews, setReviews] = useState<ReviewRow[]>([]);
  const [invitations, setInvitations] = useState<TeamInvitation[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const [owned, memberships, inviteRows] = await Promise.all([v2TeamRepository.ownedTeams(), v2TeamRepository.myMemberships(), v2OpenToTeamsRepository.invitations()]);
      setInvitations(inviteRows.filter(invite => invite.recipient_id === session?.user.id));
      const ownerIds = new Set(owned.map((team) => team.id));
      const merged = new Map<string, TeamRow>();
      owned.forEach((team) => merged.set(team.id, { team, owner: true, role: 'Owner' }));
      const joined = memberships.filter((row): row is V2TeamMembership & { team: NonNullable<V2TeamMembership['team']> } => Boolean(row.team));
      joined.forEach((row) => { if (!merged.has(row.team_id)) merged.set(row.team_id, { team: { ...row.team, payload: {}, created_at: row.joined_at, updated_at: row.joined_at }, owner: ownerIds.has(row.team_id), role: row.role || 'Member' }); });
      const rows = [...merged.values()];
      setTeams(rows);
      const teamIds = rows.map((row) => row.team.id);
      const roles = await v2TeamRepository.openings(teamIds);
      setOpenings(roles);
      const ownedRoles = roles.filter((role) => rows.some((row) => row.team.id === role.teamId && row.owner));
      const incoming = await Promise.all(ownedRoles.map(async (opening) => ({ opening, page: await v2CollaborationRepository.incoming(opening.contentId) })));
      const pending = incoming.flatMap(({ opening, page }) => page.rows.filter((request) => request.status === 'pending').map((request) => ({ request, opening })));
      const profiles = await v2CollaborationRepository.applicantProfiles(pending.map((item) => item.request.applicant_id));
      const profileMap = new Map(profiles.map((profile) => [profile.authUserId, profile]));
      setReviews(pending.map((item) => ({ ...item, profile: profileMap.get(item.request.applicant_id) })));
    } catch (cause) {
      if (__DEV__) console.warn('[My Teams] Workspace load failed.', cause);
      setError('Your teams could not be loaded. Please try again.');
    } finally { setLoading(false); }
  }, [session?.user.id]);

  useEffect(() => { const timer = setTimeout(() => { void load(); }, 0); return () => clearTimeout(timer); }, [load]);

  const filteredTeams = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    return teams.filter(({ team }) => !term || [team.title, JSON.stringify(team.payload || {})].join(' ').toLowerCase().includes(term));
  }, [teams, searchTerm]);
  const reviewsByTeam = useMemo(() => {
    const map = new Map<string, ReviewRow[]>();
    reviews.forEach((row) => { const group = map.get(row.opening.teamId) || []; group.push(row); map.set(row.opening.teamId, group); });
    return map;
  }, [reviews]);

  const decide = async (row: ReviewRow, accept: boolean) => {
    if (busy) return;
    setBusy(row.request.id); setError('');
    try { await v2CollaborationRepository.review(row.request.id, accept); await load(); }
    catch (cause) { if (__DEV__) console.warn('[My Teams] Application decision failed.', cause); setError('The application decision could not be saved. Please try again.'); }
    finally { setBusy(''); }
  };
  const closeOpening = async (opening: V2TeamOpening) => {
    if (busy) return;
    setBusy(opening.contentId); setError('');
    try { await v2TeamOpeningRepository.close(opening.contentId); await load(); }
    catch (cause) { if (__DEV__) console.warn('[My Teams] Closing recruitment failed.', cause); setError('Recruitment could not be closed. Please try again.'); }
    finally { setBusy(''); }
  };
  const respondToInvitation = async (invitation: TeamInvitation, accept: boolean) => {
    if (busy) return;
    setBusy(invitation.id); setError('');
    try { await v2OpenToTeamsRepository.respond(invitation.id, accept); await load(); }
    catch (cause) { if (__DEV__) console.warn('[My Teams] Invitation response failed.', cause); setError('The invitation response could not be saved. Please refresh and retry.'); }
    finally { setBusy(''); }
  };

  if (loading) return <ScrollView style={styles.root} contentContainerStyle={styles.list}><FeedCardSkeleton count={2} /></ScrollView>;
  if (error && !teams.length) return <View style={styles.state}><Text accessibilityRole="alert" style={styles.error}>{error}</Text><Pressable accessibilityRole="button" onPress={() => void load()} style={styles.secondary}><Text style={styles.secondaryText}>Retry</Text></Pressable></View>;

  return <ScrollView style={styles.root} contentContainerStyle={styles.list} keyboardShouldPersistTaps="handled">
    {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
    {invitations.filter(invite => invite.status === 'pending').length ? <View style={styles.teamCard}>
      <Text style={styles.sectionTitle}>Team invitations</Text>
      {invitations.filter(invite => invite.status === 'pending').map(invite => <View key={invite.id} style={styles.applicant}>
        <Text style={styles.applicantName}>{invite.team_title || 'Team'} · {invite.proposed_role}</Text>
        <Text style={styles.muted}>Invited by {invite.sender_name || 'Team leader'}</Text>
        <Text style={styles.description}>{invite.message}</Text>
        {invite.project_summary ? <Text style={styles.muted}>{invite.project_summary}</Text> : null}
        <View style={styles.applicantActions}>
          <Pressable accessibilityRole="button" disabled={Boolean(busy)} onPress={() => void respondToInvitation(invite, false)} style={styles.secondary}><Text style={styles.secondaryText}>Decline</Text></Pressable>
          <Pressable accessibilityRole="button" disabled={Boolean(busy)} onPress={() => void respondToInvitation(invite, true)} style={styles.primary}>{busy === invite.id ? <ActivityIndicator color="#fff"/> : <Text style={styles.primaryText}>Accept invitation</Text>}</Pressable>
        </View>
      </View>)}
    </View> : null}
    {filteredTeams.map(({ team, owner, role }) => {
      const teamRoles = openings.filter((opening) => opening.teamId === team.id);
      const teamReviews = reviewsByTeam.get(team.id) || [];
      const payload = team.payload && typeof team.payload === 'object' ? team.payload as Record<string, unknown> : {};
      return <View key={team.id} style={styles.teamCard}>
        <View style={styles.teamHead}><View style={styles.teamIcon}><Ionicons name="people" size={19} color={Colors.primary}/></View><View style={styles.teamTitleWrap}><Text style={styles.teamTitle}>{team.title}</Text><Text style={styles.muted}>{role} · {team.visibility === 'private' ? 'Private team' : 'Public team'}</Text></View><Pressable accessibilityRole="button" accessibilityLabel={`Open ${team.title}`} onPress={() => router.push(`/teams/${team.id}` as never)} style={styles.openTeam}><Text style={styles.openTeamText}>Open</Text></Pressable></View>
        {typeof payload.project_title === 'string' ? <Text style={styles.project}>{payload.project_title}</Text> : null}
        {typeof payload.project_description === 'string' ? <Text style={styles.description}>{payload.project_description}</Text> : null}
        <View style={styles.metadata}><Text style={styles.meta}>{typeof payload.event_name === 'string' && payload.event_name ? payload.event_name : 'No event'}</Text><Text style={styles.meta}>{typeof payload.team_size === 'number' ? `Team size ${payload.team_size}` : 'Team size not specified'}</Text></View>
        <View style={styles.rolesHeader}><Text style={styles.sectionTitle}>Open positions</Text>{owner && teamReviews.length > 0 ? <Text style={styles.count}>{teamReviews.length} pending application{teamReviews.length === 1 ? '' : 's'}</Text> : null}</View>
        {teamRoles.length ? teamRoles.map((opening) => {
          const applicants = teamReviews.filter((row) => row.opening.contentId === opening.contentId);
          return <View key={opening.contentId} style={styles.openingRow}><View style={styles.openingCopy}><Text style={styles.openingTitle}>{opening.openingTitle}</Text><Text style={styles.muted}>{opening.positionsAvailable} seat{opening.positionsAvailable === 1 ? '' : 's'} · {opening.status}</Text>{opening.requiredSkills?.length ? <Text style={styles.meta}>Skills: {opening.requiredSkills.join(', ')}</Text> : null}</View>{owner && opening.status === 'open' ? <Pressable accessibilityRole="button" accessibilityLabel={`Close recruitment for ${opening.openingTitle}`} disabled={Boolean(busy)} onPress={() => void closeOpening(opening)} style={styles.closeRole}><Ionicons name={busy === opening.contentId ? 'hourglass-outline' : 'close-circle-outline'} size={19} color={Colors.textMuted}/></Pressable> : null}
            {applicants.length ? applicants.map((applicant) => <View key={applicant.request.id} style={styles.applicant}><Text style={styles.applicantName}>{applicant.profile?.displayName || 'Applicant'} · {applicant.request.requested_role || opening.openingTitle}</Text><Text style={styles.muted}>{formatAcademicInfo({ college: applicant.profile?.college, degree: applicant.profile?.degree, branch: applicant.profile?.branch }) || 'Public profile details not provided'}</Text><Text style={styles.description}>{applicant.request.message}</Text><View style={styles.applicantActions}><Pressable accessibilityRole="button" disabled={Boolean(busy)} onPress={() => void decide(applicant, false)} style={styles.secondary}><Text style={styles.secondaryText}>Decline</Text></Pressable><Pressable accessibilityRole="button" disabled={Boolean(busy)} onPress={() => void decide(applicant, true)} style={styles.primary}>{busy === applicant.request.id ? <ActivityIndicator color="#FFFFFF"/> : <Text style={styles.primaryText}>Accept</Text>}</Pressable></View></View>) : null}
          </View>;
        }) : <Text style={styles.muted}>No active recruitment positions.</Text>}
      </View>;
    })}
    {!filteredTeams.length ? <View style={styles.state}><Ionicons name="people-outline" size={28} color={Colors.textMuted}/><Text style={styles.emptyTitle}>{teams.length ? 'No teams match your search' : 'No teams yet'}</Text><Text style={styles.muted}>{teams.length ? 'Try a different team, project, event, or role.' : 'Teams you create or join will appear here.'}</Text></View> : null}
  </ScrollView>;
}

const styles = StyleSheet.create({
  root: { flex: 1 }, list: { paddingBottom: 24, gap: 12 }, state: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 24 },
  teamCard: { borderRadius: 18, backgroundColor: Colors.card, borderWidth: 1, borderColor: Colors.cardBorder, padding: 16, gap: 12 }, teamHead: { flexDirection: 'row', alignItems: 'center', gap: 10 }, teamIcon: { width: 42, height: 42, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: Colors.surfaceElevated, borderWidth: 1, borderColor: Colors.border }, teamTitleWrap: { flex: 1, minWidth: 0 }, teamTitle: { color: Colors.textPrimary, fontSize: 17, fontWeight: Typography.bold }, more: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center' },
  project: { color: Colors.textPrimary, fontSize: 15, fontWeight: Typography.semiBold }, openTeam: { minHeight: 38, paddingHorizontal: 14, justifyContent: 'center', borderRadius: 10, borderWidth: 1, borderColor: Colors.border }, openTeamText: { color: Colors.primary, fontSize: 12, fontWeight: Typography.semiBold }, description: { color: Colors.textSecondary, fontSize: 13, lineHeight: 19 }, metadata: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 }, meta: { color: Colors.textMuted, fontSize: 11 }, rolesHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginTop: 4 }, sectionTitle: { color: Colors.textPrimary, fontWeight: Typography.semiBold, fontSize: 13 }, count: { color: Colors.primary, fontSize: 11, fontWeight: Typography.bold }, openingRow: { borderRadius: 13, backgroundColor: Colors.surfaceElevated, borderWidth: 1, borderColor: Colors.border, padding: 12, gap: 8 }, openingCopy: { gap: 4 }, openingTitle: { color: Colors.textPrimary, fontSize: 14, fontWeight: Typography.semiBold }, closeRole: { position: 'absolute', right: 6, top: 4, width: 40, height: 40, alignItems: 'center', justifyContent: 'center' }, applicant: { borderTopWidth: 1, borderTopColor: Colors.divider, paddingTop: 10, gap: 6 }, applicantName: { color: Colors.textPrimary, fontSize: 13, fontWeight: Typography.semiBold }, applicantActions: { flexDirection: 'row', gap: 8 }, teamActions: { flexDirection: 'row', gap: 8, marginTop: 2 }, secondary: { flex: 1, minHeight: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 11, backgroundColor: Colors.surfaceHighlight, borderWidth: 1, borderColor: Colors.border }, primary: { flex: 1, minHeight: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 11, backgroundColor: Colors.primary }, secondaryText: { color: Colors.textPrimary, fontSize: 12, fontWeight: Typography.semiBold }, primaryText: { color: Colors.textOnPrimary, fontSize: 12, fontWeight: Typography.bold }, error: { color: Colors.error, padding: 8 }, muted: { color: Colors.textMuted, fontSize: 12, lineHeight: 18 }, emptyTitle: { color: Colors.textPrimary, fontSize: 17, fontWeight: Typography.bold }, createLink: { minHeight: 46, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }, createLinkText: { color: Colors.primary, fontWeight: Typography.semiBold },
});
