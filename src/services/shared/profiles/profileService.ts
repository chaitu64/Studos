import type { User } from '@supabase/supabase-js';
import { UserProfile } from '../../../types/index';
import { requireSupabase } from '../supabase';
import { normalizeSelections, validProfileUrl } from '../../../data/profileOptions';
import { resolveProfileAvatar } from './profileMediaService';
import { v2ReadRepository } from '../../v2/core/v2ReadRepository';
import { V2_PROFILE_DATABASE_WRITES_APPROVED } from '../../v2/core/v2WriteAuthority';
import { profilePrivateLookupId } from './profilePrivateIdentity.mjs';

export const authIdentityProfile = (user: User): UserProfile => {
  const metadata = user.user_metadata || {};
  const fullName = String(metadata.full_name || metadata.name || '').trim();
  const givenName = String(metadata.given_name || metadata.first_name || '').trim();
  const familyName = String(metadata.family_name || metadata.last_name || '').trim();
  const name = [givenName, metadata.middle_name, familyName].filter(Boolean).join(' ').trim() || fullName;
  return {
    id: user.id,
    name: name || 'Not provided',
    middleName: String(metadata.middle_name || ''),
    givenName: givenName || fullName.split(/\s+/)[0] || '',
    familyName: familyName || fullName.split(/\s+/).slice(1).join(' '),
    email: user.email || '',
    authProvider: String(user.app_metadata?.provider || 'email'),
    emailVerified: Boolean(user.email_confirmed_at),
    collegeEmail: '', dateOfBirth: '',
    avatar: String(metadata.avatar_url || metadata.picture || ''),
    college: String(metadata.college || ''), branch: String(metadata.branch || ''), degree: String(metadata.degree || ''),
    studyYear: metadata.study_year == null ? '' : String(metadata.study_year),
    gradYear: metadata.graduation_year == null ? '' : String(metadata.graduation_year),
    shortBio: String(metadata.bio || ''),
    skills: Array.isArray(metadata.skills) ? metadata.skills.map(String) : [],
    interests: Array.isArray(metadata.interests) ? metadata.interests.map(String) : [],
    githubUrl: String(metadata.github_url || '') || undefined,
    linkedinUrl: String(metadata.linkedin_url || '') || undefined,
    portfolioUrl: String(metadata.portfolio_url || '') || undefined,
    phoneNumber: '', openToTeams: false,
  };
};

export async function getStudentProfile(id: string, fallback: UserProfile, authUser?: User | null): Promise<UserProfile> {
  const db = requireSupabase();
  const { data: { user: sessionUser }, error: authError } = await db.auth.getUser();
  if (authError) throw authError;
  const user = sessionUser?.id === id ? sessionUser : authUser?.id === id ? authUser : null;
  if (!user) throw new Error('The requested profile is not available to this account.');

  const authBase = authIdentityProfile(user);
  const safeBase = fallback.id === id
    ? { ...authBase, ...fallback, id, email: authBase.email, emailVerified: authBase.emailVerified }
    : authBase;
  const v2 = v2ReadRepository.schema();
  const { data, error } = await v2.from('profiles')
    .select('id,auth_user_id,first_name,middle_name,last_name,college,branch,degree,study_year,graduation_year,bio,skills,interests,avatar_url,github_url,linkedin_url,portfolio_url,open_to_teams,onboarding_completed')
    .eq('auth_user_id', id).maybeSingle();
  if (error) throw error;

  if (!data) {
    return {
      ...safeBase, id, collegeEmail: '', dateOfBirth: '', phoneNumber: '',
      profileLinksAvailable: false, onboardingCompleted: false,
    };
  }

  // Private rows are keyed by auth.users.id (not studos_v2.profiles.id).
  // This owner-only lookup must remain tied to the authenticated session user.
  const privateResult = await v2.from('profile_private')
    .select('college_email,date_of_birth,phone_number').eq('id', profilePrivateLookupId(user.id)).maybeSingle();
  if (privateResult.error) throw privateResult.error;

  const avatar = await resolveProfileAvatar(data.avatar_url);
  const profileName = [data.first_name, data.middle_name, data.last_name].filter(Boolean).join(' ').trim();
  return {
    ...safeBase,
    name: profileName || authBase.name,
    givenName: data.first_name || authBase.givenName || '',
    middleName: data.middle_name || authBase.middleName || undefined,
    familyName: data.last_name || authBase.familyName || '',
    email: user.email || '', emailVerified: Boolean(user.email_confirmed_at),
    college: data.college || '', branch: data.branch || '', degree: data.degree || '',
    studyYear: data.study_year ? String(data.study_year) : '',
    gradYear: data.graduation_year ? String(data.graduation_year) : '',
    shortBio: data.bio || '', skills: data.skills || [], interests: data.interests || [],
    githubUrl: data.github_url || undefined, linkedinUrl: data.linkedin_url || undefined,
    portfolioUrl: data.portfolio_url || undefined, profileLinksAvailable: false,
    onboardingCompleted: Boolean(data.onboarding_completed), openToTeams: Boolean(data.open_to_teams),
    avatar: avatar.url || authBase.avatar, avatarStoragePath: avatar.storagePath,
    collegeEmail: privateResult.data?.college_email || '',
    dateOfBirth: privateResult.data?.date_of_birth || '',
    phoneNumber: privateResult.data?.phone_number || '',
  };
}

