import React, { useCallback, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { formatCollege } from '@/utils/academicDisplay';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import Constants from 'expo-constants';
import { Avatar } from '@/components/ui/Avatar';
import { ListRowSkeleton } from '@/components/ui/Skeleton';
import { Colors, Typography } from '@/constants/theme';
import { useApp } from '@/context/AppContext';
import { useAuth } from '@/context/AuthContext';
import { authService } from '@/services/shared/auth/authService';
import { chatRequestsEnabled, chatService } from '@/services/shared/messaging/chatService';
import { requireSupabase } from '@/services/shared/supabase';
import { v2ProfileManagementRepository } from '@/services/v2/profile/v2ProfileManagementRepository';
import type { Json } from '@/types/v2Database.generated';
import { submitIssueReport } from '@/services/issueReportService';
import type { IssueReportCategory } from '@/types/issueReport';
import { appAlert } from '@/utils/appAlert';
import { SETTINGS_DESTINATIONS, type SettingsDestinationId } from '@/features/profile/config/settingsDestinations';

const recordPath = (kind: string, filter?: string) => router.push({ pathname: '/settings/records', params: { kind, filter } } as never);
const preferenceRows: { key: string; label: string; description: string }[] = [
  { key: 'push_notifications', label: 'Push notifications', description: 'Allow registered devices to receive chat push alerts.' },
  { key: 'notify_messages', label: 'Messages', description: 'Notify me about new messages.' },
  { key: 'notify_message_previews', label: 'Message previews', description: 'Show message text in push alerts. Off by default.' },
  { key: 'notify_collaborations', label: 'Collaboration requests', description: 'Notify me about requests on my ideas and problems.' },
  { key: 'notify_team_requests', label: 'Team requests', description: 'Notify me about team applications and invitations.' },
  { key: 'notify_services', label: 'Service requests', description: 'Notify me when students contact me about a service.' },
  { key: 'notify_followers', label: 'New followers', description: 'Notify me when a student follows me.' },
  { key: 'notify_reactions', label: 'Reactions', description: 'Notify me about likes, sparks and upvotes.' },
  { key: 'notify_comments', label: 'Comments', description: 'Notify me about comments on my content.' },
];

export default function SettingsScreen() {
  const { user } = useApp();
  const { session } = useAuth();
  const [preferences, setPreferences] = useState<Record<string, Json>>({});
  const [privacy, setPrivacy] = useState<{ profile_visibility: string; portfolio_public: boolean; allow_comments: boolean; allow_team_invitations: boolean } | null>(null);
  const [allowChatRequests, setAllowChatRequests] = useState(true);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [signOutOpen, setSignOutOpen] = useState(false);
  const [securityOpen, setSecurityOpen] = useState(false);
  const [signOutBusy, setSignOutBusy] = useState(false);
  const [signOutError, setSignOutError] = useState('');
  const [emailOpen, setEmailOpen] = useState(false);
  const [newEmail, setNewEmail] = useState('');
  const [emailSaving, setEmailSaving] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportCategory, setReportCategory] = useState<IssueReportCategory>('Bug / Working Issue');
  const [reportTitle, setReportTitle] = useState('');
  const [reportDescription, setReportDescription] = useState('');
  const [reportSaving, setReportSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(false);
    const results = await Promise.allSettled([
      v2ProfileManagementRepository.readPreferences(),
      v2ProfileManagementRepository.readPrivacy(),
      chatRequestsEnabled ? chatService.requestPreference() : Promise.resolve(true),
    ]);
    if (results[0].status === 'fulfilled') setPreferences(results[0].value);
    if (results[1].status === 'fulfilled' && results[1].value) setPrivacy({ profile_visibility: results[1].value.profile_visibility || 'public', portfolio_public: results[1].value.portfolio_public === true, allow_comments: results[1].value.allow_comments !== false, allow_team_invitations: results[1].value.allow_team_invitations !== false });
    if (results[2].status === 'fulfilled') setAllowChatRequests(results[2].value);
    setLoadError(results.some(result => result.status === 'rejected'));
    setLoading(false);
  }, []);
  useFocusEffect(useCallback(() => { void load(); }, [load]));

  const updatePreference = async (key: string, value: boolean | string) => {
    const previous = preferences;
    setPreferences(current => ({ ...current, [key]: value })); setBusy(key);
    try { await v2ProfileManagementRepository.updatePreferences({ [key]: value }); }
    catch { setPreferences(previous); appAlert('Preference not saved', 'Please check your connection and try again.'); }
    finally { setBusy(null); }
  };
  const updatePrivacy = async (key: keyof NonNullable<typeof privacy>, value: boolean | string) => {
    if (!privacy) return;
    const previous = privacy;
    const updated = { ...privacy, [key]: value };
    setPrivacy(updated); setBusy(key);
    try {
      await v2ProfileManagementRepository.updatePrivacy({
        profile_visibility: key === 'profile_visibility' ? value as 'public' | 'private' : undefined,
        portfolio_public: key === 'portfolio_public' ? value as boolean : undefined,
        allow_comments: key === 'allow_comments' ? value as boolean : undefined,
        allow_team_invitations: key === 'allow_team_invitations' ? value as boolean : undefined,
      });
    } catch { setPrivacy(previous); appAlert('Privacy setting not saved', 'Please check your connection and try again.'); }
    finally { setBusy(null); }
  };
  const changeEmail = async () => {
    const email = newEmail.trim();
    if (!email || !email.includes('@')) { appAlert('Check email address', 'Enter a valid email address.'); return; }
    setEmailSaving(true);
    try {
      const { error } = await requireSupabase().auth.updateUser({ email });
      if (error) throw error;
      setEmailOpen(false); setNewEmail('');
      appAlert('Check your inbox', 'Supabase sent a verification link to your new email address.');
    } catch (cause) { if (__DEV__) console.warn('[Settings] Email change failed.', cause); appAlert('Email not changed', 'Supabase could not start the email change. Please check the address and try again.'); }
    finally { setEmailSaving(false); }
  };
  const signOut = async () => {
    if (signOutBusy) return;
    setSignOutBusy(true);
    setSignOutError('');
    try {
      const { error } = await authService.signOut();
      if (error) throw error;
      setSignOutOpen(false);
      router.replace('/login');
    } catch {
      setSignOutError('Could not log out. Please check your connection and try again.');
    } finally { setSignOutBusy(false); }
  };
  const signOutOthers = async () => {
    setBusy('sessions');
    try { const { error } = await requireSupabase().auth.signOut({ scope: 'others' }); if (error) throw error; appAlert('Sessions cleared', 'Other active sessions have been signed out.'); }
    catch (cause) { if (__DEV__) console.warn('[Settings] Other sessions sign-out failed.', cause); appAlert('Could not sign out other sessions', 'Please check your connection and try again.'); }
    finally { setBusy(null); }
  };
  const submitProfileReport = async () => {
    setReportSaving(true);
    try {
      await submitIssueReport({ category: reportCategory, title: reportTitle, description: reportDescription, screen: 'Profile' });
      setReportOpen(false); setReportTitle(''); setReportDescription('');
      appAlert('Submitted', 'Your report was sent to StudOS support.');
    } catch (cause) { appAlert('Report not submitted', cause instanceof Error ? cause.message : 'Please try again.'); }
    finally { setReportSaving(false); }
  };
  const toggleChat = async (value: boolean) => {
    const previous = allowChatRequests; setAllowChatRequests(value); setBusy('chat');
    try { await chatService.setRequestPreference(value); }
    catch (cause) { if (__DEV__) console.warn('[Settings] Message request preference update failed.', cause); setAllowChatRequests(previous); appAlert('Message setting not saved', 'Please check your connection and try again.'); }
    finally { setBusy(null); }
  };

  const openDestination = (id: SettingsDestinationId) => {
    const destination = SETTINGS_DESTINATIONS[id];
    if (destination.type === 'route') {
      const destinationParams = 'params' in destination ? destination.params : undefined;
      const params = destination.pathname === '/forgot-password' && session?.user.email
        ? { ...destinationParams, email: session.user.email }
        : destinationParams;
      setSecurityOpen(false);
      router.push({ pathname: destination.pathname, params } as never);
      return;
    }
    if (destination.type === 'record') { recordPath(destination.kind, 'filter' in destination ? destination.filter : undefined); return; }
    if (destination.action === 'security') setSecurityOpen(true);
    else if (destination.action === 'login-sessions') void signOutOthers();
    else if (destination.action === 'change-email') { setNewEmail(''); setEmailOpen(true); }
    else if (destination.action === 'support') setReportOpen(true);
    else if (destination.action === 'sign-out') { setSignOutError(''); setSignOutOpen(true); }
  };

  const row = (icon: React.ComponentProps<typeof Ionicons>['name'], label: string, detail: string, onPress: () => void) => <SettingsRow key={label} icon={icon} label={label} detail={detail} onPress={onPress}/>;
  const toggle = (icon: React.ComponentProps<typeof Ionicons>['name'], label: string, detail: string, value: boolean, disabled: boolean, onChange: (next: boolean) => void) => <View key={label} style={styles.toggleRow}><IconBox icon={icon}/><View style={styles.copy}><Text style={styles.rowLabel}>{label}</Text><Text style={styles.detail}>{detail}</Text></View><Switch accessibilityLabel={label} value={value} disabled={disabled} onValueChange={onChange} trackColor={{ false: Colors.surfaceHighlight, true: Colors.primary }} thumbColor={Colors.textPrimary}/></View>;

  return <SafeAreaView style={styles.safe} edges={['bottom']}>
    <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
      <View style={styles.header}><Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={() => router.back()} hitSlop={10}><Ionicons name="chevron-back" size={22} color={Colors.textPrimary}/></Pressable><Text style={styles.title}>Settings & Activity</Text><View style={{ width: 22 }}/></View>
      <View style={styles.account}><Avatar uri={user.avatar} name={user.name || 'Student'} size={48}/><View style={styles.copy}><Text style={styles.accountName}>{user.name || 'Student'}</Text><Text numberOfLines={1} style={styles.detail}>{session?.user.email || formatCollege(user.college) || 'StudOS account'}</Text></View></View>
      {loading ? <View style={styles.group}><ListRowSkeleton count={3} avatarSize={32} avatarRadius={9} lines={2} showTrailing={false} /></View> : null}
      {loadError ? <View accessibilityRole="alert" style={styles.loadError}><Text style={styles.detail}>Some account settings could not be loaded.</Text><Pressable accessibilityRole="button" onPress={() => void load()}><Text style={styles.retryText}>Retry</Text></Pressable></View> : null}

      <Section title="ACCOUNT">
        {row('person-outline', 'Edit Profile', 'Update your student profile and portfolio', () => openDestination('editProfile'))}
        {row('person-circle-outline', 'Personal Information', 'Edit your name and academic details', () => openDestination('personalInformation'))}
        {row('shield-checkmark-outline', 'Account Security', 'Password recovery and session controls', () => openDestination('accountSecurity'))}
        {row('mail-outline', 'Change Email', session?.user.email || 'Use Supabase email verification', () => openDestination('changeEmail'))}
        {row('key-outline', 'Change Password', 'Send a secure password reset link', () => openDestination('changePassword'))}
        {row('phone-portrait-outline', 'Login Sessions', 'Sign out other active sessions', () => openDestination('loginSessions'))}
      </Section>

      <Section title="YOUR ACTIVITY">
        {row('heart-outline', 'Liked Posts', 'Content you liked', () => openDestination('likedPosts'))}
        {row('arrow-up-circle-outline', 'Upvoted Posts', 'Problems and resources you upvoted', () => openDestination('upvotedPosts'))}
        {row('chatbubble-outline', 'Comments', 'Comments you have written', () => openDestination('comments'))}
        {row('bar-chart-outline', 'Poll Votes', 'Polls you have voted in', () => openDestination('pollVotes'))}
        {row('bulb-outline', 'Problem Solutions', 'Solutions you submitted', () => openDestination('problemSolutions'))}
        {row('time-outline', 'Recently Viewed', 'Private viewing history', () => openDestination('recentlyViewed'))}
        {row('search-outline', 'Search History', 'Private search history', () => openDestination('searchHistory'))}
        {row('albums-outline', 'All Activity', 'Reactions, comments, votes and contributions', () => openDestination('allActivity'))}
      </Section>

      <Section title="SAVED ITEMS">
        {row('bookmark-outline', 'All Saved Items', 'Posts, projects, resources and tools', () => openDestination('allSavedItems'))}
        {row('bookmark-outline', 'Saved Posts', 'Saved non-resource StudOS content', () => openDestination('savedPosts'))}
        {row('construct-outline', 'Saved AI Tools', 'Saved verified toolkit entries', () => openDestination('savedAiTools'))}
        {row('library-outline', 'Saved Study Resources', 'Saved published resources', () => openDestination('savedStudyResources'))}
        {row('folder-outline', 'Collections', 'Organize saved items into collections', () => openDestination('collections'))}
      </Section>

      <Section title="MANAGE YOUR CONTENT">
        {row('paper-plane-outline', 'Published Posts', 'Your published content', () => openDestination('publishedPosts'))}
        {row('document-outline', 'Drafts', 'Unpublished content', () => openDestination('drafts'))}
        {row('archive-outline', 'Archived Posts', 'Content you archived', () => openDestination('archivedPosts'))}
        {row('trash-outline', 'Recently Deleted', 'Restore content where the database allows it', () => openDestination('recentlyDeleted'))}
      </Section>

      <Section title="PRIVACY AND SAFETY">
        {privacy ? <>
          {toggle('lock-closed-outline', 'Private profile', 'Only public profile details are visible when this is off.', privacy.profile_visibility === 'private', busy === 'profile_visibility', value => void updatePrivacy('profile_visibility', value ? 'private' : 'public'))}
          {toggle('briefcase-outline', 'Show public portfolio', 'Controls portfolio details and public experience visibility.', privacy.portfolio_public, busy === 'portfolio_public', value => void updatePrivacy('portfolio_public', value))}
          {toggle('chatbubble-ellipses-outline', 'Allow comments', 'Let students comment where the content workflow allows it.', privacy.allow_comments, busy === 'allow_comments', value => void updatePrivacy('allow_comments', value))}
          {toggle('people-outline', 'Allow team invitations', 'Let students send team invitations where supported.', privacy.allow_team_invitations, busy === 'allow_team_invitations', value => void updatePrivacy('allow_team_invitations', value))}
          <Text style={styles.privacyNote}>Profile privacy does not change the visibility of posts you have already published. Each post keeps its own visibility setting.</Text>
        </> : null}
        {toggle('chatbubble-outline', 'Message requests', chatRequestsEnabled ? 'Allow students to send private chat requests.' : 'Message requests are temporarily unavailable.', allowChatRequests, busy === 'chat' || !chatRequestsEnabled, value => void toggleChat(value))}
        {row('ban-outline', 'Blocked Accounts', 'Review or unblock students', () => openDestination('blockedAccounts'))}
        {row('person-add-outline', 'Follow Requests', 'Review requests from private accounts', () => openDestination('followRequests'))}
        {row('volume-mute-outline', 'Muted Accounts', 'Manage accounts hidden from relevant feeds', () => openDestination('mutedAccounts'))}
        {row('eye-off-outline', 'Hidden Posts', 'Manage posts hidden from your feed', () => openDestination('hiddenPosts'))}
        {row('flag-outline', 'Report History', 'Review reports you submitted', () => openDestination('reportHistory'))}
      </Section>

      <Section title="STUDENT WORKSPACE">
        {row('people-outline', 'My Teams', 'Teams you own or have joined', () => openDestination('myTeams'))}
        {row('mail-unread-outline', 'Collaboration Requests', 'Sent requests, team invitations and memberships', () => openDestination('collaborationRequests'))}
        {row('construct-outline', 'My Toolkit Reviews', 'Reviews and helpful votes', () => openDestination('toolkitReviews'))}
        {row('create-outline', 'My Tool Suggestions', 'Manage toolkit submissions', () => openDestination('toolSuggestions'))}
        {row('book-outline', 'Study Resource Contributions', 'Resources shared to Study Hub', () => openDestination('studyResourceContributions'))}
        {row('briefcase-outline', 'Service Requests', 'Service interest requests you submitted', () => openDestination('serviceRequests'))}
      </Section>

      <Section title="PREFERENCES">
        {toggle('notifications-outline', 'In-app notifications', 'Show supported alerts in StudOS.', preferences.in_app_notifications !== false, busy === 'in_app_notifications', value => void updatePreference('in_app_notifications', value))}
        {preferenceRows.map(item => toggle('notifications-outline', item.label, item.description,
          item.key === 'notify_message_previews' ? preferences[item.key] === true : preferences[item.key] !== false,
          busy === item.key, value => void updatePreference(item.key, value)))}
        {toggle('time-outline', 'Search history', 'Off by default. Save your searches on this account.', preferences.search_history_enabled === true, busy === 'search_history_enabled', value => void updatePreference('search_history_enabled', value))}
        {toggle('eye-outline', 'Viewing history', 'Off by default. Save recently viewed published content.', preferences.history_enabled === true, busy === 'history_enabled', value => void updatePreference('history_enabled', value))}
        <View style={styles.staticRow}><IconBox icon="color-palette-outline"/><View style={styles.copy}><Text style={styles.rowLabel}>Appearance</Text><Text style={styles.detail}>StudOS currently uses its dark appearance.</Text></View></View>
        <View style={styles.staticRow}><IconBox icon="language-outline"/><View style={styles.copy}><Text style={styles.rowLabel}>Language</Text><Text style={styles.detail}>Language selection is not available yet.</Text></View></View>
      </Section>

      <Section title="HELP AND SUPPORT">
        {row('help-circle-outline', 'Report a Problem or Request a Feature', 'Send feedback to StudOS support', () => openDestination('reportProblem'))}
        {row('document-text-outline', 'My Reports', 'View reports submitted from this account', () => openDestination('myReports'))}
        <View style={styles.staticRow}><IconBox icon="document-text-outline"/><View style={styles.copy}><Text style={styles.rowLabel}>Privacy Policy and Terms</Text><Text style={styles.detail}>No verified policy URLs are configured in the app.</Text></View></View>
        <View style={styles.staticRow}><IconBox icon="information-circle-outline"/><View style={styles.copy}><Text style={styles.rowLabel}>About StudOS</Text><Text style={styles.detail}>Student collaboration and portfolio workspace · v{Constants.expoConfig?.version || '1.0.0'}</Text></View></View>
      </Section>

      <Section title="ACCOUNT MANAGEMENT">
        <SettingsRow icon="log-out-outline" label="Log Out" detail="End this session on this device" destructive onPress={() => openDestination('logOut')}/>
      </Section>
    </ScrollView>

    <Modal visible={signOutOpen} transparent animationType="fade" onRequestClose={() => { if (!signOutBusy) setSignOutOpen(false); }}>
      <View style={styles.scrim}><View style={styles.emailSheet}>
        <Text style={styles.modalTitle}>Log out?</Text>
        <Text style={styles.detail}>You will need to sign in again to use StudOS.</Text>
        {signOutError ? <Text accessibilityRole="alert" style={{ color: Colors.error, fontSize: 12 }}>{signOutError}</Text> : null}
        <View style={styles.modalActions}>
          <Pressable accessibilityRole="button" disabled={signOutBusy} onPress={() => setSignOutOpen(false)} style={styles.cancel}><Text style={styles.cancelText}>Cancel</Text></Pressable>
          <Pressable accessibilityRole="button" disabled={signOutBusy} onPress={() => void signOut()} style={[styles.confirm, signOutBusy && { opacity: 0.55 }]}>
            {signOutBusy ? <ActivityIndicator size="small" color={Colors.textOnPrimary}/> : <Text style={styles.confirmText}>Log Out</Text>}
          </Pressable>
        </View>
      </View></View>
    </Modal>

    <Modal visible={securityOpen} transparent animationType="fade" onRequestClose={() => setSecurityOpen(false)}>
      <View style={styles.scrim}><View style={styles.emailSheet}>
        <Text style={styles.modalTitle}>Account security</Text>
        <Text style={styles.detail}>Manage password recovery and sign out other sessions. StudOS does not expose a list of individual signed-in devices.</Text>
        <Pressable accessibilityRole="button" onPress={() => openDestination('changePassword')} style={styles.securityAction}><Ionicons name="key-outline" size={17} color={Colors.textPrimary}/><Text style={styles.securityActionText}>Send password reset link</Text></Pressable>
        <Pressable accessibilityRole="button" disabled={busy === 'sessions'} onPress={() => { setSecurityOpen(false); void signOutOthers(); }} style={styles.securityAction}><Ionicons name="phone-portrait-outline" size={17} color={Colors.textPrimary}/><Text style={styles.securityActionText}>{busy === 'sessions' ? 'Signing out sessions…' : 'Sign out other sessions'}</Text></Pressable>
        <Pressable accessibilityRole="button" onPress={() => setSecurityOpen(false)} style={styles.cancel}><Text style={styles.cancelText}>Close</Text></Pressable>
      </View></View>
    </Modal>

    <Modal visible={emailOpen} transparent animationType="fade" onRequestClose={() => setEmailOpen(false)}>
      <View style={styles.scrim}><View style={styles.emailSheet}><Text style={styles.modalTitle}>Change email</Text><Text style={styles.detail}>Supabase will ask you to verify the new address.</Text><TextInput accessibilityLabel="New email address" value={newEmail} onChangeText={setNewEmail} autoCapitalize="none" keyboardType="email-address" placeholder="name@example.com" placeholderTextColor={Colors.textMuted} style={styles.input}/><View style={styles.modalActions}><Pressable accessibilityRole="button" onPress={() => setEmailOpen(false)} style={styles.cancel}><Text style={styles.cancelText}>Cancel</Text></Pressable><Pressable accessibilityRole="button" disabled={emailSaving} onPress={() => void changeEmail()} style={styles.confirm}><Text style={styles.confirmText}>{emailSaving ? 'Sending…' : 'Continue'}</Text></Pressable></View></View></View>
    </Modal>
    <Modal visible={reportOpen} transparent animationType="slide" onRequestClose={() => setReportOpen(false)}>
      <View style={styles.scrim}><View style={styles.emailSheet}><Text style={styles.modalTitle}>Contact StudOS support</Text>
        <View style={styles.reportTypes}>{(['Bug / Working Issue', 'Suggestion', 'Design Issue', 'Other'] as IssueReportCategory[]).map(category => <Pressable key={category} accessibilityRole="button" accessibilityState={{ selected: reportCategory === category }} onPress={() => setReportCategory(category)} style={[styles.reportType, reportCategory === category && styles.reportTypeActive]}><Text style={[styles.reportTypeText, reportCategory === category && styles.reportTypeTextActive]}>{category}</Text></Pressable>)}</View>
        <TextInput accessibilityLabel="Report title" value={reportTitle} onChangeText={setReportTitle} maxLength={120} placeholder="Short title" placeholderTextColor={Colors.textMuted} style={styles.input}/>
        <TextInput accessibilityLabel="Report details" value={reportDescription} onChangeText={setReportDescription} maxLength={3000} multiline textAlignVertical="top" placeholder="Describe the issue or idea" placeholderTextColor={Colors.textMuted} style={[styles.input, styles.reportDescription]}/>
        <View style={styles.modalActions}><Pressable accessibilityRole="button" onPress={() => setReportOpen(false)} style={styles.cancel}><Text style={styles.cancelText}>Cancel</Text></Pressable><Pressable accessibilityRole="button" disabled={reportSaving} onPress={() => void submitProfileReport()} style={styles.confirm}><Text style={styles.confirmText}>{reportSaving ? 'Sending…' : 'Submit'}</Text></Pressable></View>
      </View></View>
    </Modal>
  </SafeAreaView>;
}

