import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Modal, Platform, Pressable, Share, StyleSheet, Text, TextInput, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { safeBack } from '@/navigation/safeBack';
import type { StudyResource, StudyResourceLinkType } from '@/types/index';
import { fetchResource, openDriveResource, openExternalResource, openSupplementaryResource, removeStudyResource, reportBrokenResource, saveResource, updateStudyResource } from '@/services/resourceApi';
import { normalizeResourceLinkUrl } from '@/services/studyResourceLinkValidation';
import { DrivePdfPreview } from '@/features/study/components/DrivePdfPreview';
import { ReaderDetailSkeleton } from '@/components/ui/Skeleton';
import { Colors, Typography } from '@/constants/theme';
import { useAuth } from '@/context/AuthContext';
import { notifyStudyResourceChanged, subscribeStudyResourceChanges } from '@/services/shared/events/studyResourceEvents';
import { studyResourceCategoryLabel } from '@/utils/studyResourceCategories';
import { confirmDestructiveAction, showActionError } from '@/utils/confirmDestructiveAction';
import { isV2Enabled } from '@/services/v2/core/v2FeatureFlags';
import { v2AcademicResourceRepository } from '@/services/v2/academic/v2AcademicResourceRepository';
import { toV2AcademicResource } from '@/services/v2/academic/v2AcademicResourceAdapter';
import { useV2Interactions } from '@/hooks/v2/useV2Interactions';
import { appAlert } from '@/utils/appAlert';
import { formatCollege, formatDegree } from '@/utils/academicDisplay';
import { requireSupabase } from '@/services/shared/supabase';
import { normalizeDriveUrl } from '@/services/shared/storage/driveUrl';

