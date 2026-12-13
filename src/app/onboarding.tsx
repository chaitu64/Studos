import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { router, useLocalSearchParams } from 'expo-router';
import { useAuth } from '../context/AuthContext';
import { useApp } from '../context/AppContext';
import { Colors, Typography, Spacing, BorderRadius } from '../constants/theme';
import AcademicIdentityFields from '../components/academic/AcademicIdentityFields';
import SearchableMultiSelect from '../components/academic/SearchableMultiSelect';
import { interestSuggestions, normalizeSelections, skillSuggestions, validProfileUrl } from '../data/profileOptions';
import { uploadProfileAvatar } from '../services/shared/profiles/profileMediaService';
import { V2_PROFILE_DATABASE_WRITES_APPROVED } from '../services/v2/core/v2WriteAuthority';
import { findAcademicProgram } from '../data/academicCatalog';

type Fields = { first: string; middle: string; last: string; college: string; degree: string; branch: string; year: string; gradYear: string; duration: string; phone: string; avatar: string; bio: string; skills: string; interests: string; github: string; linkedin: string; portfolio: string; openToTeams: boolean };
const normalizeList = (value: string) => normalizeSelections(value.split(','));
const realName = (value?: string) => {
  const name = value?.trim() || '';
  return /^(student|user|new user|not provided)$/i.test(name) ? '' : name;
};
const fieldsFromUser = (user: ReturnType<typeof useApp>['user']): Fields => {
  const nameParts = realName(user.name).split(/\s+/).filter(Boolean);
  const givenName = realName(user.givenName) || nameParts[0] || '';
  return {
    first: givenName, middle: realName(user.middleName) || (nameParts.length > 2 ? nameParts.slice(1, -1).join(' ') : ''),
    last: realName(user.familyName) || nameParts.slice(1).join(' '), college: user.college || '', degree: user.degree || '', branch: user.branch || '',
    year: user.studyYear || '', gradYear: user.gradYear || '', duration: '', phone: user.phoneNumber || '', avatar: user.avatar || '', bio: user.shortBio || '',
    skills: user.skills.join(', '), interests: user.interests.join(', '), github: user.githubUrl || '', linkedin: user.linkedinUrl || '', portfolio: user.portfolioUrl || '', openToTeams: user.openToTeams || false,
  };
};

function academicRecommendations(kind: 'skills' | 'interests', degree: string, branch: string, catalog: string[]) {
  const context = `${degree} ${branch}`.toLocaleLowerCase('en');
  const technical = /computer|software|information|data|artificial intelligence|machine learning|cse|aiml|ai&ds|programming|cyber/i.test(context);
  const engineering = /engineer|electronic|electrical|mechanical|civil|robot|embedded|ece|eee/i.test(context);
  const business = /business|commerce|management|finance|account|marketing|mba|bba/i.test(context);
  const design = /design|arts|architecture|media|fashion|visual|ux|ui/i.test(context);
  const science = /science|biology|chemistry|physics|math|medical|health|pharmacy|nursing/i.test(context);
  const skillPriority = technical
    ? ['Python', 'Java', 'SQL', 'React', 'Git', 'JavaScript', 'PostgreSQL', 'Machine Learning']
    : engineering
      ? ['Python', 'C', 'C++', 'Arduino', 'ESP32', 'Embedded Systems', 'IoT', 'Git']
      : business
        ? ['SQL', 'Python', 'Data Analysis', 'Figma', 'Git', 'JavaScript', 'PostgreSQL', 'Excel']
        : design
          ? ['Figma', 'UI/UX Design', 'React', 'JavaScript', 'HTML', 'CSS', 'Git', 'Python']
          : science
            ? ['Python', 'SQL', 'Data Analysis', 'Machine Learning', 'TensorFlow', 'PyTorch', 'Git', 'Data Science']
            : ['Python', 'Java', 'SQL', 'React', 'Git', 'Figma', 'JavaScript', 'PostgreSQL'];
  const interestPriority = technical
    ? ['Artificial Intelligence', 'Research', 'Open Source', 'Cybersecurity', 'Web Development', 'App Development', 'Robotics', 'Data Science']
    : engineering
      ? ['Robotics', 'Internet of Things', 'Research', 'Open Source', 'Artificial Intelligence', 'Hackathons', 'Cloud Computing', 'Cybersecurity']
      : business
        ? ['Entrepreneurship', 'Startups', 'Research', 'Product Design', 'Social Impact', 'Community Building', 'Hackathons', 'Open Source']
        : design
          ? ['Product Design', 'UI/UX Design', 'Game Development', 'Research', 'Social Impact', 'Entrepreneurship', 'Open Source', 'Startups']
          : science
            ? ['Research', 'Artificial Intelligence', 'Data Science', 'Social Impact', 'Open Source', 'Entrepreneurship', 'Robotics', 'Hackathons']
            : ['Artificial Intelligence', 'Research', 'Entrepreneurship', 'Open Source', 'Product Design', 'Innovation', 'Hackathons', 'Social Impact'];
  const prioritized = kind === 'skills' ? skillPriority : interestPriority;
  return normalizeSelections([...prioritized, ...catalog]).filter((item) => catalog.some((value) => value.toLocaleLowerCase('en') === item.toLocaleLowerCase('en'))).slice(0, 8);
}

