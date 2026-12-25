import type { ImagePickerAsset } from 'expo-image-picker';
import * as FileSystem from 'expo-file-system/legacy';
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

type PreparedPhoto = { asset: ImagePickerAsset; name: string; mimeType: string; extension: string; bytes: Uint8Array };
const cachedPickerUris = new Map<string, string>();

function decodeBase64(value: string) {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  const clean = value.replace(/[^A-Za-z0-9+/]/g, '');
  const bytes = new Uint8Array(Math.floor(clean.length * 3 / 4));
  let output = 0;
  for (let index = 0; index < clean.length; index += 4) {
    const a = alphabet.indexOf(clean[index]); const b = alphabet.indexOf(clean[index + 1]);
    const c = alphabet.indexOf(clean[index + 2]); const d = alphabet.indexOf(clean[index + 3]);
    const chunk = (a << 18) | (b << 12) | ((c < 0 ? 0 : c) << 6) | (d < 0 ? 0 : d);
    bytes[output++] = (chunk >> 16) & 255;
    if (clean[index + 2] !== undefined && clean[index + 2] !== '=') bytes[output++] = (chunk >> 8) & 255;
    if (clean[index + 3] !== undefined && clean[index + 3] !== '=') bytes[output++] = chunk & 255;
  }
  return bytes.subarray(0, output);
}

async function preparePhoto(asset: ImagePickerAsset, index: number): Promise<PreparedPhoto> {
  let info = { name: asset.fileName || `photo-${index + 1}.jpg`, mimeType: 'image/jpeg', extension: 'jpg' };
  try {
    info = fileInfo(asset);
    let uri = cachedPickerUris.get(asset.uri) || asset.uri;
    // Android document providers can return a content:// URI whose grant expires
    // after the picker closes. Copy it into app cache while the grant is valid.
    if (uri.startsWith('content://')) {
      if (!FileSystem.cacheDirectory) throw new Error('The app cache directory is unavailable.');
      const cached = `${FileSystem.cacheDirectory}studos-photo-${Date.now()}-${index}.${info.extension}`;
      await FileSystem.copyAsync({ from: uri, to: cached });
      uri = cached;
      cachedPickerUris.set(asset.uri, cached);
    }
    if (!uri.startsWith('file://') && !/^https?:\/\//i.test(uri)) {
      throw new Error(`Unsupported photo URI scheme: ${uri.split(':')[0] || 'unknown'}`);
    }
    const file = await FileSystem.getInfoAsync(uri);
    if (!file.exists || file.isDirectory) throw new Error('The selected photo file does not exist.');
    if (file.size > maxBytes) throw new Error('Each photo must be 10 MB or smaller.');
    const base64 = await FileSystem.readAsStringAsync(uri, { encoding: FileSystem.EncodingType.Base64 });
    const bytes = decodeBase64(base64);
    if (!bytes.length) throw new Error('The selected photo file is empty.');
    if (bytes.byteLength > maxBytes) throw new Error('Each photo must be 10 MB or smaller.');
    return { asset, ...info, bytes };
  } catch (cause) {
    const underlying = cause instanceof Error ? cause.message : String(cause);
    if (__DEV__) console.error('[Create post photo] Could not read selected image', { photo: index + 1, uri: asset.uri, error: cause });
    throw new Error(`Photo ${index + 1} (${info.name}) could not be read: ${underlying}`);
  }
}

export function validateContentPhotos(assets: ImagePickerAsset[]) {
  if (assets.length > 5) throw new Error('Choose up to 5 photos.');
  return Promise.all(assets.map(preparePhoto));
}

export async function uploadContentPhotos(contentId: string, assets: ImagePickerAsset[], completed = new Set<string>()) {
  if (!assets.length) return;
  const db = requireSupabase();
  const { data: { user }, error: authError } = await db.auth.getUser();
  if (authError) throw authError;
  if (!user) throw new Error('Sign in to upload photos.');
  // Read and validate every item before uploading any, so an unreadable later
  // picker URI cannot leave a partially attached set.
  const prepared = await validateContentPhotos(assets);
  for (const [index, photo] of prepared.entries()) {
    const { asset, name, mimeType, extension, bytes } = photo;
    const key = `${asset.uri}|${name}|${asset.fileSize ?? bytes.byteLength}`;
    if (completed.has(key)) continue;
    const path = `content/${user.id}/${contentId}/${Date.now()}-${index}-${Math.random().toString(36).slice(2)}.${extension}`;
    const uploaded = await db.storage.from(contentMediaBucket).upload(path, bytes, { contentType: mimeType, upsert: false });
    if (uploaded.error) throw new Error(`Photo ${index + 1} (${name}) upload failed: ${uploaded.error.message}`);
    const rpc = v2ReadRepository.schema().rpc.bind(v2ReadRepository.schema()) as unknown as (name: string, args: Record<string, unknown>) => Promise<{ data: unknown; error: { message: string } | null }>;
    const result = await rpc('add_storage_attachment', { p_id: contentId, p_bucket: contentMediaBucket, p_path: path, p_name: name, p_mime_type: mimeType, p_file_size: bytes.byteLength });
    if (result.error) {
      await db.storage.from(contentMediaBucket).remove([path]);
      throw new Error(`Photo ${index + 1} (${name}) could not be attached: ${result.error.message}`);
    }
    completed.add(key);
  }
}

export async function resolveContentPhoto(path: string, bucket = contentMediaBucket) {
  const { data, error } = await requireSupabase().storage.from(bucket).createSignedUrl(path, 3600);
  if (error) return '';
  return data.signedUrl;
}
