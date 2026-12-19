import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Colors, Typography, Spacing } from '../../constants/theme';
import { MyTeamsExperience } from '../../features/connect/components/MyTeamsExperience';

export default function MyTeamsScreen() {
  return <SafeAreaView style={styles.safe} edges={['top']}>
    <View style={styles.header}>
      <Pressable accessibilityRole="button" accessibilityLabel="Back to Open Roles" onPress={() => router.replace({ pathname: '/(tabs)/swipe', params: { section: 'roles' } } as never)} style={styles.back}>
        <Ionicons name="chevron-back" size={22} color={Colors.textPrimary}/>
      </Pressable>
      <Text accessibilityRole="header" style={styles.title}>My Teams</Text>
    </View>
    <View style={styles.content}><MyTeamsExperience/></View>
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.background },
  header: { width: '100%', maxWidth: 760, alignSelf: 'center', minHeight: 54, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: Spacing.screenPadding },
  back: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  title: { color: Colors.textPrimary, fontSize: 20, fontWeight: Typography.bold },
  content: { flex: 1, minHeight: 0, width: '100%', maxWidth: 760, alignSelf: 'center', paddingHorizontal: Spacing.screenPadding },
});
