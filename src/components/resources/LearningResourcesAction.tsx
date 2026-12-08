import React from 'react';
import { Alert, Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { StudyResource } from '../../types';
import { Colors } from '../../constants/theme';
import { normalizeResourceLinkUrl } from '../../services/studyResourceLinkValidation';

export function LearningResourcesAction({ resource }: { resource: StudyResource }) {
  const open = async (kind: 'youtube' | 'chatgpt', rawUrl?: string) => {
    if (!rawUrl) return;
    try { await Linking.openURL(normalizeResourceLinkUrl(kind, rawUrl)); }
    catch (cause) { Alert.alert('Link unavailable', cause instanceof Error ? cause.message : 'This learning link could not be opened.'); }
  };
  if (!resource.youtubeLink && !resource.chatgptLink) return null;
  return <View style={styles.row}>
    {resource.youtubeLink ? <Pressable accessibilityRole="link" onPress={() => void open('youtube', resource.youtubeLink)} style={styles.action}><Ionicons name="logo-youtube" size={16} color="#E88982"/><Text style={styles.text}>Watch YouTube</Text></Pressable> : null}
    {resource.chatgptLink ? <Pressable accessibilityRole="link" onPress={() => void open('chatgpt', resource.chatgptLink)} style={styles.action}><Ionicons name="chatbubbles-outline" size={16} color={Colors.accentCyan}/><Text style={styles.text}>Open ChatGPT</Text></Pressable> : null}
  </View>;
}
const styles = StyleSheet.create({ row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingVertical: 10 }, action: { minHeight: 38, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingHorizontal: 11, borderRadius: 10, backgroundColor: Colors.surface, borderWidth: 1, borderColor: Colors.border }, text: { color: Colors.textPrimary, fontSize: 11, fontWeight: '600' } });
