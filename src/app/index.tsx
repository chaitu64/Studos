import React from 'react';
import { Image, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Button } from '../components/ui/Button';
import { FadeInSlide } from '../components/motion/MotionPrimitives';
import { BrandWordmark } from '@/components/ui/BrandWordmark';
import { BorderRadius, Colors, Spacing, Typography } from '../constants/theme';

const heroPrismArt = require('../../assets/visuals/hero-prism.jpg');

const features = [
  { icon: 'people-outline' as const, title: 'Find your people' },
  { icon: 'git-network-outline' as const, title: 'Build in teams' },
  { icon: 'book-outline' as const, title: 'Study together' },
];

const pillars = [
  { icon: 'people-outline' as const, title: 'Meet your people', detail: 'Find teammates, mentors, and collaborators across campuses.' },
  { icon: 'bulb-outline' as const, title: 'Build together', detail: 'Share ideas, solve real campus problems, and launch projects.' },
  { icon: 'compass-outline' as const, title: 'Study & level up', detail: 'Explore curated academic notes, AI tools, and student perks.' },
];

export default function WelcomeScreen() {
  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <FadeInSlide delay={0} distance={8}>
          <View style={styles.brandRow}>
            <View style={styles.brandPill}>
              <View style={styles.brandMark}>
                <Text style={styles.brandMarkText}>S</Text>
              </View>
              <BrandWordmark />
            </View>
          </View>
        </FadeInSlide>

        <FadeInSlide delay={50} distance={10}>
          <View style={styles.heroShowcase}>
            <Image
              source={heroPrismArt}
              resizeMode="cover"
              style={styles.heroArtwork}
              accessible={false}
              pointerEvents="none"
            />
            <View style={[styles.heroScrim, Platform.OS === 'web' && styles.heroScrimWeb]} pointerEvents="none" />
            <View style={styles.hero}>
              <Text style={styles.eyebrow}>YOUR CAMPUS · YOUR COMMUNITY</Text>
              <Text style={styles.title}>
                Find your people.{'\n'}
                <Text style={styles.titleAccent}>Build your future.</Text>
              </Text>
              <Text style={styles.intro}>
                One community for students across campuses to collaborate, study, and showcase real work.
              </Text>
            </View>
          </View>
        </FadeInSlide>

        <FadeInSlide delay={100} distance={10}>
          <View style={styles.pillRow}>
            {features.map((item) => (
              <View key={item.title} style={styles.featurePill}>
                <Ionicons name={item.icon} size={14} color={Colors.primary} />
                <Text style={styles.featurePillText}>{item.title}</Text>
              </View>
            ))}
          </View>
        </FadeInSlide>

        <FadeInSlide delay={150} distance={12}>
          <View style={styles.card}>
            {pillars.map((pillar, index) => (
              <View key={pillar.title} style={[styles.pillarRow, index < pillars.length - 1 && styles.pillarDivider]}>
                <View style={styles.pillarIcon}>
                  <Ionicons name={pillar.icon} size={19} color={Colors.primary} />
                </View>
                <View style={styles.pillarCopy}>
                  <Text style={styles.pillarTitle}>{pillar.title}</Text>
                  <Text style={styles.pillarDetail}>{pillar.detail}</Text>
                </View>
              </View>
            ))}
          </View>
        </FadeInSlide>

        <FadeInSlide delay={210} distance={12}>
          <View style={styles.actions}>
            <Button
              title="Get started"
              size="lg"
              variant="primary"
              icon={<Ionicons name="arrow-forward" size={18} color={Colors.textOnPrimary} />}
              iconPosition="right"
              onPress={() => router.push('/signup')}
            />
            <Button
              title="Log in"
              size="lg"
              variant="white"
              onPress={() => router.push('/login')}
            />
          </View>
          <Text style={styles.footerCaption}>STUDOS · For students, by students</Text>
        </FadeInSlide>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.background },
  content: {
    flexGrow: 1,
    width: '100%',
    maxWidth: 480,
    alignSelf: 'center',
    paddingHorizontal: Spacing.xl,
    paddingTop: Spacing.xl,
    paddingBottom: Spacing.xxl,
    justifyContent: 'center',
    gap: 18,
  },
  brandRow: { alignItems: 'center' },
  brandPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: BorderRadius.full,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  brandMark: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.primary,
  },
  brandMarkText: { color: Colors.textOnPrimary, fontSize: 13, fontWeight: '700' },
  heroShowcase: {
    position: 'relative',
    overflow: 'hidden',
    borderRadius: BorderRadius.xl,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.cardBorder,
    borderTopWidth: 2,
    borderTopColor: Colors.primary,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.xl,
  },
  heroArtwork: {
    ...StyleSheet.absoluteFill,
    width: '100%',
    height: '100%',
    opacity: 0.88,
  },
  heroScrim: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(0, 0, 0, 0.56)',
  },
  heroScrimWeb: {
    backgroundImage: 'linear-gradient(90deg, rgba(0, 0, 0, 0.90) 0%, rgba(0, 0, 0, 0.72) 55%, rgba(0, 0, 0, 0.34) 100%)',
  } as any,
  hero: { alignItems: 'center', paddingTop: 2 },
  eyebrow: {
    color: Colors.primary,
    fontSize: 11,
    letterSpacing: 1.6,
    fontWeight: '700',
    marginBottom: 10,
    textAlign: 'center',
  },
  title: {
    color: Colors.textPrimary,
    fontSize: Typography.display,
    lineHeight: 41,
    fontWeight: '700',
    letterSpacing: -0.7,
    textAlign: 'center',
  },
  titleAccent: { color: Colors.primary },
  intro: {
    maxWidth: 370,
    color: Colors.textMuted,
    fontSize: Typography.body,
    lineHeight: 22,
    marginTop: 12,
    textAlign: 'center',
  },
  pillRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 8,
  },
  featurePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: BorderRadius.full,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  featurePillText: {
    color: Colors.textSecondary,
    fontSize: Typography.caption,
    fontWeight: Typography.semiBold,
  },
  card: {
    backgroundColor: Colors.card,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    borderColor: Colors.cardBorder,
    paddingHorizontal: 16,
    paddingVertical: 6,
  },
  pillarRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    paddingVertical: 14,
  },
  pillarDivider: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Colors.divider,
  },
  pillarIcon: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: Colors.primarySubtle,
    borderWidth: 1,
    borderColor: Colors.primaryBorder,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  pillarCopy: { flex: 1, gap: 3 },
  pillarTitle: { color: Colors.textPrimary, fontSize: Typography.subhead, fontWeight: '600' },
  pillarDetail: { color: Colors.textMuted, fontSize: Typography.caption, lineHeight: 18 },
  actions: { gap: 10, paddingTop: 4 },
  footerCaption: {
    marginTop: 14,
    textAlign: 'center',
    color: Colors.textSubtle,
    fontSize: 11,
    letterSpacing: 0.4,
  },
});
