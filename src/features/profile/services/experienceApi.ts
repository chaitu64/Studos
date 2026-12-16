import Constants from 'expo-constants';
import { Platform } from 'react-native';
import { requireSupabase } from '@/services/shared/supabase';
import type { DocumentPickerAsset } from 'expo-document-picker';

export type ExperienceAttachment = { id: string; attachment_kind: 'certificate' | 'photo' | 'document'; original_filename: string | null; mime_type: string; file_size_bytes: number; created_at: string | null; preview_url: string | null };
export type ExperienceItem = { id: string; category: string; title: string; organization: string | null; role_title: string | null; description: string | null; start_date: string | null; end_date: string | null; credential_id: string | null; credential_url: string | null; visibility: 'private' | 'public'; verification_status: 'self_reported' | 'verified'; created_at: string | null; updated_at: string | null; source_work_experience_id: string | null; source_content_id: string | null; attachments: ExperienceAttachment[] };
export type ExperiencePayload = Pick<ExperienceItem, 'category' | 'title'> & Partial<Pick<ExperienceItem, 'organization' | 'role_title' | 'description' | 'start_date' | 'end_date' | 'credential_id' | 'credential_url' | 'visibility'>>;
export type ExperienceUploadRequest = { upload_request_id: string; token: string; storage_path: string };
export type ExperienceCapabilities = { writes_enabled: boolean; uploads_enabled: boolean };
export const EXPERIENCE_FILE_LIMIT = 10 * 1024 * 1024;
type Envelope<T> = { data: T; meta?: { request_id?: string } };

function baseUrl() {
  const configured = process.env.EXPO_PUBLIC_STUDOS_API_URL?.trim();
  if (configured) return configured.replace(/\/$/, '');
  if (Platform.OS === 'web') return 'http://localhost:5001';
  if (Platform.OS === 'android') return 'http://10.0.2.2:5001';
  const host = Constants.expoConfig?.hostUri?.split(':')[0];
  return host ? `http://${host}:5001` : 'http://localhost:5001';
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const { data, error } = await requireSupabase().auth.getSession();
  if (error || !data.session?.access_token) throw new Error('Sign in to view experience records.');
  const response = await fetch(`${baseUrl()}/api/v1${path}`, { ...init, headers: { Accept: 'application/json', Authorization: `Bearer ${data.session.access_token}`, ...(init.body ? { 'Content-Type': 'application/json' } : {}), ...init.headers } });
  const body = await response.json().catch(() => null) as (Envelope<T> | { error?: { code?: string; message?: string } }) | null;
  if (!response.ok || !body || !('data' in body)) {
    const error = new Error(body && 'error' in body ? body.error?.message || 'Experience records are unavailable.' : 'Experience records are unavailable.') as Error & { code?: string };
    if (body && 'error' in body) error.code = body.error?.code;
    throw error;
  }
  return body.data;
}

const json = (body: unknown) => JSON.stringify(body);
export const experienceApi = {
  capabilities: (signal?: AbortSignal) => request<ExperienceCapabilities>('/experiences/capabilities', { signal }),
  own: (signal?: AbortSignal) => request<ExperienceItem[]>('/experiences', { signal }),
  public: (ownerId: string, signal?: AbortSignal) => request<ExperienceItem[]>(`/profiles/${encodeURIComponent(ownerId)}/experiences`, { signal }),
  detail: (id: string) => request<ExperienceItem>(`/experiences/${encodeURIComponent(id)}`),
  create: (payload: ExperiencePayload) => request<ExperienceItem>('/experiences', { method: 'POST', body: json(payload) }),
  update: (id: string, payload: Partial<ExperiencePayload>) => request<ExperienceItem>(`/experiences/${encodeURIComponent(id)}`, { method: 'PATCH', body: json(payload) }),
  remove: (id: string) => request<{ removed: boolean }>(`/experiences/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  requestUpload: (id: string, payload: { attachment_kind: ExperienceAttachment['attachment_kind']; original_filename: string; mime_type: string; file_size_bytes: number }) => request<ExperienceUploadRequest>(`/experiences/${encodeURIComponent(id)}/attachments/upload-request`, { method: 'POST', body: json(payload) }),
  uploadFile: async (upload: ExperienceUploadRequest, asset: DocumentPickerAsset, mimeType: string) => {
    const file: Blob = asset.file ?? await fetch(asset.uri).then(response => {
      if (!response.ok) throw new Error('The selected file could not be read.');
      return response.blob();
    });
    if (file.size > EXPERIENCE_FILE_LIMIT) throw new Error('Files must be 10 MB or smaller.');
    const { error } = await requireSupabase().storage.from('studos-media').uploadToSignedUrl(upload.storage_path, upload.token, file, { contentType: mimeType, upsert: false });
    if (error) throw error;
  },
  confirmUpload: (id: string, upload_request_id: string, attachment_kind: ExperienceAttachment['attachment_kind'], original_filename: string) => request<ExperienceAttachment>(`/experiences/${encodeURIComponent(id)}/attachments/confirm`, { method: 'POST', body: json({ upload_request_id, attachment_kind, original_filename }) }),
  removeAttachment: (id: string, attachmentId: string) => request<{ removed: boolean }>(`/experiences/${encodeURIComponent(id)}/attachments/${encodeURIComponent(attachmentId)}`, { method: 'DELETE' }),
  downloadUrl: (id: string, attachmentId: string, ownerId?: string) => request<{ signed_url: string }>(ownerId
    ? `/profiles/${encodeURIComponent(ownerId)}/experiences/${encodeURIComponent(id)}/attachments/${encodeURIComponent(attachmentId)}/download-url`
    : `/experiences/${encodeURIComponent(id)}/attachments/${encodeURIComponent(attachmentId)}/download-url`),
};
