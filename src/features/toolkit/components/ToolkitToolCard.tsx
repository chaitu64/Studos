import React, { useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { Colors, Typography, BorderRadius } from '../../../constants/theme';
import { safeExternalUrl } from '../../../services/v2/toolkit/v2ToolkitAdapter';
import type { ToolkitTool } from '../../../services/v2/toolkit/v2ToolkitRepository';

export function ToolkitToolCard({ tool, bookmarked = false }: { tool: ToolkitTool; bookmarked?: boolean }) {
  const logoUrl = safeExternalUrl(tool.logo_url);
  const [failedLogoUrl, setFailedLogoUrl] = useState<string | null>(null);
  const logoFailed = Boolean(logoUrl && failedLogoUrl === logoUrl);
  return <Pressable accessibilityRole="button" accessibilityLabel={`View ${tool.name}`} onPress={() => router.push({ pathname: '/toolkit/[id]', params: { id: tool.id } } as never)} style={({ pressed }) => [styles.card, pressed && styles.pressed]}>
    <View style={styles.top}>
      <View style={styles.logoBox}>{logoUrl && !logoFailed ? <Image source={{ uri: logoUrl }} onError={() => setFailedLogoUrl(logoUrl)} style={styles.logo} resizeMode="contain"/> : <Ionicons name="grid-outline" size={23} color={Colors.textMuted}/>}</View>
      <View style={styles.titleWrap}><Text numberOfLines={1} style={styles.title}>{tool.name}</Text><Text numberOfLines={2} style={styles.description}>{tool.description || 'No description provided.'}</Text></View>
      <Pressable accessibilityRole="button" accessibilityLabel={bookmarked ? 'Saved tool' : 'Save tool'} accessibilityState={{ disabled: true }} accessibilityHint="Toolkit bookmark changes are disabled in the read-only preview" disabled style={styles.bookmark}><Ionicons name={bookmarked ? 'bookmark' : 'bookmark-outline'} size={19} color={bookmarked ? Colors.primary : Colors.textMuted}/></Pressable>
    </View>
    <View style={styles.chips}>
      <View style={[styles.verified, tool.verification_status !== 'verified' && styles.unverified]}><Ionicons name={tool.verification_status === 'verified' ? 'checkmark-circle' : 'time-outline'} size={13} color={tool.verification_status === 'verified' ? Colors.success : Colors.warning}/><Text style={styles.verifiedText}>{tool.verification_status === 'verified' ? 'Verified directory listing' : tool.verification_status === 'pending' ? 'Pending verification' : 'Rejected submission'}</Text></View>
      {tool.pricing_model ? <Text style={styles.price} numberOfLines={1}>{tool.pricing_model}</Text> : null}
      {tool.categories.slice(0, 2).map((category) => <Text key={category.id} style={styles.category} numberOfLines={1}>{category.name}</Text>)}
      {tool.activeOffers.length > 0 ? <View style={styles.offer}><Ionicons name="pricetag-outline" size={12} color={Colors.primary}/><Text style={styles.offerText}>Student offer</Text></View> : null}
    </View>
  </Pressable>;
}

const styles = StyleSheet.create({
  card: { padding: 14, borderWidth: 1, borderColor: Colors.border, borderRadius: BorderRadius.lg, backgroundColor: Colors.card, gap: 12 },
  top: { flexDirection: 'row', alignItems: 'flex-start', gap: 11 },
  bookmark: { minWidth: 28, minHeight: 32, alignItems: 'center', justifyContent: 'center' },
  logoBox: { width: 42, height: 42, flexShrink: 0, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: Colors.border, borderRadius: 11, backgroundColor: Colors.surface },
  logo: { width: 31, height: 31 }, titleWrap: { flex: 1, minWidth: 0, gap: 4 },
  title: { color: Colors.textPrimary, fontSize: 14, lineHeight: 18, fontWeight: Typography.semiBold },
  description: { color: Colors.textMuted, fontSize: 12, lineHeight: 17 }, chips: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 7 },
  verified: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 4, paddingHorizontal: 7, borderRadius: 14, backgroundColor: Colors.surface },
  verifiedText: { color: Colors.textSecondary, fontSize: 10, fontWeight: Typography.medium },
  unverified: { backgroundColor: Colors.warningSubtle },
  price: { maxWidth: 130, overflow: 'hidden', color: Colors.textSecondary, fontSize: 10, paddingHorizontal: 7, paddingVertical: 4, borderRadius: 14, backgroundColor: Colors.surface },
  category: { maxWidth: 145, overflow: 'hidden', color: Colors.textMuted, fontSize: 10, paddingHorizontal: 7, paddingVertical: 4, borderRadius: 14, backgroundColor: Colors.surface },
  offer: { flexDirection: 'row', alignItems: 'center', gap: 3, paddingHorizontal: 7, paddingVertical: 4, borderRadius: 14, backgroundColor: Colors.primarySubtle },
  offerText: { color: Colors.primary, fontSize: 10, fontWeight: Typography.semiBold }, pressed: { opacity: 0.82 },
});