type LinkDraft = { youtube: string; chatgpt: string };
const emptyLinks: LinkDraft = { youtube: '', chatgpt: '' };
export default function ResourceDetailScreen() {
  const params = useLocalSearchParams<{ id?: string | string[]; pdfUrl?: string | string[]; source?: string | string[] }>();
  const resourceId = Array.isArray(params.id) ? params.id[0] : params.id || '';
  const routeSource = Array.isArray(params.source) ? params.source[0] : params.source;
  const routePdfUrl = Array.isArray(params.pdfUrl) ? params.pdfUrl[0] : params.pdfUrl || '';
  const { session } = useAuth();
  const v2StudyHub = routeSource === 'v2' || (!routeSource && isV2Enabled('V2_ACADEMIC_RESOURCES'));
  const { bookmarked, seed, setBookmarked } = useV2Interactions({ source: 'v2', id: resourceId || '00000000-0000-4000-8000-000000000000' });
  const [resource, setResource] = useState<StudyResource | null>(null);
  const [pdfPreviewUrl, setPdfPreviewUrl] = useState('');
  const [pdfCacheKey, setPdfCacheKey] = useState('');
  const [saved, setSaved] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [menuOpen, setMenuOpen] = useState(false);
  const [infoOpen, setInfoOpen] = useState(false);
  const [linksOpen, setLinksOpen] = useState(false);
  const [links, setLinks] = useState<LinkDraft>(emptyLinks);
  const [linkError, setLinkError] = useState('');
  const [savingLinks, setSavingLinks] = useState(false);
  const renderedSaved = resource?.source === 'v2' ? bookmarked : saved;
  useEffect(() => { if (resource?.source === 'v2') seed({ bookmarked: Boolean(resource.isBookmarked) }); }, [resource?.source, resource?.isBookmarked, seed]);

  const load = useCallback(async () => {
    if (!resourceId) return;
    setError('');
    try {
      let loaded: StudyResource | null;
      let previewUrl = '';
      let cacheKey = '';
      if (v2StudyHub) {
        const row = await v2AcademicResourceRepository.get(resourceId);
        loaded = row ? toV2AcademicResource(row) : null;
        previewUrl = loaded?.pdfUrl || loaded?.driveFileId || '';
        const storageFile = row?.attachments.find((attachment) => Boolean(attachment.storage_bucket && attachment.storage_path)
          && (attachment.mime_type?.toLowerCase() === 'application/pdf' || attachment.file_name?.toLowerCase().endsWith('.pdf')));
        if (row && storageFile?.storage_bucket && storageFile.storage_path) {
          const { data, error: signedUrlError } = await requireSupabase().storage
            .from(storageFile.storage_bucket)
            .createSignedUrl(storageFile.storage_path, 60 * 60);
          if (signedUrlError || !data?.signedUrl) throw new Error('This stored PDF is unavailable to your account. Check your access and try again.');
          previewUrl = data.signedUrl;
          cacheKey = `storage:${storageFile.storage_bucket}:${storageFile.storage_path}`;
        } else {
          cacheKey = `resource:${resourceId}`;
        }
      } else {
        loaded = await fetchResource(resourceId);
        previewUrl = loaded.pdfUrl || loaded.driveFileId || '';
        cacheKey = `resource:${resourceId}`;
      }
      if (!loaded) throw new Error('This PDF is unavailable to your account.');
      setPdfPreviewUrl(previewUrl);
      setPdfCacheKey(cacheKey);
      setResource(loaded); setSaved(Boolean(loaded.isBookmarked));
      setLinks({ youtube: loaded.youtubeLink || '', chatgpt: loaded.chatgptLink || '' });
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'This PDF could not be loaded.'); }
    finally { setLoading(false); }
  }, [resourceId, v2StudyHub]);

  useEffect(() => { void Promise.resolve().then(load); }, [load]);
  useEffect(() => subscribeStudyResourceChanges(() => { void load(); }), [load]);

  const owner = Boolean(resource && session?.user.id === resource.uploader.id);
  const relatedLinks = useMemo(() => {
    const links: { type: StudyResourceLinkType; url: string; label: string; icon: 'logo-youtube' | 'chatbubbles-outline' }[] = [];
    for (const [type, url, label, icon] of [
      ['youtube', resource?.youtubeLink, 'YouTube', 'logo-youtube'],
      ['chatgpt', resource?.chatgptLink, 'ChatGPT', 'chatbubbles-outline'],
    ] as const) {
      if (!url) continue;
      try { links.push({ type, url: normalizeResourceLinkUrl(type, url), label, icon }); } catch { /* Don't expose malformed links from old rows. */ }
    }
    return links;
  }, [resource?.youtubeLink, resource?.chatgptLink]);

  const toggleSave = async () => {
    if (!resource || busy) return;
    if (resource.source === 'v2') {
      if (!isV2Enabled('V2_INTERACTIONS')) { appAlert('Bookmarks are read-only in V2 preview', 'Enable the development-only interaction preview after manual database approval.'); return; }
      setBusy(true);
      try { await setBookmarked(!bookmarked); }
      catch (cause) { appAlert('Could not update bookmark', cause instanceof Error ? cause.message : 'Please try again.'); }
      finally { setBusy(false); }
      return;
    }
    const previous = saved; setBusy(true); setSaved(!previous);
    try { await saveResource(resource.id, !previous); }
    catch (cause) { setSaved(previous); appAlert('Could not update bookmark', cause instanceof Error ? cause.message : 'Please try again.'); }
    finally { setBusy(false); }
  };

  const openDrive = () => {
    let url = pdfPreviewUrl || resource?.pdfUrl || resource?.driveFileId || routePdfUrl;
    if (!url) return;
    try { url = normalizeDriveUrl(url).url; } catch { /* Direct HTTPS and signed Storage URLs open at their original source. */ }
    void (v2StudyHub ? openExternalResource(url) : openDriveResource(url)).catch((cause) => appAlert('Could not open PDF', cause instanceof Error ? cause.message : 'Check document sharing permissions.'));
  };
  const shareResource = async () => {
    if (!resource) return;
    setMenuOpen(false);
    try { await Share.share({ title: resource.title, message: `${resource.title}\n${resource.pdfUrl || ''}` }); }
    catch (cause) { appAlert('Could not share resource', cause instanceof Error ? cause.message : 'Please try again.'); }
  };
  const remove = () => confirmDestructiveAction({
    title: 'Delete PDF?',
    message: 'This removes the Study Hub entry. The file remains in your Drive.',
    onConfirm: () => {
      void removeStudyResource(resourceId, resource?.source === 'v2' ? 'v2' : 'legacy').then(() => safeBack()).catch((cause) => {
        showActionError('Could not delete PDF', cause instanceof Error ? cause.message : 'Please try again.');
      });
    },
  });
  const report = () => appAlert('Report broken link?', 'This reports that the Google Drive link may no longer work.', [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Report', onPress: () => void reportBrokenResource(resourceId, resource?.source === 'v2' ? 'v2' : 'legacy').then(() => appAlert('Report sent', 'Thanks for helping keep Study Hub useful.')).catch((cause) => appAlert('Could not send report', cause instanceof Error ? cause.message : 'Please sign in and try again.')) },
  ]);
  const saveRelatedLinks = async () => {
    if (!resource || !owner || savingLinks) return;
    setLinkError('');
    let youtube: string | null = null; let chatgpt: string | null = null;
    try {
      youtube = links.youtube.trim() ? normalizeResourceLinkUrl('youtube', links.youtube) : null;
      chatgpt = links.chatgpt.trim() ? normalizeResourceLinkUrl('chatgpt', links.chatgpt) : null;
    } catch (cause) { setLinkError(cause instanceof Error ? cause.message : 'Check the related links.'); return; }
    setSavingLinks(true);
    try {
      const updated = await updateStudyResource(resource.id, { youtube_link: youtube, chatgpt_link: chatgpt });
      setResource(updated); setLinks({ youtube: updated.youtubeLink || '', chatgpt: updated.chatgptLink || '' });
      notifyStudyResourceChanged(); setLinksOpen(false);
    } catch (cause) { setLinkError(cause instanceof Error ? cause.message : 'Related links could not be saved.'); }
    finally { setSavingLinks(false); }
  };

  return <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
    <View style={styles.toolbar}>
      <Pressable accessibilityRole="button" accessibilityLabel="Back to Study Hub" onPress={() => safeBack()} style={styles.iconButton}><Ionicons name="arrow-back" size={20} color={Colors.textPrimary}/></Pressable>
      <Text accessibilityRole="header" numberOfLines={1} ellipsizeMode="tail" style={styles.toolbarTitle}>{resource?.title || 'PDF reader'}</Text>
      {owner && resource?.source !== 'v2' ? <Pressable accessibilityRole="button" accessibilityLabel="Edit related learning links" onPress={() => { setLinkError(''); setLinks({ youtube: resource?.youtubeLink || '', chatgpt: resource?.chatgptLink || '' }); setLinksOpen(true); }} style={styles.iconButton}><Ionicons name="add" size={21} color={Colors.textPrimary}/></Pressable> : null}
      <Pressable accessibilityRole="button" accessibilityLabel="Resource information" onPress={() => setInfoOpen(true)} style={styles.iconButton}><Ionicons name="information-circle-outline" size={20} color={Colors.textPrimary}/></Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel={renderedSaved ? 'Remove saved PDF' : 'Save PDF'} accessibilityState={{ selected: renderedSaved, disabled: busy }} disabled={!resource || busy} onPress={() => void toggleSave()} style={styles.iconButton}><Ionicons name={renderedSaved ? 'bookmark' : 'bookmark-outline'} size={19} color={renderedSaved ? Colors.primary : Colors.textPrimary}/></Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel="More PDF actions" onPress={() => setMenuOpen(true)} style={styles.iconButton}><Ionicons name="ellipsis-vertical" size={20} color={Colors.textPrimary}/></Pressable>
    </View>

    {loading ? <View style={{ flex: 1 }}><ReaderDetailSkeleton />{routePdfUrl ? <View style={{ paddingHorizontal: 16, paddingBottom: 16, alignItems: 'center' }}><Pressable accessibilityRole="button" onPress={openDrive} style={styles.retry}><Text style={styles.retryText}>Open in Drive</Text></Pressable></View> : null}</View> : error || !resource ? <View style={styles.state}><Text style={styles.stateText}>{error || 'This PDF is unavailable.'}</Text><Pressable accessibilityRole="button" onPress={() => { setLoading(true); void load(); }} style={styles.retry}><Text style={styles.retryText}>Retry</Text></Pressable>{routePdfUrl ? <Pressable accessibilityRole="button" onPress={openDrive} style={styles.retry}><Text style={styles.retryText}>Open in Drive</Text></Pressable> : null}</View> : <>
      <View style={styles.reader}>
        <DrivePdfPreview url={pdfPreviewUrl || resource.pdfUrl || resource.driveFileId || ''} cacheKey={pdfCacheKey} readerMode height={0} onOpenExternal={openDrive}/>
      </View>
      <View style={styles.relatedBar}>
        {relatedLinks.map((link) => <Pressable key={link.type} accessibilityRole="link" accessibilityLabel={`Open ${link.label} link`} onPress={() => void openSupplementaryResource(link.type, link.url).catch((cause) => appAlert(`Could not open ${link.label}`, cause instanceof Error ? cause.message : 'Please try again.'))} style={styles.relatedAction}><Ionicons name={link.icon} size={16} color={link.type === 'youtube' ? '#E07A7A' : '#A9BAC0'}/><Text style={styles.relatedText}>{link.label}</Text></Pressable>)}
        <Pressable accessibilityRole="link" accessibilityLabel="Open PDF in Google Drive" onPress={openDrive} style={[styles.relatedAction, styles.driveAction]}><Ionicons name="open-outline" size={15} color={Colors.primary}/><Text style={styles.driveActionText}>Open in Drive</Text></Pressable>
      </View>
    </>}

    <Modal visible={menuOpen} transparent animationType="fade" onRequestClose={() => setMenuOpen(false)}>
      <View style={styles.scrim}>
        <Pressable accessibilityRole="button" accessibilityLabel="Close actions" style={styles.scrimDismiss} onPress={() => setMenuOpen(false)} />
        <View style={styles.menu}>
          <MenuAction icon="open-outline" label="Open in Google Drive" onPress={() => { setMenuOpen(false); openDrive(); }}/>
          <MenuAction icon="share-social-outline" label="Share resource" onPress={() => void shareResource()}/>
          {owner && !v2StudyHub ? <MenuAction icon="create-outline" label="Edit resource" onPress={() => { setMenuOpen(false); router.push({ pathname: '/share-resource', params: { id: resource!.id } } as never); }}/> : null}
          {owner && !v2StudyHub ? <MenuAction icon="trash-outline" label="Delete resource" destructive onPress={() => { setMenuOpen(false); remove(); }}/> : null}
          <MenuAction icon="flag-outline" label="Report broken link" onPress={() => { setMenuOpen(false); report(); }}/>
        </View>
      </View>
    </Modal>

    <Modal visible={infoOpen} transparent animationType="fade" onRequestClose={() => setInfoOpen(false)}>
      <View style={styles.scrim}>
        <Pressable accessibilityRole="button" accessibilityLabel="Close resource information" style={styles.scrimDismiss} onPress={() => setInfoOpen(false)} />
        <View style={styles.sheet}>
          <View style={styles.sheetHeader}><Text style={styles.sheetTitle}>PDF information</Text><Pressable accessibilityRole="button" accessibilityLabel="Close information" onPress={() => setInfoOpen(false)} style={styles.closeButton}><Ionicons name="close" size={19} color={Colors.textMuted}/></Pressable></View>
          {resource ? <View style={styles.infoList}>
            <InfoRow label="Title" value={resource.title}/>{resource.fileName && resource.fileName !== resource.title ? <InfoRow label="Original filename" value={resource.fileName}/> : null}<InfoRow label="Category" value={studyResourceCategoryLabel(resource.type)}/><InfoRow label="Subject" value={resource.subject}/>
            {resource.college ? <InfoRow label="College" value={formatCollege(resource.college)}/> : null}{resource.degree ? <InfoRow label="Degree" value={formatDegree(resource.degree)}/> : null}
            {resource.studyYear ? <InfoRow label="Study year" value={`Year ${resource.studyYear}`}/> : null}{resource.semester ? <InfoRow label="Semester" value={resource.semester}/> : null}
            {resource.uploader.name && resource.uploader.name !== 'Student' ? <InfoRow label="Contributor" value={resource.uploader.name}/> : null}{resource.createdAt ? <InfoRow label="Date shared" value={new Date(resource.createdAt).toLocaleDateString()}/> : null}
          </View> : null}
          <Text style={styles.driveNotice}>The PDF is hosted in the contributor’s Google Drive. Access follows the file’s sharing settings.</Text>
        </View>
      </View>
    </Modal>

    <Modal visible={linksOpen} transparent animationType="slide" onRequestClose={() => setLinksOpen(false)}>
      <View style={styles.scrim}>
        <Pressable accessibilityRole="button" accessibilityLabel="Close related links" style={styles.scrimDismiss} onPress={() => setLinksOpen(false)} />
        <View style={styles.sheet}>
          <View style={styles.sheetHeader}><Text style={styles.sheetTitle}>Related links</Text><Pressable accessibilityRole="button" accessibilityLabel="Close related links" onPress={() => setLinksOpen(false)} style={styles.closeButton}><Ionicons name="close" size={19} color={Colors.textMuted}/></Pressable></View>
          {owner && !v2StudyHub ? <>
            <Text style={styles.fieldLabel}>YouTube</Text><TextInput accessibilityLabel="YouTube URL" value={links.youtube} onChangeText={(value) => setLinks((current) => ({ ...current, youtube: value }))} placeholder="YouTube video or playlist URL" placeholderTextColor={Colors.textMuted} autoCapitalize="none" autoCorrect={false} keyboardType="url" style={styles.input}/>
            <Text style={styles.fieldLabel}>ChatGPT shared conversation</Text><TextInput accessibilityLabel="ChatGPT shared conversation URL" value={links.chatgpt} onChangeText={(value) => setLinks((current) => ({ ...current, chatgpt: value }))} placeholder="chatgpt.com/share/..." placeholderTextColor={Colors.textMuted} autoCapitalize="none" autoCorrect={false} keyboardType="url" style={styles.input}/>
            {linkError ? <Text accessibilityRole="alert" style={styles.formError}>{linkError}</Text> : null}
            <Pressable accessibilityRole="button" disabled={savingLinks} onPress={() => void saveRelatedLinks()} style={[styles.saveButton, savingLinks && styles.disabled]}>{savingLinks ? <ActivityIndicator color={Colors.textOnPrimary}/> : <Text style={styles.saveText}>Save links</Text>}</Pressable>
          </> : relatedLinks.length ? <View style={styles.readOnlyLinks}>{relatedLinks.map((link) => <Pressable key={link.type} accessibilityRole="link" onPress={() => void openSupplementaryResource(link.type, link.url)} style={styles.linkRow}><Ionicons name={link.icon} size={18} color={Colors.primary}/><Text style={styles.linkRowText}>{link.label}</Text><Ionicons name="open-outline" size={16} color={Colors.textMuted}/></Pressable>)}</View> : <Text style={styles.driveNotice}>No related links have been added.</Text>}
        </View>
      </View>
    </Modal>
  </SafeAreaView>;
}