function Section({ title, children }: { title: string; children: React.ReactNode }) { return <View style={styles.section}><Text style={styles.sectionTitle}>{title}</Text><View style={styles.group}>{children}</View></View>; }
function IconBox({ icon }: { icon: React.ComponentProps<typeof Ionicons>['name'] }) { return <View style={styles.iconBox}><Ionicons name={icon} size={17} color={Colors.textMuted}/></View>; }
function SettingsRow({ icon, label, detail, onPress, destructive = false }: { icon: React.ComponentProps<typeof Ionicons>['name']; label: string; detail: string; onPress: () => void; destructive?: boolean }) { return <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [styles.row, pressed && styles.pressed]}><IconBox icon={icon}/><View style={styles.copy}><Text style={[styles.rowLabel, destructive && { color: Colors.error }]}>{label}</Text><Text style={styles.detail}>{detail}</Text></View><Ionicons name="chevron-forward" size={17} color={Colors.textSubtle}/></Pressable>; }

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.background }, content: { width: '100%', maxWidth: 780, alignSelf: 'center', paddingHorizontal: 16, paddingBottom: 36 }, header: { minHeight: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }, title: { color: Colors.textPrimary, fontSize: 17, fontWeight: Typography.bold }, account: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: Colors.divider, marginBottom: 6 }, accountName: { color: Colors.textPrimary, fontSize: 14, fontWeight: Typography.semiBold }, copy: { flex: 1, minWidth: 0, gap: 2 }, section: { marginTop: 14 }, sectionTitle: { color: Colors.textMuted, fontSize: 11, fontWeight: Typography.bold, letterSpacing: 1, marginBottom: 6, paddingHorizontal: 3 }, group: { borderRadius: 13, paddingHorizontal: 10, backgroundColor: Colors.surface }, row: { minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8 }, toggleRow: { minHeight: 62, flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8 }, staticRow: { minHeight: 54, flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8 }, securityAction: { minHeight: 46, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, borderRadius: 10, backgroundColor: Colors.background }, securityActionText: { color: Colors.textPrimary, fontSize: 12, fontWeight: Typography.semiBold }, loadError: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 10, borderRadius: 10, backgroundColor: Colors.surface }, retryText: { color: Colors.primary, fontSize: 11, fontWeight: Typography.semiBold }, iconBox: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center' }, rowLabel: { color: Colors.textPrimary, fontSize: 12, fontWeight: Typography.semiBold }, detail: { color: Colors.textMuted, fontSize: 11, lineHeight: 14 }, privacyNote: { color: Colors.textMuted, fontSize: 11, lineHeight: 15, padding: 8 }, pressed: { opacity: 0.75 }, scrim: { flex: 1, justifyContent: 'center', padding: 20, backgroundColor: Colors.overlay }, emailSheet: { gap: 12, padding: 18, borderRadius: 16, backgroundColor: Colors.surface }, modalTitle: { color: Colors.textPrimary, fontSize: 17, fontWeight: Typography.bold }, input: { minHeight: 46, paddingHorizontal: 12, color: Colors.textPrimary, borderWidth: 1, borderColor: Colors.border, borderRadius: 10, backgroundColor: Colors.background }, reportTypes: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 }, reportType: { paddingHorizontal: 9, paddingVertical: 7, borderRadius: 16, backgroundColor: Colors.background }, reportTypeActive: { backgroundColor: Colors.primarySubtle }, reportTypeText: { color: Colors.textMuted, fontSize: 11 }, reportTypeTextActive: { color: Colors.primary, fontWeight: Typography.semiBold }, reportDescription: { minHeight: 120, paddingTop: 10 }, modalActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 8, marginTop: 3 }, cancel: { minHeight: 40, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12 }, cancelText: { color: Colors.textSecondary, fontSize: 12 }, confirm: { minHeight: 40, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16, borderRadius: 9, backgroundColor: Colors.primary }, confirmText: { color: Colors.textOnPrimary, fontSize: 12, fontWeight: Typography.semiBold },
});
