import React from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Typography } from '@/constants/theme';
import { appAlert } from '@/utils/appAlert';

export type PhotoAsset = ImagePicker.ImagePickerAsset;

type Props = {
  assets: PhotoAsset[];
  onChange: (assets: PhotoAsset[]) => void;
  max?: number;
};

export function PhotoAttachments({ assets, onChange, max = 5 }: Props) {
  const pick = async () => {
    try {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) throw new Error('Allow photo access to add images.');
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'], allowsMultipleSelection: true,
        selectionLimit: Math.max(1, max - assets.length), quality: 0.9,
      });
      if (!result.canceled) onChange([...assets, ...result.assets].slice(0, max));
    } catch (cause) {
      appAlert('Could not add photos', cause instanceof Error ? cause.message : 'Please try again.');
    }
  };

  return <View style={styles.wrap}>
    <View style={styles.header}>
      <View><Text style={styles.label}>Photos <Text style={styles.optional}>(optional)</Text></Text><Text style={styles.hint}>Add up to {max} photos</Text></View>
      <Pressable accessibilityRole="button" accessibilityLabel="Add photos" disabled={assets.length >= max} onPress={() => void pick()} style={[styles.add, assets.length >= max && styles.disabled]}>
        <Ionicons name="images-outline" size={17} color={Colors.primary}/><Text style={styles.addText}>Add photos</Text>
      </Pressable>
    </View>
    {assets.length ? <View style={styles.grid}>{assets.map((asset, index) => <View key={`${asset.uri}:${index}`} style={styles.item}>
      <Image source={{ uri: asset.uri }} style={styles.image} resizeMode="cover" />
      <Pressable accessibilityRole="button" accessibilityLabel={`Remove photo ${index + 1}`} onPress={() => onChange(assets.filter((_, itemIndex) => itemIndex !== index))} style={styles.remove}><Ionicons name="close" size={14} color="#fff"/></Pressable>
    </View>)}</View> : null}
  </View>;
}

const styles = StyleSheet.create({
  wrap: { gap: 9 }, header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }, label: { color: Colors.textSecondary, fontSize: 12, fontWeight: Typography.semiBold }, optional: { color: Colors.textMuted, fontWeight: Typography.regular }, hint: { color: Colors.textMuted, fontSize: 10, marginTop: 3 }, add: { minHeight: 40, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 11, borderWidth: 1, borderColor: Colors.primary, borderRadius: 10, backgroundColor: Colors.primarySubtle }, addText: { color: Colors.primary, fontSize: 11, fontWeight: Typography.semiBold }, disabled: { opacity: 0.45 }, grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 }, item: { width: 74, height: 74, position: 'relative', borderRadius: 9, overflow: 'hidden', backgroundColor: Colors.surfaceHighlight }, image: { width: '100%', height: '100%' }, remove: { position: 'absolute', top: 4, right: 4, width: 22, height: 22, alignItems: 'center', justifyContent: 'center', borderRadius: 11, backgroundColor: 'rgba(0,0,0,0.7)' },
});
