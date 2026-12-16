import Constants from 'expo-constants';
import { Platform } from 'react-native';
import { requireSupabase } from '@/services/shared/supabase';

export type PortfolioDetails = { background: string | null; strengths: string[] | null; career_goals: string | null; career_interests: string[] | null; preferred_roles: string[] | null; cgpa: number | null; cgpa_scale: number | null; cgpa_public: boolean; education_notes: string | null };
export type FeaturedPortfolioProject = { id: string; title: string; summary: string | null; role_title: string | null; technologies: string[] | null; project_url: string | null; demo_url: string | null; visibility: string; position: number };
type PortfolioResponse = { details: PortfolioDetails | null; projects: FeaturedPortfolioProject[] };
type Envelope<T> = { data: T };

function baseUrl() {
  const configured = process.env.EXPO_PUBLIC_STUDOS_API_URL?.trim();
  if (configured) return configured.replace(/\/$/, '');
  if (Platform.OS === 'web') return 'http://localhost:5001';
  if (Platform.OS === 'android') return 'http://10.0.2.2:5001';
  const host = Constants.expoConfig?.hostUri?.split(':')[0];
  return host ? `http://${host}:5001` : 'http://localhost:5001';
}

export async function readOwnerPortfolio(): Promise<PortfolioResponse> {
  const { data, error } = await requireSupabase().auth.getSession();
  if (error || !data.session?.access_token) throw new Error('Sign in to view your portfolio.');
  const response = await fetch(`${baseUrl()}/api/v1/portfolio`, { headers: { Accept: 'application/json', Authorization: `Bearer ${data.session.access_token}` } });
  const body = await response.json().catch(() => null) as (Envelope<PortfolioResponse> | { error?: { message?: string } }) | null;
  if (!response.ok || !body || !('data' in body)) throw new Error(body && 'error' in body ? body.error?.message || 'Portfolio details are unavailable.' : 'Portfolio details are unavailable.');
  return body.data;
}