export async function updateStudentProfile(id: string, updated: Partial<UserProfile>, current: UserProfile) {
  const db = requireSupabase();
  const { data: { user }, error } = await db.auth.getUser();
  if (error) throw error;
  if (!user || user.id !== id) throw new Error('Your session changed. Sign in again to edit this profile.');
  if (!validProfileUrl('github', updated.githubUrl ?? current.githubUrl ?? '')) throw new Error('Enter a valid GitHub profile URL.');
  if (!validProfileUrl('linkedin', updated.linkedinUrl ?? current.linkedinUrl ?? '')) throw new Error('Enter a valid LinkedIn profile URL.');
  if (!validProfileUrl('portfolio', updated.portfolioUrl ?? current.portfolioUrl ?? '')) throw new Error('Enter a valid HTTPS portfolio URL.');
  const avatar = updated.avatarStoragePath !== undefined
    ? updated.avatarStoragePath || updated.avatar || ''
    : updated.avatar ?? current.avatarStoragePath ?? current.avatar ?? '';
  if (avatar.trim() && !updated.avatarStoragePath && !validProfileUrl('portfolio', avatar)) throw new Error('Profile image URLs must use HTTPS.');
  normalizeSelections(updated.skills ?? current.skills);
  normalizeSelections(updated.interests ?? current.interests);
  if (
    (updated.phoneNumber !== undefined && updated.phoneNumber !== current.phoneNumber) ||
    (updated.collegeEmail !== undefined && updated.collegeEmail !== current.collegeEmail) ||
    (updated.dateOfBirth !== undefined && updated.dateOfBirth !== current.dateOfBirth)
  ) {
    throw new Error('Private profile edits require an owner-scoped V2 transactional update contract. No profile changes were saved.');
  }

  if (!V2_PROFILE_DATABASE_WRITES_APPROVED) {
    throw new Error('Profile editing is unavailable until the V2 profile update contract and owner-only RLS permissions are verified in a nonproduction environment. Your changes have not been saved.');
  }

  // This branch is intentionally guarded. It is a single V2 update scoped to
  // the authenticated owner; private fields are never written to profiles.
  const parts = (updated.name ?? current.name).trim().split(/\s+/).filter(Boolean);
  const firstName = parts.shift() || '';
  const lastName = parts.pop() || '';
  const payload = {
    first_name: updated.givenName ?? firstName,
    middle_name: updated.middleName ?? parts.join(' '),
    last_name: updated.familyName ?? lastName,
    college: updated.college ?? current.college,
    branch: updated.branch ?? current.branch ?? '',
    degree: updated.degree ?? current.degree ?? '',
    study_year: updated.studyYear ?? current.studyYear ?? '',
    graduation_year: (updated.gradYear ?? current.gradYear ?? '').trim() ? Number(updated.gradYear ?? current.gradYear) : null,
    bio: updated.shortBio ?? current.shortBio,
    skills: normalizeSelections(updated.skills ?? current.skills),
    interests: normalizeSelections(updated.interests ?? current.interests),
    avatar_url: avatar,
    github_url: updated.githubUrl ?? current.githubUrl ?? null,
    linkedin_url: updated.linkedinUrl ?? current.linkedinUrl ?? null,
    portfolio_url: updated.portfolioUrl ?? current.portfolioUrl ?? null,
    open_to_teams: updated.openToTeams ?? current.openToTeams ?? false,
    onboarding_completed: true,
  };
  const v2 = v2ReadRepository.schema();
  const saved = await v2.from('profiles').update(payload).eq('auth_user_id', user.id).select('id').maybeSingle();
  if (saved.error) throw saved.error;
  if (!saved.data) throw new Error('The V2 profile update was not confirmed by the database.');
  const refreshed = await getStudentProfile(id, current, user);
  return { ...refreshed, profileLinksAvailable: false };
}
