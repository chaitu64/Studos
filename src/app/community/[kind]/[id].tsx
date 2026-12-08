import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Linking, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View, type ScrollViewInstance } from 'react-native';
import { useLocalSearchParams, router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Avatar } from '../../../components/ui/Avatar';
import { CommunityRecordComposer, CommunityDraft } from '../../../components/home/CommunityRecordComposer';
import { Colors, BorderRadius, Spacing, Typography } from '../../../constants/theme';
import { safeBack } from '../../../navigation/safeBack';
import { useAuth } from '../../../context/AuthContext';
import { studentCommunityService, StudentHelpRequest, StudentProblem } from '../../../services/studentCommunityService';
import { problemInteractionService, type ProblemSuggestion } from '../../../services/problemInteractionService';
import { chatService } from '../../../services/chatService';

type Kind = 'problem' | 'help';
export default function StudentCommunityDetailsScreen() {
  const params = useLocalSearchParams<{ kind: string; id: string; suggest?: string | string[]; discussion?: string | string[] }>();
  const kind: Kind = params.kind === 'help' ? 'help' : 'problem';
  const id = Array.isArray(params.id) ? params.id[0] : params.id;
  const { session } = useAuth();
  const [record, setRecord] = useState<StudentProblem | StudentHelpRequest | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState(false);
  const [suggestions, setSuggestions] = useState<ProblemSuggestion[]>([]);
  const [suggestionText, setSuggestionText] = useState('');
  const [suggestionOpen, setSuggestionOpen] = useState(() => (Array.isArray(params.suggest) ? params.suggest[0] : params.suggest) === '1');
  const [discussionError, setDiscussionError] = useState('');
  const [discussionY, setDiscussionY] = useState(0);
  const scrollRef = useRef<ScrollViewInstance>(null);
  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const next = kind === 'problem' ? await studentCommunityService.problem(id) : await studentCommunityService.helpRequest(id);
      setRecord(next);
      if (kind === 'problem') {
        try { setSuggestions(await problemInteractionService.suggestions(id)); setDiscussionError(''); }
        catch (cause) { setDiscussionError(cause instanceof Error ? cause.message : 'Discussion could not be loaded.'); }
      }
    }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'This community record could not be loaded.'); }
    finally { setLoading(false); }
  }, [id, kind]);
  useEffect(() => { const timer = setTimeout(() => { void load(); }, 0); return () => clearTimeout(timer); }, [load]);
  useEffect(() => { if ((Array.isArray(params.suggest) ? params.suggest[0] : params.suggest) === '1') { const timer = setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 150); return () => clearTimeout(timer); } }, [params.suggest]);
  useEffect(() => { if ((Array.isArray(params.discussion) ? params.discussion[0] : params.discussion) === '1') { const timer = setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 150); return () => clearTimeout(timer); } }, [params.discussion]);
  const isOwner = Boolean(session?.user.id && record?.authorId === session.user.id);
  const paragraphs = (record?.description || '').split(/\n\s*\n/).filter(Boolean);
  const saveProblem = async (draft: CommunityDraft) => {
    if (kind !== 'problem' || !record) return;
    await studentCommunityService.updateProblem(record.id, draft);
    await load(); setEditing(false);
  };
  const saveHelpRequest = async (draft: CommunityDraft) => {
    if (kind !== 'help' || !record) return;
    await studentCommunityService.updateHelpRequest(record.id, draft);
    await load(); setEditing(false);
  };
  const removeRecord = async () => {
    if (!record || busy) return;
    setBusy(true);
    try { if (kind === 'problem') await studentCommunityService.deleteProblem(record.id); else await studentCommunityService.deleteHelpRequest(record.id); setConfirmDelete(false); safeBack('/(tabs)'); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'This community post could not be deleted.'); setConfirmDelete(false); }
    finally { setBusy(false); }
  };

  const toggleProblemVote = async () => {
    if (!record || kind !== 'problem' || busy) return;
    setBusy(true);
    try { await problemInteractionService.toggleVote(record.id); setRecord(await studentCommunityService.problem(record.id)); }
    catch (cause) { Alert.alert('Could not upvote problem', cause instanceof Error ? cause.message : 'Please try again.'); }
    finally { setBusy(false); }
  };
  const toggleProblemSave = async () => {
    if (!record || kind !== 'problem' || busy) return;
    setBusy(true);
    try { const isSaved = await problemInteractionService.toggleSaved(record.id); setRecord((current) => current && 'engagement' in current ? { ...current, engagement: { voteCount: current.engagement?.voteCount || 0, hasUpvoted: Boolean(current.engagement?.hasUpvoted), suggestionCount: current.engagement?.suggestionCount || 0, isSaved } } : current); }
    catch (cause) { Alert.alert('Could not save problem', cause instanceof Error ? cause.message : 'Please try again.'); }
    finally { setBusy(false); }
  };
  const submitSuggestion = async () => {
    if (!record || kind !== 'problem' || busy) return;
    setBusy(true);
    try { const created = await problemInteractionService.addSuggestion(record.id, suggestionText); setSuggestions((items) => [...items, created]); setSuggestionText(''); setSuggestionOpen(false); setDiscussionError(''); setRecord(await studentCommunityService.problem(record.id)); }
    catch (cause) { setDiscussionError(cause instanceof Error ? cause.message : 'Suggestion could not be submitted.'); }
    finally { setBusy(false); }
  };
  const offerHelp = async () => {
    if (!record || kind !== 'help' || busy) return;
    if (isOwner) { Alert.alert('Your help request', 'You cannot offer help to yourself.'); return; }
    setBusy(true);
    try { await chatService.createRequest(record.authorId, `Hi, I can help with your request: ${record.title}.`); Alert.alert('Offer sent', 'Your message request is pending.'); }
    catch (cause) { Alert.alert('Could not offer help', cause instanceof Error ? cause.message : 'Please try again.'); }
    finally { setBusy(false); }
  };

  return <SafeAreaView style={styles.safe} edges={['top','bottom']}>
    <View style={styles.header}><Pressable accessibilityRole="button" accessibilityLabel="Go back" onPress={() => safeBack('/(tabs)')} style={styles.iconButton}><Ionicons name="arrow-back" size={20} color={Colors.textPrimary}/></Pressable><Text style={styles.headerTitle}>{kind === 'problem' ? 'Problem Details' : 'Help Request'}</Text>{isOwner ? <Pressable accessibilityRole="button" accessibilityLabel="More community post actions" onPress={() => setConfirmDelete(true)} style={styles.iconButton}><Ionicons name="ellipsis-horizontal" size={20} color={Colors.textPrimary}/></Pressable> : <View style={styles.iconButton}/>}</View>
    {loading ? <View style={styles.state}><ActivityIndicator color={Colors.primary}/><Text style={styles.muted}>Loading details…</Text></View> : error && !record ? <View style={styles.state}><Text style={styles.error}>{error}</Text><Pressable onPress={() => void load()}><Text style={styles.link}>Retry</Text></Pressable></View> : record ? <ScrollView ref={scrollRef} contentContainerStyle={styles.content}>
      {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
      <View style={styles.kindTag}><Ionicons name={kind === 'problem' ? 'help-circle-outline' : 'hand-right-outline'} size={15} color={Colors.primary}/><Text style={styles.kindText}>{kind === 'problem' ? 'STUDENT PROBLEM' : 'HELP NEEDED'}</Text></View>
      <Text style={styles.title}>{record.title}</Text>
      <View style={styles.authorRow}><Pressable accessibilityRole="button" onPress={() => router.push(`/student/${record.author.identity.type}/${record.author.id}` as never)}><Avatar uri={record.author.avatar} name={record.author.name} size={44}/></Pressable><View style={styles.authorCopy}><Pressable accessibilityRole="button" onPress={() => router.push(`/student/${record.author.identity.type}/${record.author.id}` as never)}><Text style={styles.author}>{record.author.name}</Text></Pressable><Text style={styles.authorMeta}>{[record.author.college,record.author.degree,record.author.branch,record.author.studyYear ? `Year ${record.author.studyYear}` : null].filter(Boolean).join(' · ') || 'STUDOS student'}</Text></View></View>
      <View style={styles.metadata}><Text style={styles.metaChip}>{record.category || 'Community'}</Text><Text style={styles.status}>{record.status || 'Open'}</Text></View>
      <View style={styles.description}>{paragraphs.map((paragraph, index) => <Text key={`${index}-${paragraph.slice(0,12)}`} style={styles.paragraph}>{paragraph}</Text>)}</View>
      {kind === 'problem' ? <View style={styles.interactionRow}>
        <Pressable accessibilityRole="button" accessibilityState={{ selected: Boolean((record as StudentProblem).engagement?.hasUpvoted), disabled: busy }} disabled={busy} onPress={() => void toggleProblemVote()} style={styles.interaction}><Ionicons name={(record as StudentProblem).engagement?.hasUpvoted ? 'arrow-up-circle' : 'arrow-up-circle-outline'} size={17} color={Colors.primary}/><Text style={styles.interactionText}>Upvote {typeof (record as StudentProblem).engagement?.voteCount === 'number' ? (record as StudentProblem).engagement?.voteCount : ''}</Text></Pressable>
        <Pressable accessibilityRole="button" onPress={() => scrollRef.current?.scrollTo({ y: discussionY, animated: true })} style={styles.interaction}><Ionicons name="chatbubble-outline" size={16} color={Colors.textPrimary}/><Text style={styles.interactionText}>Discuss</Text></Pressable>
        <Pressable accessibilityRole="button" accessibilityState={{ selected: Boolean((record as StudentProblem).engagement?.isSaved), disabled: busy }} disabled={busy} onPress={() => void toggleProblemSave()} style={styles.interaction}><Ionicons name={(record as StudentProblem).engagement?.isSaved ? 'bookmark' : 'bookmark-outline'} size={16} color={Colors.textPrimary}/><Text style={styles.interactionText}>{(record as StudentProblem).engagement?.isSaved ? 'Saved' : 'Save'}</Text></Pressable>
        <Pressable accessibilityRole="button" onPress={() => { setSuggestionOpen(true); scrollRef.current?.scrollTo({ y: discussionY, animated: true }); }} style={styles.interaction}><Ionicons name="bulb-outline" size={16} color={Colors.primary}/><Text style={styles.interactionText}>Suggest</Text></Pressable>
      </View> : null}
      {kind === 'problem' && (record as StudentProblem).context ? <><Text style={styles.sectionTitle}>Context</Text><Text style={styles.secondary}>{(record as StudentProblem).context}</Text></> : null}
      {kind === 'problem' && (record as StudentProblem).expectedSolution ? <><Text style={styles.sectionTitle}>Expected solution</Text><Text style={styles.secondary}>{(record as StudentProblem).expectedSolution}</Text></> : null}
      {record.attachments.length ? <><Text style={styles.sectionTitle}>Attachments & links</Text>{record.attachments.map((url) => <Pressable key={url} accessibilityRole="link" onPress={() => void Linking.openURL(url)}><Text style={styles.link}>{url}</Text></Pressable>)}</> : null}
      {kind === 'problem' ? <View style={styles.tags}>{(record as StudentProblem).tags.map((tag) => <Text key={tag} style={styles.tag}>#{tag.replace(/^#/, '')}</Text>)}</View> : <>
        <Text style={styles.sectionTitle}>Help type</Text><Text style={styles.secondary}>{(record as StudentHelpRequest).helpType || 'Not specified'}</Text>
        <Text style={styles.sectionTitle}>Skills needed</Text><View style={styles.tags}>{(record as StudentHelpRequest).skillsNeeded.map((skill) => <Text key={skill} style={styles.skill}>{skill}</Text>)}</View>
        {!isOwner ? <Pressable accessibilityRole="button" disabled={busy} onPress={() => void offerHelp()} style={styles.primaryButton}><Text style={styles.primaryText}>{busy ? 'Sending…' : 'Offer Help'}</Text></Pressable> : null}
      </>}
      {kind === 'problem' ? <View onLayout={(event) => setDiscussionY(event.nativeEvent.layout.y)} style={styles.discussion}>
        <Text style={styles.sectionTitle}>Discussion & suggestions <Text style={styles.mutedInline}>{(record as StudentProblem).engagement?.suggestionCount ?? suggestions.length}</Text></Text>
        {discussionError ? <View style={styles.discussionError}><Text style={styles.error}>{discussionError}</Text><Pressable accessibilityRole="button" onPress={() => void problemInteractionService.suggestions(record.id).then(setSuggestions).then(() => setDiscussionError('')).catch((cause) => setDiscussionError(cause instanceof Error ? cause.message : 'Retry failed.'))}><Text style={styles.link}>Retry</Text></Pressable></View> : null}
        {suggestions.map((suggestion) => <View key={suggestion.id} style={styles.suggestion}><Avatar uri={suggestion.avatarUrl} name={suggestion.authorName} size={30}/><View style={styles.suggestionBody}><Text style={styles.suggestionAuthor}>{suggestion.authorName}</Text><Text style={styles.secondary}>{suggestion.body}</Text>{suggestion.isOwn ? <Pressable accessibilityRole="button" onPress={() => Alert.alert('Remove suggestion?', undefined, [{ text: 'Cancel', style: 'cancel' }, { text: 'Remove', style: 'destructive', onPress: async () => { try { await problemInteractionService.deleteSuggestion(suggestion.id); setSuggestions((items) => items.filter((item) => item.id !== suggestion.id)); } catch (cause) { Alert.alert('Could not remove suggestion', cause instanceof Error ? cause.message : 'Please try again.'); } } }])}><Text style={styles.link}>Remove</Text></Pressable> : null}</View></View>)}
        {suggestionOpen ? <><TextInput accessibilityLabel="Suggest a solution" value={suggestionText} onChangeText={setSuggestionText} placeholder="Share a constructive suggestion or solution…" placeholderTextColor={Colors.textMuted} multiline maxLength={4000} style={styles.suggestionInput}/><View style={styles.suggestionActions}><Pressable accessibilityRole="button" onPress={() => setSuggestionOpen(false)} style={styles.secondaryButton}><Text style={styles.secondaryButtonText}>Cancel</Text></Pressable><Pressable accessibilityRole="button" disabled={busy || suggestionText.trim().length < 2} onPress={() => void submitSuggestion()} style={[styles.primaryButton, busy && styles.disabled]}><Text style={styles.primaryText}>{busy ? 'Sending…' : 'Post suggestion'}</Text></Pressable></View></> : <Pressable accessibilityRole="button" onPress={() => setSuggestionOpen(true)} style={styles.addSuggestion}><Ionicons name="add" size={16} color={Colors.primary}/><Text style={styles.link}>Add a suggestion</Text></Pressable>}
      </View> : null}
      {isOwner ? <View style={styles.ownerActions}><Pressable accessibilityRole="button" onPress={() => setEditing(true)} style={styles.secondaryButton}><Text style={styles.secondaryButtonText}>{kind === 'problem' ? 'Edit problem' : 'Edit request'}</Text></Pressable><Pressable accessibilityRole="button" onPress={() => setConfirmDelete(true)} style={styles.deleteButton}><Text style={styles.deleteText}>Delete</Text></Pressable></View> : null}
    </ScrollView> : null}
    {record ? <CommunityRecordComposer visible={editing} kind={kind} initial={record} onClose={() => setEditing(false)} onSubmit={kind === 'problem' ? saveProblem : saveHelpRequest}/> : null}
    <Modal visible={confirmDelete} transparent animationType="fade" onRequestClose={() => setConfirmDelete(false)}><View style={styles.scrim}><View style={styles.confirm}><Text style={styles.confirmTitle}>Delete this {kind === 'problem' ? 'problem' : 'help request'}?</Text><Text style={styles.muted}>This removes your post from the community feed.</Text><View style={styles.ownerActions}><Pressable onPress={() => setConfirmDelete(false)} style={styles.secondaryButton}><Text style={styles.secondaryButtonText}>Cancel</Text></Pressable><Pressable disabled={busy} onPress={() => void removeRecord()} style={styles.deleteButton}><Text style={styles.deleteText}>{busy ? 'Deleting…' : 'Delete'}</Text></Pressable></View></View></View></Modal>
  </SafeAreaView>;
}

const styles=StyleSheet.create({safe:{flex:1,backgroundColor:Colors.background},header:{minHeight:54,flexDirection:'row',alignItems:'center',justifyContent:'space-between',paddingHorizontal:Spacing.screenPadding,borderBottomWidth:1,borderBottomColor:Colors.border},iconButton:{width:42,height:42,alignItems:'center',justifyContent:'center'},headerTitle:{flex:1,textAlign:'center',color:Colors.textPrimary,fontSize:Typography.headline,fontWeight:Typography.bold},content:{width:'100%',maxWidth:760,alignSelf:'center',padding:Spacing.screenPadding,paddingBottom:40},state:{flex:1,justifyContent:'center',alignItems:'center',gap:12,padding:24},muted:{color:Colors.textMuted,fontSize:Typography.footnote,lineHeight:20,textAlign:'center'},error:{color:Colors.error,fontSize:Typography.footnote,lineHeight:20},link:{color:Colors.primary,fontWeight:Typography.bold},kindTag:{flexDirection:'row',alignItems:'center',gap:7,marginTop:10,marginBottom:12},kindText:{color:Colors.primary,fontSize:10,fontWeight:Typography.bold,letterSpacing:.7},demoTag:{color:Colors.accentAmber,fontSize:9,fontWeight:Typography.bold,backgroundColor:Colors.surfaceElevated,paddingHorizontal:7,paddingVertical:4,borderRadius:10},title:{color:Colors.textPrimary,fontSize:26,lineHeight:33,fontWeight:Typography.bold,marginBottom:17},authorRow:{flexDirection:'row',alignItems:'center',gap:11},authorCopy:{flex:1,minWidth:0},author:{color:Colors.textPrimary,fontSize:Typography.body,fontWeight:Typography.semiBold},authorMeta:{color:Colors.textMuted,fontSize:Typography.caption,lineHeight:17,marginTop:3},metadata:{flexDirection:'row',alignItems:'center',gap:10,marginTop:18},metaChip:{color:Colors.textSecondary,fontSize:Typography.caption,backgroundColor:Colors.surface,paddingHorizontal:10,paddingVertical:6,borderRadius:20},status:{color:Colors.textMuted,fontSize:Typography.caption,textTransform:'capitalize'},description:{marginTop:20},paragraph:{color:Colors.textSecondary,fontSize:Typography.body,lineHeight:25,marginBottom:15},tags:{flexDirection:'row',flexWrap:'wrap',gap:9,marginTop:14},tag:{color:Colors.accentCyan,fontSize:Typography.footnote},sectionTitle:{color:Colors.textPrimary,fontSize:Typography.subhead,fontWeight:Typography.bold,marginTop:20,marginBottom:8},secondary:{color:Colors.textSecondary,fontSize:Typography.body},skill:{color:Colors.textSecondary,borderWidth:1,borderColor:Colors.border,backgroundColor:Colors.surface,paddingHorizontal:10,paddingVertical:6,borderRadius:20,fontSize:Typography.caption},notice:{flexDirection:'row',gap:9,alignItems:'flex-start',padding:12,marginTop:20,borderRadius:12,borderWidth:1,borderColor:Colors.border,backgroundColor:Colors.surface},noticeText:{flex:1,color:Colors.textMuted,fontSize:Typography.caption,lineHeight:18},primaryButton:{minHeight:48,alignItems:'center',justifyContent:'center',paddingHorizontal:16,marginTop:14,borderRadius:BorderRadius.md,backgroundColor:Colors.primary},disabled:{opacity:.55},primaryText:{color:Colors.textOnPrimary,fontSize:Typography.footnote,fontWeight:Typography.bold},ownerActions:{flexDirection:'row',gap:10,marginTop:20},secondaryButton:{flex:1,minHeight:44,alignItems:'center',justifyContent:'center',borderRadius:BorderRadius.md,borderWidth:1,borderColor:Colors.border},secondaryButtonText:{color:Colors.textPrimary,fontSize:Typography.footnote,fontWeight:Typography.semiBold},deleteButton:{minWidth:100,minHeight:44,alignItems:'center',justifyContent:'center',paddingHorizontal:14,borderRadius:BorderRadius.md,backgroundColor:Colors.errorSubtle},deleteText:{color:Colors.error,fontSize:Typography.footnote,fontWeight:Typography.bold},scrim:{flex:1,justifyContent:'center',padding:24,backgroundColor:'rgba(0,0,0,.65)'},confirm:{padding:20,backgroundColor:Colors.surface,borderRadius:18,borderWidth:1,borderColor:Colors.border},confirmTitle:{color:Colors.textPrimary,fontSize:Typography.title3,fontWeight:Typography.bold,marginBottom:8},interactionRow:{flexDirection:'row',flexWrap:'wrap',alignItems:'center',gap:8,marginTop:15,paddingVertical:10,borderTopWidth:1,borderBottomWidth:1,borderColor:Colors.border},interaction:{minHeight:38,flexDirection:'row',alignItems:'center',gap:6,paddingHorizontal:8,borderRadius:10},interactionText:{color:Colors.textSecondary,fontSize:Typography.caption,fontWeight:Typography.semiBold},discussion:{marginTop:8,paddingTop:4,borderTopWidth:1,borderColor:Colors.border},mutedInline:{color:Colors.textMuted,fontWeight:Typography.regular},discussionError:{padding:10,borderRadius:10,backgroundColor:Colors.surface,flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:10},suggestion:{flexDirection:'row',alignItems:'flex-start',gap:10,paddingVertical:12,borderBottomWidth:1,borderColor:Colors.border},suggestionBody:{flex:1,minWidth:0,gap:4},suggestionAuthor:{color:Colors.textPrimary,fontSize:Typography.footnote,fontWeight:Typography.semiBold},suggestionInput:{minHeight:88,maxHeight:180,color:Colors.textPrimary,backgroundColor:Colors.surface,borderWidth:1,borderColor:Colors.border,borderRadius:12,padding:12,textAlignVertical:'top',marginTop:10},suggestionActions:{flexDirection:'row',alignItems:'center',gap:10},addSuggestion:{minHeight:42,flexDirection:'row',alignItems:'center',gap:7},
});
