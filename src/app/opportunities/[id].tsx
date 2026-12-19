import React from 'react';
import { router } from 'expo-router';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Colors, Spacing, Typography } from '../../constants/theme';

// Keep old notification and external links resolvable after feature retirement.
export default function RetiredOpportunityRoute() {
  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.content}>
        <Text style={styles.title}>This feature is no longer available</Text>
        <Text style={styles.body}>Opportunities have been removed from StudOS.</Text>
        <TouchableOpacity accessibilityRole="button" onPress={() => router.replace('/(tabs)')}>
          <Text style={styles.link}>Go to StudOS home</Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.background },
  content: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: Spacing.xl, gap: Spacing.md },
  title: { color: Colors.textPrimary, fontSize: Typography.title1, fontWeight: '700', textAlign: 'center' },
  body: { color: Colors.textSecondary, fontSize: Typography.body, textAlign: 'center' },
  link: { color: Colors.primary, fontSize: Typography.body, fontWeight: '600' },
});
