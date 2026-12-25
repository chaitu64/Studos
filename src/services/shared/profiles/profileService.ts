import type { User } from '@supabase/supabase-js';
import { UserProfile } from '../../../types/index';
import { requireSupabase } from '../supabase';
import { normalizeProfileUrl, normalizeSelections, validProfileUrl } from '../../../data/profileOptions';
import { resolveProfileAvatar } from './profileMediaService';
import { v2ReadRepository } from '../../v2/core/v2ReadRepository';
import { V2_PROFILE_DATABASE_WRITES_APPROVED } from '../../v2/core/v2WriteAuthority';
import { profilePrivateLookupId } from './profilePrivateIdentity.mjs';
import { PROFILE_BIO_MAX_LENGTH, isProfileBioValidForUpdate } from '../../../utils/profileBio';
import { updateOwnerPortfolioDetails } from '../../../features/profile/services/portfolioApi';
import { normalizeUsername, validateUsername, usernameSaveError } from '../../../utils/username';

export const authIdentityProfile = (user: User): UserProfile => {
  const metadata = user.user_metadata || {};
  const fullName = String(metadata.full_name || metadata.name || '').trim();
  const fullNameParts = fullName.split(/\s+/).filter(Boolean);
  const providerGivenName = String(metadata.given_name || metadata.first_name || '').trim();
  const providerFamilyName = String(metadata.family_name || metadata.last_name || '').trim();
  const givenName = providerGivenName || fullNameParts[0] || '';
  const familyName = providerFamilyName || (fullNameParts.length > 1 ? fullNameParts[fullNameParts.length - 1] : '');
  const givenNameParts = givenName.split(/\s+/).filter(Boolean);
  const familyNameParts = familyName.split(/\s+/).filter(Boolean);
  const hasMatchingNameParts = givenNameParts.length > 0 && familyNameParts.length > 0
    && fullNameParts.slice(0, givenNameParts.length).join(' ').toLocaleLowerCase() === givenNameParts.join(' ').toLocaleLowerCase()
    && fullNameParts.slice(-familyNameParts.length).join(' ').toLocaleLowerCase() === familyNameParts.join(' ').toLocaleLowerCase();
  const inferredMiddleName = hasMatchingNameParts
    ? fullNameParts.slice(givenNameParts.length, fullNameParts.length - familyNameParts.length).join(' ')
    : '';
  const middleName = String(metadata.middle_name || inferredMiddleName).trim();
  const name = [givenName, middleName, familyName].filter(Boolean).join(' ').trim() || fullName;
  return {
    id: user.id,
    name: name || 'Not provided',
    username: typeof metadata.username === 'string' ? normalizeUsername(metadata.username) || null : null,
    middleName,
    givenName,
    familyName,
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

function profileNameMigrationError(error: { code?: string; message?: string; details?: string }) {
  const message = `${error.message || ''} ${error.details || ''}`;
  if ((error.code === '42703' || error.code === 'PGRST204') && /\b(first_name|middle_name|last_name)\b/i.test(message)) {
    return new Error('Profile names cannot be loaded or saved because the Supabase profile-name migration is missing. Apply supabase/migrations/20261216120000_profile_name_fields.sql, then reload the app.');
  }
  const details = [error.message, error.details, error.code].filter(Boolean).join(' — ');
  return new Error(details || 'Supabase could not save your profile.');
}

export async function getStudentProfile(id: string, fallback: UserProfile, authUser?: User | null): Promise<UserProfile> {
  const db = requireSupabase();
  let user = authUser?.id === id ? authUser : null;
  if (!user) {
    const { data, error } = await db.auth.getUser();
    if (error) throw error;
    user = data.user?.id === id ? data.user : null;
  }
  if (!user) throw new Error('The requested profile is not available to this account.');

  const authBase = authIdentityProfile(user);
  const safeBase = fallback.id === id
    ? { ...authBase, ...fallback, id, email: authBase.email, emailVerified: authBase.emailVerified }
    : authBase;
  const v2 = v2ReadRepository.schema();
  const { data, error } = await v2.from('profiles')
    .select('id,auth_user_id,first_name,middle_name,last_name,username,college,branch,degree,study_year,graduation_year,bio,skills,interests,avatar_url,github_url,linkedin_url,portfolio_url,open_to_teams,onboarding_completed')
    .eq('auth_user_id', id).maybeSingle();
  if (error) throw profileNameMigrationError(error);

  // Older profile editing flows persisted rich discovery details in
  // open_to_teams_profiles. Read those values as a compatibility source when
  // the canonical profile row is blank; never use them to replace non-empty
  // values saved in profiles.
  const { data: teamsProfile, error: teamsProfileError } = await v2.from('open_to_teams_profiles')
    .select('introduction,skills,interests,discoverable')
    .eq('user_id', id).maybeSingle();
  if (teamsProfileError) throw teamsProfileError;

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
  const firstName = data.first_name ?? authBase.givenName ?? '';
  const middleName = data.middle_name ?? authBase.middleName ?? '';
  const lastName = data.last_name ?? authBase.familyName ?? '';
  const profileName = [firstName, middleName, lastName].filter((part) => part.trim()).join(' ').trim();
  const hasRequiredProfileDetails = Boolean(
    firstName.trim() && data.college?.trim() && data.degree?.trim() && data.branch?.trim() && data.study_year?.trim(),
  );
  const hasDatabaseName = data.first_name !== null || data.middle_name !== null || data.last_name !== null;
  return {
    ...safeBase,
    name: profileName || (hasDatabaseName ? 'Not provided' : authBase.name),
    username: data.username || null,
    givenName: firstName,
    middleName: middleName || undefined,
    familyName: lastName,
    email: user.email || '', emailVerified: Boolean(user.email_confirmed_at),
    college: data.college || '', branch: data.branch || '', degree: data.degree || '',
    studyYear: data.study_year ? String(data.study_year) : '',
    gradYear: data.graduation_year ? String(data.graduation_year) : '',
    shortBio: data.bio || teamsProfile?.introduction || '',
    skills: data.skills?.length ? data.skills : teamsProfile?.skills || [],
    interests: data.interests?.length ? data.interests : teamsProfile?.interests || [],
    githubUrl: data.github_url || undefined, linkedinUrl: data.linkedin_url || undefined,
    portfolioUrl: data.portfolio_url || undefined, profileLinksAvailable: true,
    onboardingCompleted: Boolean(data.onboarding_completed) || hasRequiredProfileDetails,
    openToTeams: Boolean(data.open_to_teams) || Boolean(teamsProfile?.discoverable),
    avatar: avatar.url || authBase.avatar, avatarStoragePath: avatar.storagePath,
    collegeEmail: privateResult.data?.college_email || '',
    dateOfBirth: privateResult.data?.date_of_birth || '',
    phoneNumber: privateResult.data?.phone_number || '',
  };
}

export async function updateStudentProfile(id: string, updated: Partial<UserProfile>, current: UserProfile, authenticatedUser?: User | null) {
  const db = requireSupabase();
  const user = authenticatedUser?.id === id ? authenticatedUser : (await db.auth.getUser()).data.user;
  if (!user || user.id !== id) throw new Error('Your session changed. Sign in again to edit this profile.');
  const nextBio = updated.shortBio ?? current.shortBio;
  const username = normalizeUsername(updated.username === undefined ? current.username || '' : updated.username || '');
  const usernameError = validateUsername(username);
  if (usernameError) throw new Error(usernameError);
  if (!isProfileBioValidForUpdate(nextBio, current.shortBio)) {
    throw new Error(`Shorten your bio to ${PROFILE_BIO_MAX_LENGTH} characters before saving it.`);
  }
  if (!validProfileUrl('github', updated.githubUrl ?? current.githubUrl ?? '')) throw new Error('Enter a valid GitHub profile URL.');
  if (!validProfileUrl('linkedin', updated.linkedinUrl ?? current.linkedinUrl ?? '')) throw new Error('Enter a valid LinkedIn profile URL.');
  if (!validProfileUrl('portfolio', updated.portfolioUrl ?? current.portfolioUrl ?? '')) throw new Error('Enter a valid HTTPS portfolio URL.');
  const githubUrl = normalizeProfileUrl('github', updated.githubUrl ?? current.githubUrl ?? '');
  const linkedinUrl = normalizeProfileUrl('linkedin', updated.linkedinUrl ?? current.linkedinUrl ?? '');
  const portfolioUrl = normalizeProfileUrl('portfolio', updated.portfolioUrl ?? current.portfolioUrl ?? '');
  const avatar = updated.avatarStoragePath !== undefined
    ? updated.avatarStoragePath || updated.avatar || ''
    : updated.avatar ?? current.avatarStoragePath ?? current.avatar ?? '';
  if (avatar.trim() && !updated.avatarStoragePath && !validProfileUrl('portfolio', avatar)) throw new Error('Profile image URLs must use HTTPS.');
  normalizeSelections(updated.skills ?? current.skills);
  normalizeSelections(updated.interests ?? current.interests);
  if (!V2_PROFILE_DATABASE_WRITES_APPROVED) {
    throw new Error('Profile editing is unavailable until the V2 profile update contract and owner-only RLS permissions are verified in a nonproduction environment. Your changes have not been saved.');
  }

  const parts = (updated.name ?? current.name).trim().split(/\s+/).filter(Boolean);
  const fallbackFirstName = parts[0] || '';
  const fallbackLastName = parts.length > 1 ? parts[parts.length - 1] : '';
  const fallbackMiddleName = parts.length > 2 ? parts.slice(1, -1).join(' ') : '';
  const payload = {
    first_name: (updated.givenName ?? current.givenName ?? fallbackFirstName).trim(),
    middle_name: (updated.middleName ?? current.middleName ?? fallbackMiddleName).trim(),
    last_name: (updated.familyName ?? current.familyName ?? fallbackLastName).trim(),
    username: username || null,
    college: updated.college ?? current.college,
    branch: updated.branch ?? current.branch ?? '',
    degree: updated.degree ?? current.degree ?? '',
    study_year: updated.studyYear ?? current.studyYear ?? '',
    graduation_year: (updated.gradYear ?? current.gradYear ?? '').trim() ? Number(updated.gradYear ?? current.gradYear) : null,
    bio: updated.shortBio ?? current.shortBio,
    skills: normalizeSelections(updated.skills ?? current.skills),
    interests: normalizeSelections(updated.interests ?? current.interests),
    avatar_url: avatar,
    github_url: githubUrl || null,
    linkedin_url: linkedinUrl || null,
    portfolio_url: portfolioUrl || null,
    open_to_teams: updated.openToTeams ?? current.openToTeams ?? false,
    onboarding_completed: true,
  };
  const v2 = v2ReadRepository.schema();
  const saved = await v2.rpc('save_own_profile', {
    p_profile: payload,
    p_private: {
      college_email: updated.collegeEmail ?? current.collegeEmail ?? '',
      date_of_birth: updated.dateOfBirth ?? current.dateOfBirth ?? '',
      phone_number: updated.phoneNumber ?? current.phoneNumber ?? '',
    },
  });
  if (saved.error) {
    const usernameError = usernameSaveError(saved.error);
    if (usernameError) throw new Error(usernameError);
    throw profileNameMigrationError(saved.error);
  }
  if (saved.data !== true) throw new Error('The V2 profile update was not confirmed by the database.');
  let refreshed: UserProfile;
  try {
    refreshed = await getStudentProfile(id, current, user);
  } catch (cause) {
    if (__DEV__) console.warn('[STUDOS profile] post-save refresh failed', cause);
    refreshed = {
      ...current,
      username: payload.username,
      name: [payload.first_name, payload.middle_name, payload.last_name].filter(Boolean).join(' ') || current.name,
      givenName: payload.first_name,
      middleName: payload.middle_name || undefined,
      familyName: payload.last_name,
      college: payload.college,
      branch: payload.branch,
      degree: payload.degree,
      studyYear: payload.study_year,
      gradYear: payload.graduation_year == null ? '' : String(payload.graduation_year),
      shortBio: payload.bio,
      skills: payload.skills,
      interests: payload.interests,
      avatarStoragePath: avatar && !/^https?:\/\//i.test(avatar) ? avatar : '',
      avatar: avatar && /^https?:\/\//i.test(avatar) ? avatar : current.avatar,
      githubUrl: payload.github_url || undefined,
      linkedinUrl: payload.linkedin_url || undefined,
      portfolioUrl: payload.portfolio_url || undefined,
      phoneNumber: updated.phoneNumber ?? current.phoneNumber ?? '',
      onboardingCompleted: true,
      profileLinksAvailable: true,
    };
  }
  const expectedAvatar = avatar;
  const persistedMismatches = [
    ['username', payload.username, refreshed.username],
    ['first name', payload.first_name, refreshed.givenName],
    ['middle name', payload.middle_name, refreshed.middleName],
    ['last name', payload.last_name, refreshed.familyName],
    ['college', payload.college, refreshed.college],
    ['branch', payload.branch, refreshed.branch],
    ['degree', payload.degree, refreshed.degree],
    ['study year', payload.study_year, refreshed.studyYear],
    ['graduation year', payload.graduation_year || '', refreshed.gradYear],
    ['bio', payload.bio, refreshed.shortBio],
    ['skills', JSON.stringify(payload.skills), JSON.stringify(refreshed.skills)],
    ['interests', JSON.stringify(payload.interests), JSON.stringify(refreshed.interests)],
    ['avatar', expectedAvatar, refreshed.avatarStoragePath || refreshed.avatar],
    ['GitHub URL', payload.github_url || '', refreshed.githubUrl || ''],
    ['LinkedIn URL', payload.linkedin_url || '', refreshed.linkedinUrl || ''],
    ['portfolio URL', payload.portfolio_url || '', refreshed.portfolioUrl || ''],
    ['phone number', updated.phoneNumber ?? current.phoneNumber ?? '', refreshed.phoneNumber || ''],
  ].filter(([, expected, actual]) => String(expected ?? '') !== String(actual ?? ''));
  if (persistedMismatches.length) {
    throw new Error(`Profile changes were not persisted for: ${persistedMismatches.map(([field]) => field).join(', ')}.`);
  }
  if (!refreshed.onboardingCompleted) {
    throw new Error('Your profile was saved, but Supabase did not confirm onboarding completion. Please retry; you have not been redirected.');
  }
  if (updated.interests !== undefined) {
    try {
      await updateOwnerPortfolioDetails(id, { career_interests: normalizeSelections(updated.interests) });
    } catch (cause) {
      if (__DEV__) console.warn('[STUDOS profile] optional portfolio refresh failed', cause);
    }
  }
  return { ...refreshed, profileLinksAvailable: true };
}

/** Preliminary check only. The unique database constraint is authoritative. */
export async function checkUsernameAvailability(username: string, ownAuthId?: string): Promise<boolean> {
  const normalized = normalizeUsername(username);
  const invalid = validateUsername(normalized);
  if (invalid || !normalized) return false;
  let query = v2ReadRepository.schema().from('profiles').select('auth_user_id').eq('username', normalized);
  if (ownAuthId) query = query.neq('auth_user_id', ownAuthId);
  const { data, error } = await query.limit(1);
  if (error) throw error;
  return !(data || []).length;
}