function MenuAction({ icon, label, onPress, destructive = false }: { icon: React.ComponentProps<typeof Ionicons>['name']; label: string; onPress: () => void; destructive?: boolean }) {
  return <Pressable accessibilityRole="button" onPress={onPress} style={styles.menuAction}><Ionicons name={icon} size={18} color={destructive ? Colors.error : Colors.textSecondary}/><Text style={[styles.menuText, destructive && styles.destructiveText]}>{label}</Text></Pressable>;
}
function InfoRow({ label, value }: { label: string; value: string }) { return <View style={styles.infoRow}><Text style={styles.infoLabel}>{label}</Text><Text style={styles.infoValue}>{value}</Text></View>; }

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.background },
  toolbar: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 3, paddingHorizontal: 5, borderBottomWidth: 1, borderBottomColor: Colors.border, backgroundColor: Colors.background },
  iconButton: { width: 40, height: 42, alignItems: 'center', justifyContent: 'center' },
  toolbarTitle: { flex: 1, minWidth: 0, color: Colors.textPrimary, fontSize: 13, fontWeight: Typography.semiBold, marginHorizontal: 4 },
  reader: { flex: 1, minHeight: 0, width: '100%', backgroundColor: Colors.background },
  state: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 22 }, stateText: { color: Colors.textMuted, textAlign: 'center', lineHeight: 20, fontSize: 13 },
  retry: { minHeight: 40, justifyContent: 'center', paddingHorizontal: 16, borderRadius: 10, backgroundColor: Colors.primarySubtle }, retryText: { color: Colors.primary, fontWeight: Typography.semiBold },
  relatedBar: { minHeight: 46, flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', alignItems: 'center', gap: 7, paddingHorizontal: 8, paddingVertical: 5, borderTopWidth: 1, borderTopColor: Colors.border, backgroundColor: Colors.background },
  relatedAction: { minHeight: 36, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingHorizontal: 11, borderRadius: 10, backgroundColor: Colors.surface }, relatedText: { color: Colors.textSecondary, fontSize: 11, fontWeight: Typography.semiBold },
  driveAction: { borderWidth: 1, borderColor: Colors.primaryBorder }, driveActionText: { color: Colors.primary, fontSize: 11, fontWeight: Typography.semiBold },
  scrim: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0, 0, 0,0.68)' }, scrimDismiss: { ...StyleSheet.absoluteFill },
  menu: { width: '100%', maxWidth: 560, alignSelf: 'center', paddingHorizontal: 12, paddingVertical: 8, borderTopLeftRadius: 18, borderTopRightRadius: 18, backgroundColor: Colors.surfaceElevated },
  menuAction: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 10, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: Colors.border }, menuText: { color: Colors.textPrimary, fontSize: 13, fontWeight: Typography.medium }, destructiveText: { color: Colors.error },
  sheet: { width: '100%', maxWidth: 560, alignSelf: 'center', maxHeight: '82%', paddingHorizontal: 17, paddingTop: 10, paddingBottom: Platform.OS === 'web' ? 20 : 28, borderTopLeftRadius: 18, borderTopRightRadius: 18, borderWidth: 1, borderColor: Colors.border, backgroundColor: Colors.surfaceElevated },
  sheetHeader: { minHeight: 42, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 5 }, sheetTitle: { color: Colors.textPrimary, fontSize: 16, fontWeight: Typography.bold }, closeButton: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center' },
  infoList: { borderTopWidth: 1, borderTopColor: Colors.border }, infoRow: { minHeight: 34, flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 16, paddingVertical: 8, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: Colors.border }, infoLabel: { color: Colors.textMuted, fontSize: 11 }, infoValue: { flex: 1, color: Colors.textPrimary, fontSize: 11, textAlign: 'right' }, driveNotice: { color: Colors.textMuted, fontSize: 11, lineHeight: 16, marginTop: 12 },
  fieldLabel: { color: Colors.textSecondary, fontSize: 12, fontWeight: Typography.semiBold, marginTop: 10, marginBottom: 5 }, input: { minHeight: 42, borderWidth: 1, borderColor: Colors.border, borderRadius: 10, paddingHorizontal: 11, color: Colors.textPrimary, backgroundColor: Colors.surface, fontSize: 12, outlineStyle: 'none' as any }, formError: { color: Colors.error, fontSize: 12, lineHeight: 17, marginTop: 8 },
  saveButton: { minHeight: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 11, backgroundColor: Colors.primary, marginTop: 14 }, saveText: { color: Colors.textOnPrimary, fontSize: 13, fontWeight: Typography.bold }, disabled: { opacity: 0.6 },
  readOnlyLinks: { gap: 6, paddingTop: 4 }, linkRow: { minHeight: 42, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 9, borderRadius: 10, backgroundColor: Colors.surface }, linkRowText: { flex: 1, color: Colors.textPrimary, fontSize: 12, fontWeight: Typography.medium },
});

