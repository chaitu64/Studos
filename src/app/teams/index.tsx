import React, { useCallback, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
} from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Colors, Spacing } from '../../constants/theme';
import { TeamCard } from '../../components/cards/TeamCard';
import { Chip } from '../../components/ui/Chip';
import { Button } from '../../components/ui/Button';
import { EmptyState } from '../../components/ui/EmptyState';
import { SearchField } from '../../components/ui/SearchField';
import { useApp } from '../../context/AppContext';
import { StudentRole } from '../../types/index';
import { V2TeamSummary } from '../../components/collaboration/V2TeamSummary';
import { v2TeamRepository, type V2TeamOpening } from '../../services/v2/teams/v2TeamRepository';

const ROLES: (StudentRole | 'All')[] = [
  'All',
  'Developer',
  'AI/ML Engineer',
  'UI/UX Designer',
  'Hardware Engineer',
  'Researcher',
  'Business / Growth',
];

export default function TeamsScreen() {
  const { teams } = useApp();
  const [selectedRole, setSelectedRole] = useState<StudentRole | 'All'>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [v2Openings, setV2Openings] = useState<V2TeamOpening[]>([]);
  const [v2OpeningsError, setV2OpeningsError] = useState('');
  const teamIds = teams.map((team) => team.id).sort().join(',');

  useFocusEffect(useCallback(() => {
    let active = true;
    const ids = teamIds ? teamIds.split(',') : [];
    setV2OpeningsError('');
    void v2TeamRepository.openings(ids).then((rows) => {
      if (active) setV2Openings(rows);
    }).catch((cause) => {
      if (active) setV2OpeningsError(cause instanceof Error ? cause.message : 'Team roles could not be loaded.');
    });
    return () => { active = false; };
  }, [teamIds]));

  const filteredTeams = teams.filter((team) => {
    // Role filter
    if (selectedRole !== 'All') {
      const hasRole = team.openRoles.some((r) => r.role === selectedRole && !r.filled)
        || v2Openings.some((opening) => opening.teamId === team.id && opening.openingTitle === selectedRole);
      if (!hasRole) return false;
    }
    // Search query
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const inName = team.name.toLowerCase().includes(q);
      const inTagline = team.tagline.toLowerCase().includes(q);
      const inDomain = team.projectDomain.toLowerCase().includes(q);
      const inEvent = (team.hackathonOrEvent || '').toLowerCase().includes(q);
      return inName || inTagline || inDomain || inEvent;
    }
    return true;
  });

  return (
    <SafeAreaView style={styles.safeArea} edges={['bottom']}>
      {/* Search & Create Button */}
      <View style={styles.searchContainer}>
        <SearchField
          accessibilityLabel="Search teams"
          placeholder="Search teams, events, or roles"
          value={searchQuery}
          onChangeText={setSearchQuery}
          style={styles.searchField}
        />

        <Button
          title="Create Team"
          variant="primary"
          size="sm"
          icon={<Ionicons name="people" size={16} color="#FFF" />}
          onPress={() => router.push('/teams/create' as any)}
          style={styles.createBtn}
        />
      </View>

      {/* Role Filter Chips */}
      <View style={styles.rolesSection}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.rolesScroll}>
          {ROLES.map((r) => (
            <Chip
              key={r}
              label={r}
              selected={selectedRole === r}
              onPress={() => setSelectedRole(r)}
            />
          ))}
        </ScrollView>
      </View>

      {/* Teams List */}
      <ScrollView
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
      >
        <V2TeamSummary />
        {v2OpeningsError ? <Text accessibilityRole="alert" style={{ color: Colors.textSecondary, marginBottom: 12 }}>{v2OpeningsError}</Text> : null}
        {filteredTeams.length > 0 ? (
          filteredTeams.map((team) => <TeamCard key={team.id} team={team} v2Openings={v2Openings.filter((opening) => opening.teamId === team.id)} />)
        ) : (
          <EmptyState
            icon="people-outline"
            title="No matching teams found"
            description="Try filtering by another role or start your own team for an upcoming hackathon."
            actionTitle="Form a Squad"
            onAction={() => router.push('/teams/create' as any)}
          />
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.screenPadding,
    paddingTop: 8,
    paddingBottom: 8,
    gap: 8,
  },
  searchField: {
    flex: 1,
    minWidth: 0,
  },
  createBtn: {
    paddingHorizontal: 12,
  },
  rolesSection: {
    marginBottom: 10,
  },
  rolesScroll: {
    paddingHorizontal: Spacing.screenPadding,
    gap: 6,
  },
  listContent: {
    paddingHorizontal: Spacing.screenPadding,
    paddingBottom: 30,
  },
});
