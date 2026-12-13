import type { Href } from 'expo-router';
import type { StudyResource } from '../types/index';
import { normalizeDriveUrl } from '../services/shared/storage/driveUrl';

export function resourceReaderRoute(resource: StudyResource): Href {
  const source = resource.source || 'legacy';
  try {
    const drive = normalizeDriveUrl(resource.pdfUrl || '');
    if (drive.kind === 'file') return { pathname: '/resource/[id]', params: { id: resource.id, source, pdfUrl: drive.url, youtubeLink: resource.youtubeLink || '', chatgptLink: resource.chatgptLink || '' } };
  } catch { /* The detail route will fetch the canonical URL and show its error state. */ }
  return { pathname: '/resource/[id]', params: { id: resource.id, source } };
}
