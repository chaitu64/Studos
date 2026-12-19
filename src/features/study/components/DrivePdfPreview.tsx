import React, { useEffect, useMemo, useState } from 'react';
import { Linking, Modal, Platform, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import WebView from 'react-native-webview';
import { normalizeDriveUrl } from '@/services/shared/storage/driveUrl';
import { Colors } from '@/constants/theme';
import { Skeleton, SkeletonGroup } from '@/components/ui/Skeleton';

type Props = { url: string; height?: number; readerMode?: boolean; onOpenExternal?: () => void };

export function DrivePdfPreview({ url, height = 460, readerMode = false, onOpenExternal }: Props) {
  const [status, setStatus] = useState<'loading' | 'frame-ready' | 'error'>('loading');
  const [expanded, setExpanded] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const drive = useMemo(() => { try { return normalizeDriveUrl(url); } catch { return null; } }, [url]);
  const previewUrl = useMemo(() => drive && drive.kind === 'file' ? `https://drive.google.com/file/d/${drive.id}/preview` : null, [drive]);
  const openExternal = () => {
    if (!drive?.url) return;
    if (onOpenExternal) onOpenExternal();
    else void Linking.openURL(drive.url).catch(() => undefined);
  };
  useEffect(() => {
    if (!readerMode || status !== 'loading') return;
    const timeout = setTimeout(() => setStatus('error'), 20000);
    return () => clearTimeout(timeout);
  }, [attempt, readerMode, status, url]);

  if (!previewUrl) return <View style={[styles.state, readerMode ? styles.readerError : { height }]}><Ionicons name="document-text-outline" size={24} color={Colors.textMuted}/><Text style={styles.message}>This PDF preview is unavailable. Check the Drive link or open the document in Drive.</Text>{drive?.url ? <TouchableOpacity accessibilityRole="button" style={styles.retryAction} onPress={openExternal}><Text style={styles.actionText}>Open in Drive</Text></TouchableOpacity> : null}</View>;

  const renderFrame = (frameHeight: number | string) => Platform.OS === 'web' ? React.createElement('iframe' as React.ElementType, {
      src: previewUrl,
      title: 'Google Drive PDF preview',
      allowFullScreen: true,
      allow: 'fullscreen',
      referrerPolicy: 'strict-origin-when-cross-origin',
      // This only confirms the iframe document responded. Google does not expose
      // the PDF render state cross-origin, so the reader keeps an external-open fallback.
      onLoad: () => setStatus('frame-ready'),
      onError: () => setStatus('error'),
      style: { width: '100%', height: frameHeight, border: 0, backgroundColor: Colors.background, display: 'block' },
    }) : <WebView
      source={{ uri: previewUrl }}
      originWhitelist={['https://*']}
      javaScriptEnabled
      domStorageEnabled
      onLoad={() => setStatus('frame-ready')}
      onError={() => setStatus('error')}
      onHttpError={({ nativeEvent }) => { if (nativeEvent.statusCode >= 400) setStatus('error'); }}
      onShouldStartLoadWithRequest={({ url: nextUrl }) => /^https:\/\/(drive|accounts|docs)\.google\.com\//i.test(nextUrl) || nextUrl === 'about:blank'}
      style={readerMode ? styles.readerWebView : [styles.webView, { height: frameHeight as number }]}
    />;
  const frame = (frameHeight: number | string) => <View key={attempt} style={[styles.frame, readerMode && styles.readerFrame, !readerMode && { height: frameHeight as number }]}>
    {renderFrame(frameHeight)}
    {status === 'loading' ? <View pointerEvents="none" style={styles.overlay}><SkeletonGroup style={{ width: '88%', maxWidth: 520, gap: 12 }} accessibilityLabel="Loading Google Drive preview"><Skeleton width="55%" height={14} borderRadius={7} /><Skeleton width="100%" height={260} borderRadius={14} /><Skeleton width="70%" height={12} borderRadius={6} /></SkeletonGroup></View> : null}
    {status === 'error' ? <View style={styles.overlay}><Text style={styles.message}>Unable to display this PDF. Check the file’s Drive sharing permissions, retry the preview, or open it in Drive.</Text><View style={styles.errorActions}><TouchableOpacity accessibilityRole="button" style={styles.retryAction} onPress={() => { setStatus('loading'); setAttempt((value) => value + 1); }}><Text style={styles.actionText}>Retry preview</Text></TouchableOpacity><TouchableOpacity accessibilityRole="button" style={styles.retryAction} onPress={openExternal}><Text style={styles.actionText}>Open in Drive</Text></TouchableOpacity></View></View> : null}
  </View>;

  return <View style={readerMode ? styles.readerRoot : undefined}>
    {!readerMode ? <View style={styles.actions}>
      <TouchableOpacity accessibilityRole="button" style={styles.action} onPress={() => setExpanded(true)}><Text style={styles.actionText}>Full screen</Text></TouchableOpacity>
    </View> : null}
    {!readerMode ? frame(height) : null}
    {readerMode ? frame('100%') : null}
    <Modal visible={expanded} animationType="slide" presentationStyle="fullScreen" onRequestClose={() => setExpanded(false)} supportedOrientations={['portrait', 'landscape']}>
      <View style={styles.modal}><View style={styles.modalHeader}><Text style={styles.modalTitle}>PDF reader</Text><TouchableOpacity accessibilityRole="button" accessibilityLabel="Close PDF reader" style={styles.closeButton} onPress={() => setExpanded(false)}><Ionicons name="close" size={20} color={Colors.textPrimary}/><Text style={styles.actionText}>Close</Text></TouchableOpacity></View>{frame('100%')}</View>
    </Modal>
  </View>;
}

const styles = StyleSheet.create({
  frame: { overflow: 'hidden', borderRadius: 16, backgroundColor: Colors.surface, borderWidth: 1, borderColor: Colors.border, marginVertical: 14 },
  readerRoot: { flex: 1, width: '100%' },
  readerFrame: { flex: 1, marginVertical: 0, borderRadius: 0, borderWidth: 0, backgroundColor: Colors.background },
  webView: { flex: 1, backgroundColor: Colors.surface },
  readerWebView: { flex: 1, width: '100%', backgroundColor: Colors.background },
  actions: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end', gap: 8, marginTop: 14 },
  action: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 14, borderRadius: 12, backgroundColor: Colors.primarySubtle },
  actionText: { color: Colors.primary, fontWeight: '700', fontSize: 13 },
  readAction: { minHeight: 48, marginTop: 4, marginBottom: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderRadius: 12, backgroundColor: Colors.primary },
  readActionText: { color: Colors.textOnPrimary, fontWeight: '700', fontSize: 14 },
  modal: { flex: 1, paddingTop: Platform.OS === 'web' ? 0 : 32, backgroundColor: Colors.background },
  modalHeader: { minHeight: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16 },
  modalTitle: { color: Colors.textPrimary, fontWeight: '700', fontSize: 16 },
  overlay: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center', gap: 10, backgroundColor: Colors.surface },
  state: { alignItems: 'center', justifyContent: 'center', padding: 20, backgroundColor: Colors.surface, borderRadius: 16, borderWidth: 1, borderColor: Colors.border, marginVertical: 14 },
  compactState: { minHeight: 112, marginVertical: 0, borderRadius: 12 },
  closeButton: { minHeight: 44, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 6 },
  retryAction: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 14, borderRadius: 10, backgroundColor: Colors.primarySubtle },
  errorActions: { flexDirection: 'row', gap: 8, flexWrap: 'wrap', justifyContent: 'center' },
  readerError: { flex: 1, width: '100%', marginVertical: 0, borderWidth: 0, borderRadius: 0, backgroundColor: Colors.background },
  message: { color: Colors.textMuted, textAlign: 'center', fontSize: 13, lineHeight: 20, paddingHorizontal: 16 },
});
