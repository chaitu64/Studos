import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Linking, NativeModules, Platform, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { resolvePdfPreviewSource } from '@/features/study/utils/pdfPreviewSource.mjs';
import { prepareStudyPdf } from '@/features/study/utils/pdfCache';
import { Colors } from '@/constants/theme';

type Props = { url: string; cacheKey?: string; height?: number; readerMode?: boolean; onOpenExternal?: () => void };
type PdfComponent = React.ComponentType<Record<string, unknown>>;
type PreviewState = { key: string; status: 'loading' | 'ready' | 'error'; fileUri?: string; message?: string };
type ProgressState = { key: string; value: number };

function findNativePdfComponent(): PdfComponent | null {
  if (Platform.OS === 'web' || !NativeModules.PdfManager) return null;
  try {
    // The PDF module has native bindings, so load it only in a build that registered them.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const module = require('react-native-pdf') as { default?: PdfComponent } | PdfComponent;
    return (typeof module === 'function' ? module : module.default) || null;
  } catch {
    return null;
  }
}

const NativePdf = findNativePdfComponent();

export function DrivePdfPreview({ url, cacheKey, height = 460, readerMode = false, onOpenExternal }: Props) {
  const sourceKey = `${cacheKey || ''}|${url}`;
  const [attempt, setAttempt] = useState(0);
  const [progress, setProgress] = useState<ProgressState>({ key: '', value: 0 });
  const [state, setState] = useState<PreviewState>({ key: '', status: 'loading' });
  const source = useMemo(() => {
    try { return resolvePdfPreviewSource(url); }
    catch (cause) { return { error: cause instanceof Error ? cause.message : 'This PDF link is invalid.' }; }
  }, [url]);
  const renderKey = `${sourceKey}|${attempt}`;
  const openExternal = () => {
    if (onOpenExternal) { onOpenExternal(); return; }
    const target = 'openUrl' in source ? source.openUrl : url;
    if (target) void Linking.openURL(target).catch(() => undefined);
  };

  useEffect(() => {
    let active = true;
    if ('error' in source || !NativePdf) return () => { active = false; };
    void prepareStudyPdf(url, cacheKey || sourceKey).then((fileUri) => {
      if (active) setState({ key: renderKey, status: 'ready', fileUri });
    }).catch((cause: unknown) => {
      if (active) setState({ key: renderKey, status: 'error', message: cause instanceof Error ? cause.message : 'This PDF could not be loaded.' });
    });
    return () => { active = false; };
  }, [cacheKey, renderKey, source, sourceKey, url]);

  const current = state.key === renderKey ? state : 'error' in source
    ? { key: renderKey, status: 'error' as const, message: source.error }
    : !NativePdf
      ? { key: renderKey, status: 'error' as const, message: 'In-app PDF reading needs the StudOS development build. Open the source document while using Expo Go.' }
      : { key: renderKey, status: 'loading' as const };
  const downloadProgress = progress.key === renderKey ? progress.value : 0;
  const fallbackLabel = 'kind' in source && source.kind === 'drive' ? 'Open in Drive' : 'Open source link';
  const wrapperStyle = [styles.root, readerMode ? styles.readerRoot : { height }];
  const action = <TouchableOpacity accessibilityRole="button" style={styles.action} onPress={openExternal}><Text style={styles.actionText}>{fallbackLabel}</Text></TouchableOpacity>;

  if (Platform.OS === 'web' && 'kind' in source) {
    const webUrl = source.kind === 'drive' ? `https://drive.google.com/file/d/${source.id}/preview` : source.openUrl;
    return <View style={wrapperStyle}>{React.createElement('iframe' as React.ElementType, { src: webUrl, title: 'Study PDF preview', style: { width: '100%', height: '100%', minHeight: readerMode ? undefined : height, border: 0, backgroundColor: Colors.background } })}</View>;
  }

  if (current.status === 'error') return <View style={[styles.errorState, readerMode ? styles.readerError : { height }]}>
    <Ionicons name="document-text-outline" size={26} color={Colors.textMuted}/>
    <Text style={styles.message}>{current.message}</Text>
    <View style={styles.actions}>{action}{NativePdf ? <TouchableOpacity accessibilityRole="button" style={styles.action} onPress={() => { setAttempt((value) => value + 1); }}><Text style={styles.actionText}>Retry</Text></TouchableOpacity> : null}</View>
  </View>;

  if (!NativePdf || current.status !== 'ready' || !current.fileUri) return <View style={[styles.loadingState, readerMode ? styles.readerError : { height }]} accessibilityLabel="Preparing PDF preview">
    <ActivityIndicator size="large" color={Colors.primary}/>
    <Text style={styles.message}>{downloadProgress > 0 ? `Loading PDF · ${Math.round(downloadProgress * 100)}%` : 'Preparing PDF preview…'}</Text>
  </View>;

  return <View style={wrapperStyle}>
    <NativePdf
      source={{ uri: current.fileUri, cache: true }}
      style={styles.pdf}
      fitPolicy={0}
      minScale={1}
      maxScale={4}
      scale={1}
      spacing={8}
      horizontal={false}
      enablePaging={false}
      enableDoubleTapZoom
      showsVerticalScrollIndicator
      showsHorizontalScrollIndicator={false}
      trustAllCerts={false}
      onLoadProgress={(value: number) => setProgress({ key: renderKey, value })}
      onLoadComplete={() => setState({ key: renderKey, status: 'ready', fileUri: current.fileUri })}
      onError={() => setState({ key: renderKey, status: 'error', message: 'The downloaded file was not a readable PDF. Check its sharing permissions or file format, then retry.' })}
    />
  </View>;
}

const styles = StyleSheet.create({
  root: { width: '100%', overflow: 'hidden', borderRadius: 12, backgroundColor: Colors.background },
  readerRoot: { flex: 1, minHeight: 0, borderRadius: 0 },
  readerError: { flex: 1, minHeight: 0, borderRadius: 0 },
  pdf: { flex: 1, width: '100%', backgroundColor: Colors.background },
  loadingState: { alignItems: 'center', justifyContent: 'center', gap: 12, padding: 20, backgroundColor: Colors.background },
  errorState: { alignItems: 'center', justifyContent: 'center', gap: 12, padding: 20, backgroundColor: Colors.background },
  message: { color: Colors.textMuted, textAlign: 'center', fontSize: 13, lineHeight: 20, paddingHorizontal: 12 },
  actions: { flexDirection: 'row', justifyContent: 'center', flexWrap: 'wrap', gap: 8 },
  action: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 14, borderRadius: 10, backgroundColor: Colors.primarySubtle },
  actionText: { color: Colors.primary, fontWeight: '700', fontSize: 13 },
});
