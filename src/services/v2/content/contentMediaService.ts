import type { ImagePickerAsset } from 'expo-image-picker';
import { requireSupabase } from '../../shared/supabase';
import { v2ReadRepository } from '../core/v2ReadRepository';

export const contentMediaBucket = 'contents';
const maxBytes = 10 * 1024 * 1024;
const allowedTypes = new Set(['image/jpeg', 'image/png', 'image/webp']);

function fileInfo(asset: ImagePickerAsset) {
  const name = asset.fileName || asset.uri.split(/[?#]/)[0].split('/').pop() || 'photo.jpg';
  const extension = name.split('.').pop()?.toLowerCase();
  const inferred = extension === 'png' ? 'image/png' : extension === 'webp' ? 'image/webp' : 'image/jpeg';
  const mimeType = (asset.mimeType || inferred).toLowerCase();
  if (!allowedTypes.has(mimeType)) throw new Error('Photos must be JPEG, PNG, or WebP files.');
  return { name, mimeType, extension: mimeType === 'image/png' ? 'png' : mimeType === 'image/webp' ? 'webp' : 'jpg' };
}

export async function uploadContentPhotos(contentId: string, assets: ImagePickerAsset[]) {
  if (!assets.length) return;
  const db = requireSupabase();
  const { data: { user }, error: authError } = await db.auth.getUser();
  if (authError) throw authError;
  if (!user) throw new Error('Sign in to upload photos.');
  for (const [index, asset] of assets.entries()) {
    const info = fileInfo(asset);
    if (asset.fileSize != null && asset.fileSize > maxBytes) throw new Error('Each photo must be 10 MB or smaller.');
    const response = await fetch(asset.uri);
    if (!response.ok) throw new Error('A selected photo could not be read.');
    const blob = await response.blob();
    if (blob.size > maxBytes) throw new Error('Each photo must be 10 MB or smaller.');
    const path = `content/${user.id}/${contentId}/${Date.now()}-${index}-${Math.random().toString(36).slice(2)}.${info.extension}`;
    const uploaded = await db.storage.from(contentMediaBucket).upload(path, blob, { contentType: info.mimeType, upsert: false });
    if (uploaded.error) throw uploaded.error;
    const rpc = v2ReadRepository.schema().rpc.bind(v2ReadRepository.schema()) as unknown as (name: string, args: Record<string, unknown>) => Promise<{ data: unknown; error: { message: string } | null }>;
    const result = await rpc('add_storage_attachment', { p_id: contentId, p_bucket: contentMediaBucket, p_path: path, p_name: info.name, p_mime_type: info.mimeType, p_file_size: blob.size });
    if (result.error) throw new Error(result.error.message);
  }
}

export async function resolveContentPhoto(path: string, bucket = contentMediaBucket) {
  const { data, error } = await requireSupabase().storage.from(bucket).createSignedUrl(path, 3600);
  if (error) return '';
  return data.signedUrl;
}
