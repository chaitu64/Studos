import React, { useEffect, useState } from 'react';
import { Alert, Modal, Pressable, Share, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { BorderRadius, Colors, Spacing, Typography } from '../../constants/theme';
import { StudyResource } from '../../types/index';
import { studyResourceCategoryLabel } from '../../utils/studyResourceCategories';
import { useAuth } from '../../context/AuthContext';
import { removeStudyResource } from '../../services/resourceApi';
import { confirmDestructiveAction, showActionError } from '../../utils/confirmDestructiveAction';
import { useV2Interactions } from '../../hooks/v2/useV2Interactions';
import { isV2Enabled } from '../../services/v2/core/v2FeatureFlags';

type Props = { resource: StudyResource; onOpen: () => void; onBookmark?: () => void; onEdit?: () => void; onDelete?: () => void; compact?: boolean; feedRow?: boolean };

export const ResourceCard = React.memo(function ResourceCard({ resource, onOpen, onBookmark, onEdit, onDelete, compact = false, feedRow = false }: Props) {
  const { session } = useAuth();
  const isV2 = resource.source === 'v2';
  const { bookmarked: v2Bookmarked, seed, setBookmarked, pending } = useV2Interactions({ source: isV2 ? 'v2' : 'legacy', id: resource.id });
  useEffect(() => { if (isV2) seed({ bookmarked: Boolean(resource.isBookmarked) }); }, [isV2, seed, resource.isBookmarked]);
  const bookmarked = isV2 ? v2Bookmarked : Boolean(resource.isBookmarked);
  const handleBookmark = () => {
    if (!isV2 || !isV2Enabled('V2_INTERACTIONS')) { onBookmark?.(); return; }
    void setBookmarked(!v2Bookmarked).catch((cause) => Alert.alert('Bookmark unavailable', cause instanceof Error ? cause.message : 'Please try again later.'));
  };
  const owner = Boolean(session?.user.id && session.user.id === resource.uploader.id);
  const [isHovered, setIsHovered] = useState(false);
  const [isFocused, setIsFocused] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [infoOpen, setInfoOpen] = useState(false);
  const fileName = resource.title;
  const academicMeta = [
    resource.degree,
    resource.studyYear ? `Year ${resource.studyYear}` : null,
    resource.semester ? `Semester ${resource.semester}` : null,
  ].filter(Boolean);
  if (compact) return (
    <View style={[styles.compactRow, feedRow && styles.feedRow]}>
      <View style={styles.feedTopRow}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Open ${fileName}, ${resource.subject}`}
        accessibilityHint="Opens the full-screen PDF reader"
        onPress={onOpen}
        onHoverIn={() => setIsHovered(true)}
        onHoverOut={() => setIsHovered(false)}
        onFocus={() => setIsFocused(true)}
        onBlur={() => setIsFocused(false)}
        style={({ pressed }) => [styles.feedOpen, pressed && styles.feedPressed, (isHovered || isFocused) && styles.feedHovered]}
      >
        <Ionicons name="document-text" size={19} color={Colors.primary} style={styles.feedIcon}/>
        <View style={styles.feedCopy}>
          <Text style={styles.feedTitle} numberOfLines={2} ellipsizeMode="tail">{fileName}</Text>
          <Text style={styles.feedSubject} numberOfLines={2} ellipsizeMode="tail">{resource.subject}</Text>
          <Text style={styles.feedMetaLine} numberOfLines={1} ellipsizeMode="tail">{[studyResourceCategoryLabel(resource.type), ...academicMeta].filter(Boolean).join(' · ')}</Text>
        </View>
      </Pressable>
      {onBookmark || (isV2 && isV2Enabled('V2_INTERACTIONS')) ? <TouchableOpacity accessibilityRole="button" accessibilityLabel={bookmarked ? 'Remove saved PDF' : 'Save PDF'} accessibilityState={{ selected: bookmarked, disabled: isV2 && pending }} disabled={isV2 && pending} onPress={handleBookmark} style={styles.feedSaveButton}>
        <Ionicons name={bookmarked ? 'bookmark' : 'bookmark-outline'} size={19} color={bookmarked ? Colors.primary : Colors.textMuted} />
      </TouchableOpacity> : null}
      <TouchableOpacity accessibilityRole="button" accessibilityLabel="More PDF actions" accessibilityState={{ expanded: menuOpen }} onPress={() => { setInfoOpen(false); setMenuOpen(true); }} style={styles.feedMenuButton}>
        <Ionicons name="ellipsis-vertical" size={18} color={Colors.textSecondary}/>
      </TouchableOpacity>
      </View>
      <Modal visible={menuOpen} transparent animationType="fade" onRequestClose={() => { setMenuOpen(false); setInfoOpen(false); }}>
        <View style={styles.menuScrim}>
          <Pressable accessibilityRole="button" accessibilityLabel="Close PDF actions" style={StyleSheet.absoluteFill} onPress={() => { setMenuOpen(false); setInfoOpen(false); }} />
          <View style={styles.menuSheet}>
            <View style={styles.menuHeader}><Text style={styles.menuTitle}>{infoOpen ? 'PDF information' : 'Resource actions'}</Text><Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={() => { setMenuOpen(false); setInfoOpen(false); }} hitSlop={8}><Ionicons name="close" size={20} color={Colors.textMuted}/></Pressable></View>
            {infoOpen ? <View style={styles.infoRows}>
              {[['Title', resource.title], ['Subject', resource.subject], ['Category', studyResourceCategoryLabel(resource.type)], ['College', resource.college], ['Degree', resource.degree], ['Study year', resource.studyYear ? `Year ${resource.studyYear}` : undefined], ['Semester', resource.semester ? `Semester ${resource.semester}` : undefined], ['Contributor', resource.uploader.name !== 'STUDOS member' ? resource.uploader.name : undefined]].filter((row): row is [string, string] => Boolean(row[1])).map(([label, value]) => <View key={label} style={styles.infoRow}><Text style={styles.infoLabel}>{label}</Text><Text style={styles.infoValue}>{value}</Text></View>)}
            </View> : <>
              <Pressable accessibilityRole="button" onPress={() => { setMenuOpen(false); void Share.share({ title: resource.title, message: `${resource.title}\n${resource.pdfUrl || ''}` }).catch((cause) => Alert.alert('Could not share PDF', cause instanceof Error ? cause.message : 'Please try again.')); }} style={styles.menuAction}><Ionicons name="share-social-outline" size={18} color={Colors.textSecondary}/><Text style={styles.menuActionText}>Share resource</Text></Pressable>
              <Pressable accessibilityRole="button" onPress={() => setInfoOpen(true)} style={styles.menuAction}><Ionicons name="information-circle-outline" size={18} color={Colors.textSecondary}/><Text style={styles.menuActionText}>Resource information</Text></Pressable>
              {owner ? <Pressable accessibilityRole="button" onPress={() => { setMenuOpen(false); if (onEdit) onEdit(); else router.push({ pathname: '/share-resource', params: { id: resource.id } } as never); }} style={styles.menuAction}><Ionicons name="create-outline" size={18} color={Colors.textSecondary}/><Text style={styles.menuActionText}>Edit resource</Text></Pressable> : null}
              {owner ? <Pressable accessibilityRole="button" onPress={() => {
                setMenuOpen(false);
                if (onDelete) { onDelete(); return; }
                confirmDestructiveAction({
                  title: 'Delete PDF?',
                  message: 'This removes the Study Hub entry. The file remains in your Drive.',
                  onConfirm: () => {
                    void removeStudyResource(resource.id).catch((cause) => {
                      showActionError('Could not delete PDF', cause instanceof Error ? cause.message : 'Please try again.');
                    });
                  },
                });
              }} style={[styles.menuAction, styles.deleteAction]}><Ionicons name="trash-outline" size={18} color={Colors.error}/><Text style={[styles.menuActionText, styles.deleteText]}>Delete resource</Text></Pressable> : null}
            </>}
          </View>
        </View>
      </Modal>
    </View>
  );

  return (
    <View style={styles.card}>
      <View style={styles.topRow}>
        <Pressable accessibilityRole="button" accessibilityLabel={`Open ${fileName}, ${resource.subject}`} onPress={onOpen} style={({ pressed }) => [styles.openArea, pressed && styles.pressed]}>
          <View style={styles.fileIcon}><Ionicons name="document-text" size={21} color={Colors.primary} /></View>
          <View style={styles.copy}>
            <Text style={styles.title} numberOfLines={2}>{fileName}</Text>
            <Text style={styles.subject} numberOfLines={1}>{resource.subject}</Text>
          </View>
        </Pressable>
      {onBookmark || (isV2 && isV2Enabled('V2_INTERACTIONS')) ? <TouchableOpacity accessibilityRole="button" accessibilityLabel={bookmarked ? 'Remove saved PDF' : 'Save PDF'} accessibilityState={{ selected: bookmarked, disabled: isV2 && pending }} disabled={isV2 && pending} onPress={handleBookmark} style={styles.saveButton}>
          <Ionicons name={bookmarked ? 'bookmark' : 'bookmark-outline'} size={20} color={bookmarked ? Colors.primary : Colors.textMuted} />
        </TouchableOpacity> : null}
      </View>

      <View style={styles.metadata}>
        <View style={[styles.metaPill, styles.categoryPill]}><Text style={[styles.metaText, styles.categoryText]} numberOfLines={1}>{studyResourceCategoryLabel(resource.type)}</Text></View>
        {academicMeta.map((item) => <View key={item} style={styles.metaPill}><Text style={styles.metaText} numberOfLines={2}>{item}</Text></View>)}
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  card: { width: 292, backgroundColor: Colors.surface, borderRadius: BorderRadius.xl, borderWidth: 1, borderColor: Colors.cardBorder, padding: 16, marginRight: 12 },
  compactRow: { width: '100%', minWidth: 0, padding: 10, marginBottom: 7, borderWidth: 1, borderColor: Colors.border, borderRadius: 10, backgroundColor: Colors.surface },
  feedRow: { maxWidth: 840, alignSelf: 'center', paddingHorizontal: Spacing.screenPadding, paddingVertical: 10, marginBottom: 0, borderWidth: 0, borderRadius: 0, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: Colors.divider, backgroundColor: Colors.background },
  feedTopRow: { width: '100%', minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 4 },
  feedOpen: { flex: 1, minWidth: 0, minHeight: 48, paddingVertical: 2, flexDirection: 'row', alignItems: 'flex-start', gap: 9 },
  feedPressed: { opacity: 0.78 }, feedHovered: { backgroundColor: Colors.surface },
  feedIcon: { marginTop: 1 }, feedCopy: { flex: 1, minWidth: 0, gap: 2 },
  feedTitle: { color: Colors.textPrimary, fontSize: 14, lineHeight: 19, fontWeight: Typography.semiBold },
  feedSubject: { color: Colors.textSecondary, fontSize: 12, lineHeight: 16 },
  feedMetaLine: { color: Colors.textMuted, fontSize: 11, lineHeight: 15, marginTop: 2 },
  categoryPill: { maxWidth: '100%', borderRadius: 5, paddingHorizontal: 6, paddingVertical: 2, backgroundColor: Colors.primarySubtle },
  categoryText: { color: Colors.primary, fontSize: 10, lineHeight: 14, textTransform: 'capitalize' },
  feedSaveButton: { width: 44, height: 44, flexShrink: 0, alignItems: 'center', justifyContent: 'center' },
  feedMenuButton: { width: 44, height: 44, flexShrink: 0, alignItems: 'center', justifyContent: 'center' },
  menuScrim: { flex: 1, justifyContent: 'flex-end', paddingHorizontal: 10, backgroundColor: 'rgba(4,6,10,0.65)' },
  menuSheet: { width: '100%', maxWidth: 560, alignSelf: 'center', marginBottom: 8, paddingHorizontal: 15, paddingBottom: 12, borderRadius: 16, borderWidth: 1, borderColor: Colors.border, backgroundColor: Colors.surfaceElevated },
  menuHeader: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: 1, borderBottomColor: Colors.border },
  menuTitle: { color: Colors.textPrimary, fontSize: 14, fontWeight: Typography.semiBold },
  menuAction: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 11, borderBottomWidth: 1, borderBottomColor: Colors.border },
  menuActionText: { color: Colors.textPrimary, fontSize: 13, fontWeight: Typography.medium },
  deleteAction: { borderBottomWidth: 0 }, deleteText: { color: Colors.error },
  infoRows: { paddingTop: 4 },
  infoRow: { minHeight: 34, flexDirection: 'row', justifyContent: 'space-between', gap: 12, paddingVertical: 8, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: Colors.border },
  infoLabel: { color: Colors.textMuted, fontSize: 11 }, infoValue: { flex: 1, color: Colors.textPrimary, fontSize: 11, textAlign: 'right' },
  topRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  openArea: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  fileIcon: { width: 40, height: 40, borderRadius: 10, backgroundColor: Colors.primarySubtle, alignItems: 'center', justifyContent: 'center' },
  copy: { flex: 1, minWidth: 0, paddingTop: 1, gap: 5 },
  title: { color: Colors.textPrimary, fontSize: 15, lineHeight: 21, fontWeight: Typography.semiBold },
  subject: { color: Colors.textSecondary, fontSize: 13, lineHeight: 18 },
  saveButton: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center', borderRadius: 10 },
  metadata: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6, marginTop: 10, minHeight: 24 },
  metaPill: { maxWidth: '100%', flexShrink: 1, backgroundColor: Colors.surfaceHighlight, borderRadius: 6, paddingHorizontal: 8, paddingVertical: 4 },
  metaText: { color: Colors.textSecondary, fontSize: 11, lineHeight: 15, fontWeight: Typography.medium, flexShrink: 1 },
  fileSize: { color: Colors.textMuted, fontSize: 11, lineHeight: 16, marginLeft: 2 },
  pressed: { opacity: 0.86 },
});