export default function OnboardingRoute() {
  const { session } = useAuth();
  const { user, updateProfile, isLoading } = useApp();
  const params = useLocalSearchParams<{ edit?: string }>();
  const editing = params.edit === '1';
  const [fields, setFields] = useState<Fields>(() => fieldsFromUser(user));
  const [avatarStoragePath, setAvatarStoragePath] = useState(user.avatarStoragePath || '');
  const [avatarAsset, setAvatarAsset] = useState<ImagePicker.ImagePickerAsset | null>(null);
  const profileInitialized = useRef(false);
  const [step, setStep] = useState(1);
  const [draftReady, setDraftReady] = useState(false);
  const draftDisabled = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [branchNeedsReview, setBranchNeedsReview] = useState(false);
  const [studyYearNeedsReview, setStudyYearNeedsReview] = useState(false);

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    const style = document.createElement('style');
    style.dataset.studosOnboardingAutofill = 'true';
    style.textContent = `input[id^="studos-onboarding-"]:-webkit-autofill,input[id^="studos-onboarding-"]:-webkit-autofill:hover,input[id^="studos-onboarding-"]:-webkit-autofill:focus,textarea[id^="studos-onboarding-"]:-webkit-autofill{ -webkit-box-shadow:0 0 0 1000px ${Colors.surface} inset !important; -webkit-text-fill-color:${Colors.textPrimary} !important; caret-color:${Colors.textPrimary} !important; transition:background-color 9999s ease-out 0s; } input[id^="studos-onboarding-"]:focus,textarea[id^="studos-onboarding-"]:focus{border-color:${Colors.primary} !important;outline:none;} #studos-onboarding-scroll{scrollbar-color:#343B49 #11151D;scrollbar-width:thin;} #studos-onboarding-scroll::-webkit-scrollbar{width:7px;} #studos-onboarding-scroll::-webkit-scrollbar-track{background:#11151D;} #studos-onboarding-scroll::-webkit-scrollbar-thumb{background:#343B49;border-radius:7px;}`;
    document.head.appendChild(style);
    return () => style.remove();
  }, []);

  useEffect(() => {
    if (isLoading || !user.id || profileInitialized.current) return;
    let active = true;
    const base = fieldsFromUser(user);
    const restore = async () => {
      let restoredStep = 1;
      if (!editing && session?.user.id) {
        try {
          const saved = await AsyncStorage.getItem(`studos:onboarding-draft:${session.user.id}`);
          if (saved) {
            const draft = JSON.parse(saved) as { savedAt?: number; step?: number; fields?: Partial<Pick<Fields, 'first' | 'college' | 'degree' | 'branch' | 'year' | 'gradYear' | 'duration'>> };
            if (draft.savedAt && Date.now() - draft.savedAt < 14 * 24 * 60 * 60 * 1000 && draft.fields) {
              Object.assign(base, Object.fromEntries(Object.entries(draft.fields).filter(([, value]) => typeof value === 'string')));
              if (draft.step === 2 || draft.step === 3) restoredStep = draft.step;
            } else await AsyncStorage.removeItem(`studos:onboarding-draft:${session.user.id}`);
          }
        } catch { /* A local draft is optional; the Supabase profile remains the source of truth. */ }
      }
      if (!active) return;
      setStep(restoredStep);
      setFields(base);
      setAvatarStoragePath(user.avatarStoragePath || '');
      profileInitialized.current = true;
      setDraftReady(true);
    };
    void restore();
    return () => { active = false; };
  }, [editing, isLoading, session?.user.id, user]);

  useEffect(() => {
    if (!draftReady || editing || !session?.user.id || draftDisabled.current) return;
    const timer = setTimeout(() => {
      const draft = { savedAt: Date.now(), step, fields: { first: fields.first, college: fields.college, degree: fields.degree, branch: fields.branch, year: fields.year, gradYear: fields.gradYear, duration: fields.duration } };
      void AsyncStorage.setItem(`studos:onboarding-draft:${session.user.id}`, JSON.stringify(draft)).catch(() => undefined);
    }, 250);
    return () => clearTimeout(timer);
  }, [draftReady, editing, fields.branch, fields.college, fields.degree, fields.duration, fields.first, fields.gradYear, fields.year, session?.user.id, step]);

  const set = (key: keyof Fields, value: string) => {
    setFields((current) => ({ ...current, [key]: value }));
    if (key === 'avatar') { setAvatarStoragePath(''); setAvatarAsset(null); }
  };
  const setAcademicField = (key: 'college' | 'degree' | 'branch' | 'studyYear' | 'graduationYear' | 'programDuration', value: string) => {
    if (key === 'programDuration') { set('duration', value); return; }
    const fieldKey = key === 'studyYear' ? 'year' : key === 'graduationYear' ? 'gradYear' : key;
    set(fieldKey, value);
  };
  const validate = () => {
    if (step === 1) {
      if (!fields.college.trim() || !fields.degree.trim() || !fields.branch.trim()) return 'Add your college, degree and branch.';
      if (branchNeedsReview) return 'Review the saved branch for your selected degree. Choose a relevant option or re-enter it manually.';
      if (studyYearNeedsReview) return 'Choose a study year for the selected degree.';
      if (!/^[1-8]$/.test(fields.year)) return 'Study year must be from 1 to 8.';
      if (fields.duration.trim() && (!/^(?:[1-9]|1[0-2])(?:\.5)?$/.test(fields.duration) || Number(fields.duration) > 12)) return 'Program duration must be between 1 and 12 years.';
      const selectedDuration = Number(fields.duration) || findAcademicProgram(fields.degree)?.durationYears;
      if (selectedDuration && Number(fields.year) > Math.ceil(selectedDuration)) return 'Choose a study year within your selected program duration.';
      if (fields.gradYear.trim()) { const year = Number(fields.gradYear); if (!/^\d{4}$/.test(fields.gradYear) || year < new Date().getFullYear() || year > 2200) return 'Enter a graduation year from the current year onward.'; }
    } else if (step === 2) {
      if (!fields.first.trim()) return 'Add your first name.';
      if (fields.phone.trim() && !/^[+\d().\-\s]{7,20}$/.test(fields.phone.trim())) return 'Enter a valid phone number.';
    } else if (!validProfileUrl('github', fields.github)) return 'Enter a valid GitHub profile URL using https://github.com/username.';
    else if (!validProfileUrl('linkedin', fields.linkedin)) return 'Enter a valid LinkedIn profile URL.';
    else if (!validProfileUrl('portfolio', fields.portfolio)) return 'Enter a valid HTTPS portfolio URL.';
    return '';
  };

  const save = async () => {
    const validation = validate();
    if (validation) { setError(validation); return; }
    if (step < 3) { setError(''); setStep((current) => current + 1); return; }
    if (!session) { setError('Your session has expired. Sign in again to save your profile.'); return; }
    if (!V2_PROFILE_DATABASE_WRITES_APPROVED) {
      setError('Profile setup is temporarily unavailable until the V2 profile update and private-field authorization are verified. Your entered information is still here; no profile or avatar upload was sent.');
      return;
    }
    setBusy(true); setError('');
    try {
      const uploadedAvatarPath = avatarAsset ? await uploadProfileAvatar(avatarAsset) : avatarStoragePath;
      await updateProfile({
        name: [fields.first.trim(), fields.middle.trim(), fields.last.trim()].filter(Boolean).join(' '),
        givenName: fields.first.trim(), middleName: fields.middle.trim(), familyName: fields.last.trim(),
        college: fields.college.trim(), degree: fields.degree.trim(), branch: fields.branch.trim(), studyYear: fields.year, gradYear: fields.gradYear,
        phoneNumber: fields.phone.trim(), avatar: avatarAsset ? '' : fields.avatar.trim(), avatarStoragePath: uploadedAvatarPath, shortBio: fields.bio.trim(), skills: normalizeList(fields.skills), interests: normalizeList(fields.interests),
        githubUrl: fields.github.trim(), linkedinUrl: fields.linkedin.trim(), portfolioUrl: fields.portfolio.trim(),
        openToTeams: fields.openToTeams,
      });
      if (!editing && session.user.id) {
        draftDisabled.current = true;
        await AsyncStorage.removeItem(`studos:onboarding-draft:${session.user.id}`).catch(() => undefined);
      }
      if (editing) router.back(); else router.replace('/(tabs)');
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not save your profile. Please try again.'); }
    finally { setBusy(false); }
  };

  const pickAvatar = async () => {
    try {
      const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 0.85 });
      if (!result.canceled) { setAvatarAsset(result.assets[0]); setAvatarStoragePath(''); }
    } catch { setError('The image picker could not open. Try again or continue without a photo.'); }
  };

  const removeAvatar = () => {
    setAvatarAsset(null);
    setAvatarStoragePath('');
    setFields((current) => ({ ...current, avatar: '' }));
  };

  const input = (key: Exclude<keyof Fields, 'openToTeams'>, label: string, numeric = false, multiline = false, placeholder = label.replace(' *', '')) => <View style={styles.field} key={key}><Text style={styles.label}>{label}</Text><TextInput nativeID={`studos-onboarding-${key}`} accessibilityLabel={label} value={fields[key]} onChangeText={(value) => set(key, value)} placeholder={placeholder} placeholderTextColor={Colors.textSubtle} keyboardType={numeric ? 'phone-pad' : 'default'} autoCapitalize={numeric ? 'none' : 'sentences'} multiline={multiline} style={[styles.input, multiline && styles.multiline]} /></View>;
  const stepLabels = ['Academic identity', 'About you', 'Skills & links'];
  const recommendedSkills = academicRecommendations('skills', fields.degree, fields.branch, skillSuggestions);
  const recommendedInterests = academicRecommendations('interests', fields.degree, fields.branch, interestSuggestions);

  return <KeyboardAvoidingView style={styles.safe} behavior={Platform.OS === 'ios' ? 'padding' : undefined}><ScrollView nativeID={step > 1 ? 'studos-onboarding-scroll' : undefined} contentContainerStyle={[styles.content, step > 1 && styles.compactContent]} keyboardShouldPersistTaps="handled">
    <Text style={styles.logo}>STUDOS</Text>{editing ? <Text style={styles.eyebrow}>PROFILE SETTINGS</Text> : null}<Text style={[styles.title, step > 1 && styles.compactTitle]}>{editing ? 'Edit your profile' : 'Make your profile yours'}</Text>
    <View style={[styles.progress, step > 1 && styles.compactProgress]} accessibilityLabel={`Profile step ${step} of 3`}>{stepLabels.map((label, index) => { const completed = index + 1 < step; return <View style={styles.progressItem} key={label}><View style={[styles.progressDot, index + 1 <= step && styles.activeDot]}>{completed ? <Ionicons name="checkmark" size={15} color="#FFF" accessibilityLabel="Completed"/> : <Text style={styles.dotText}>{index + 1}</Text>}</View><Text style={[styles.progressLabel, index + 1 === step && styles.currentLabel]}>{label}</Text></View>; })}</View>
    {step === 1 ? <AcademicIdentityFields college={fields.college} degree={fields.degree} branch={fields.branch} studyYear={fields.year} graduationYear={fields.gradYear} programDuration={fields.duration} onChange={setAcademicField} onBranchReviewChange={setBranchNeedsReview} onStudyYearReviewChange={setStudyYearNeedsReview}/> : null}
    {step === 2 ? <View style={styles.form}>
      <View style={styles.photoBlock}>
        <Pressable accessibilityRole="button" accessibilityLabel={avatarAsset || fields.avatar || avatarStoragePath ? 'Change profile photo' : 'Add profile photo'} disabled={busy} onPress={() => void pickAvatar()} style={styles.avatarTap}>
          {avatarAsset || fields.avatar ? <Image source={{ uri: avatarAsset?.uri || fields.avatar }} style={styles.avatarPreview}/> : <View style={styles.avatarPlaceholder}><Ionicons name="person" size={34} color={Colors.textMuted}/></View>}
          <View style={styles.avatarCamera}><Ionicons name="camera" size={15} color="#FFF"/></View>
        </Pressable>
        {avatarAsset || fields.avatar || avatarStoragePath ? <Pressable accessibilityRole="button" accessibilityLabel="Remove profile photo" disabled={busy} onPress={removeAvatar} style={styles.removePhoto}><Text style={styles.removePhotoText}>Remove photo</Text></Pressable> : null}
      </View>
      {input('first', 'First name *')}{input('middle', 'Middle name')}{input('last', 'Last name')}
      <View style={styles.field}><View style={styles.phoneLabel}><Text style={styles.label}>Phone number</Text><View style={styles.privateLabel}><Ionicons name="lock-closed" size={11} color={Colors.textMuted}/><Text style={styles.privateText}>Private</Text></View></View><TextInput nativeID="studos-onboarding-phone" accessibilityLabel="Phone number, private" value={fields.phone} onChangeText={(value) => set('phone', value)} placeholder="Phone number" placeholderTextColor={Colors.textSubtle} keyboardType="phone-pad" style={styles.input}/></View>
      {input('bio', 'Bio', false, true, 'Write a short bio')}
    </View> : null}
    {step === 3 ? <View style={styles.form}>
      <SearchableMultiSelect compactInline label="Skills" values={normalizeList(fields.skills)} suggestions={skillSuggestions} suggestedValues={recommendedSkills} onChange={(values) => set('skills', values.join(', '))}/>
      <SearchableMultiSelect compactInline label="Interests" values={normalizeList(fields.interests)} suggestions={interestSuggestions} suggestedValues={recommendedInterests} onChange={(values) => set('interests', values.join(', '))}/>
      <View style={styles.linksSection}><View style={styles.linksHeading}><Text style={styles.linksTitle}>Links</Text><Text style={styles.optionalLabel}>Optional</Text></View>
        <View style={styles.linkField}><Ionicons name="logo-github" size={18} color={Colors.textMuted}/><TextInput nativeID="studos-onboarding-github" accessibilityLabel="GitHub URL" value={fields.github} onChangeText={(value) => set('github', value)} placeholder="github.com/username" placeholderTextColor={Colors.textSubtle} autoCapitalize="none" keyboardType="url" style={styles.linkInput}/></View>
        <View style={styles.linkField}><Ionicons name="logo-linkedin" size={18} color={Colors.textMuted}/><TextInput nativeID="studos-onboarding-linkedin" accessibilityLabel="LinkedIn URL" value={fields.linkedin} onChangeText={(value) => set('linkedin', value)} placeholder="linkedin.com/in/username" placeholderTextColor={Colors.textSubtle} autoCapitalize="none" keyboardType="url" style={styles.linkInput}/></View>
        <View style={styles.linkField}><Ionicons name="globe-outline" size={18} color={Colors.textMuted}/><TextInput nativeID="studos-onboarding-portfolio" accessibilityLabel="Portfolio URL" value={fields.portfolio} onChangeText={(value) => set('portfolio', value)} placeholder="yourportfolio.com" placeholderTextColor={Colors.textSubtle} autoCapitalize="none" keyboardType="url" style={styles.linkInput}/></View>
      </View>
      <TouchableOpacity accessibilityRole="checkbox" accessibilityState={{ checked: fields.openToTeams }} onPress={() => setFields((current) => ({ ...current, openToTeams: !current.openToTeams }))} style={styles.teamOptIn}><View style={[styles.teamCheck, fields.openToTeams && styles.teamCheckSelected]}>{fields.openToTeams ? <Ionicons name="checkmark" size={15} color="#FFF"/> : null}</View><View style={styles.teamOptInText}><Text style={styles.label}>Open to Teams</Text></View></TouchableOpacity>
    </View> : null}
    {step === 3 && !editing ? <Pressable accessibilityRole="button" disabled={busy} onPress={() => void save()} style={styles.skipOptional}><Text style={styles.skipOptionalText}>Skip optional fields</Text></Pressable> : null}
    {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
    <View style={styles.actions}>{step > 1 ? <TouchableOpacity accessibilityRole="button" disabled={busy} onPress={() => { setError(''); setStep((current) => current - 1); }} style={styles.back}><Text style={styles.backText}>Back</Text></TouchableOpacity> : null}<TouchableOpacity accessibilityRole="button" disabled={busy} onPress={() => void save()} style={[styles.primary, busy && { opacity: 0.6 }]}>{busy ? <ActivityIndicator color="#FFF"/> : <Text style={styles.primaryText}>{step === 3 ? editing ? 'Save changes' : 'Finish profile' : 'Continue'}</Text>}</TouchableOpacity></View>
  </ScrollView></KeyboardAvoidingView>;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.background }, content: { flexGrow: 1, width: '100%', maxWidth: 600, alignSelf: 'center', justifyContent: 'center', paddingHorizontal: Spacing.xl, paddingVertical: 20, gap: 9 }, compactContent: { paddingVertical: 16, gap: 8 },
  logo: { color: Colors.primary, fontWeight: Typography.bold, letterSpacing: 3, fontSize: 13 }, title: { color: Colors.textPrimary, fontSize: 27, lineHeight: 33, fontWeight: Typography.bold }, compactTitle: { fontSize: 26, lineHeight: 32 }, eyebrow: { color: Colors.textMuted, fontSize: 10, letterSpacing: 1.5, marginTop: 4 },
  progress: { flexDirection: 'row', justifyContent: 'space-between', marginVertical: 4 }, compactProgress: { marginVertical: 3 }, progressItem: { alignItems: 'center', gap: 4 }, progressDot: { width: 25, height: 25, borderRadius: 13, backgroundColor: Colors.surfaceHighlight, alignItems: 'center', justifyContent: 'center' }, activeDot: { backgroundColor: Colors.primary }, dotText: { color: '#FFF', fontSize: 11, fontWeight: Typography.bold }, progressLabel: { color: Colors.textSubtle, fontSize: 9 }, currentLabel: { color: Colors.textPrimary },
  form: { gap: 8 }, field: { gap: 4 }, label: { color: Colors.textSecondary, fontSize: 12, fontWeight: Typography.semiBold }, input: { minHeight: 44, borderRadius: BorderRadius.md, borderWidth: 1, borderColor: Colors.border, backgroundColor: Colors.surface, color: Colors.textPrimary, paddingHorizontal: 12, fontSize: 14 }, multiline: { minHeight: 70, paddingTop: 9, textAlignVertical: 'top' },
  photoBlock: { alignItems: 'center', gap: 6, marginBottom: 2 }, avatarTap: { width: 82, height: 82, borderRadius: 41, position: 'relative', alignItems: 'center', justifyContent: 'center' }, avatarPlaceholder: { width: 82, height: 82, borderRadius: 41, backgroundColor: Colors.surface, borderWidth: 1, borderColor: Colors.border, alignItems: 'center', justifyContent: 'center' }, avatarPreview: { width: 82, height: 82, borderRadius: 41, backgroundColor: Colors.surfaceHighlight }, avatarCamera: { position: 'absolute', right: 0, bottom: 0, width: 28, height: 28, borderRadius: 14, backgroundColor: Colors.primary, borderWidth: 2, borderColor: Colors.background, alignItems: 'center', justifyContent: 'center' }, removePhoto: { minHeight: 32, paddingHorizontal: 10, justifyContent: 'center' }, removePhotoText: { color: Colors.textMuted, fontSize: 11 },
  phoneLabel: { flexDirection: 'row', alignItems: 'center', gap: 8 }, privateLabel: { flexDirection: 'row', alignItems: 'center', gap: 3 }, privateText: { color: Colors.textMuted, fontSize: 10 },
  linksSection: { gap: 6 }, linksHeading: { minHeight: 22, flexDirection: 'row', alignItems: 'center', gap: 7 }, linksTitle: { color: Colors.textSecondary, fontSize: 12, fontWeight: Typography.semiBold }, optionalLabel: { color: Colors.textMuted, fontSize: 10 }, linkField: { minHeight: 42, paddingHorizontal: 11, borderRadius: BorderRadius.md, borderWidth: 1, borderColor: Colors.border, backgroundColor: Colors.surface, flexDirection: 'row', alignItems: 'center', gap: 9 }, linkInput: { flex: 1, minWidth: 0, height: 42, padding: 0, color: Colors.textPrimary, fontSize: 13 },
  teamOptIn: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 3 }, teamCheck: { width: 22, height: 22, borderRadius: 6, borderWidth: 1, borderColor: Colors.border, alignItems: 'center', justifyContent: 'center' }, teamCheckSelected: { backgroundColor: Colors.primary, borderColor: Colors.primary }, teamOptInText: { gap: 3 }, helper: { color: Colors.textMuted, fontSize: 11, lineHeight: 15 },
  skipOptional: { alignItems: 'center', paddingVertical: 4 }, skipOptionalText: { color: Colors.primary, fontSize: Typography.caption, fontWeight: Typography.semiBold }, actions: { flexDirection: 'row', gap: 9, marginTop: 2 }, back: { minHeight: 46, paddingHorizontal: 18, borderRadius: BorderRadius.md, borderWidth: 1, borderColor: Colors.border, justifyContent: 'center', alignItems: 'center' }, backText: { color: Colors.textSecondary, fontWeight: Typography.semiBold }, primary: { flex: 1, minHeight: 46, borderRadius: BorderRadius.md, backgroundColor: Colors.primary, alignItems: 'center', justifyContent: 'center' }, primaryText: { color: '#FFF', fontWeight: Typography.bold, fontSize: 14 }, error: { color: Colors.error, fontSize: 12, lineHeight: 18 },
});
