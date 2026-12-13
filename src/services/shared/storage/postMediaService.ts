import { requireSupabase } from '../supabase';

const bucket = 'studos-media';

export async function signPostImagePaths(paths: string[]): Promise<string[]> {
  const db = requireSupabase();
  return Promise.all(paths.map(async (path) => {
    if (/^https?:\/\//i.test(path)) return path;
    const { data, error } = await db.storage.from(bucket).createSignedUrl(path, 3600);
    if (error) return '';
    return data.signedUrl;
  })).then((urls) => urls.filter(Boolean));
}
