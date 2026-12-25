import type { User } from '@supabase/supabase-js';
import type { ImagePickerAsset } from 'expo-image-picker';
import { requireSupabase } from '../supabase';

const bucket = 'studos-media';
const maxBytes = 10 * 1024 * 1024;
const allowedTypes = new Set(['image/jpeg', 'image/png', 'image/webp']);
const signedUrlCache = new Map<string, { url: string; expiresAt: number }>();
const signedUrlRequests = new Map<string, Promise<string>>();

export async function uploadProfileAvatar(asset: ImagePickerAsset, authenticatedUser?: User | null): Promise<string> {
  const db = requireSupabase();
  const user = authenticatedUser?.id ? authenticatedUser : (await db.auth.getUser()).data.user;
  if (!user) throw new Error('Sign in to upload a profile image.');
  const filename = asset.fileName || asset.uri.split(/[?#]/)[0].split('/').pop() || '';
  const extension = filename.split('.').pop()?.toLowerCase();
  const inferred = extension === 'png' ? 'image/png' : extension === 'webp' ? 'image/webp' : extension === 'jpg' || extension === 'jpeg' ? 'image/jpeg' : '';
  const contentType = (asset.mimeType || inferred).toLowerCase();
  if (!allowedTypes.has(contentType)) throw new Error('Choose a JPEG, PNG, or WebP profile image.');
  if (asset.fileSize != null && asset.fileSize > maxBytes) throw new Error('Profile images must be 10 MB or smaller.');
  const response = await fetch(asset.uri);
  if (!response.ok) throw new Error('The selected profile image could not be read.');
  const blob = await response.blob();
  if (blob.size > maxBytes) throw new Error('Profile images must be 10 MB or smaller.');
  const safeExtension = extension && /^[a-z0-9]{2,5}$/.test(extension) ? extension : contentType.split('/')[1];
  const path = `${user.id}/avatars/${Date.now()}-${Math.random().toString(36).slice(2)}.${safeExtension}`;
  const { error } = await db.storage.from(bucket).upload(path, blob, { contentType, upsert: false });
  if (error) throw error;
  return path;
}

export async function resolveProfileAvatar(value?: string | null): Promise<{ url: string; storagePath: string }> {
  if (!value) return { url: '', storagePath: '' };
  if (/^https?:\/\//i.test(value)) return { url: value, storagePath: '' };
  const cached = signedUrlCache.get(value);
  if (cached && cached.expiresAt > Date.now()) return { url: cached.url, storagePath: value };
  if (cached) signedUrlCache.delete(value);

  let request = signedUrlRequests.get(value);
  if (!request) {
    request = (async () => {
      const { data, error } = await requireSupabase().storage.from(bucket).createSignedUrl(value, 3600);
      if (error) {
        const details = error as { code?: string; message: string };
        if (__DEV__) console.warn('[STUDOS profile media]', { operation: 'resolve profile avatar', relation: bucket, code: details.code || 'unknown', message: details.message });
        return '';
      }
      const signedUrl = data.signedUrl;
      signedUrlCache.set(value, { url: signedUrl, expiresAt: Date.now() + 55 * 60 * 1000 });
      return signedUrl;
    })();
    signedUrlRequests.set(value, request);
  }

  try {
    return { url: await request, storagePath: value };
  } finally {
    if (signedUrlRequests.get(value) === request) signedUrlRequests.delete(value);
  }
}
