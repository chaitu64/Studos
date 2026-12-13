import type { StudyResourceLinkType } from '../types/index';

const VIDEO_ID = /^[A-Za-z0-9_-]{11}$/;

export function normalizeResourceLinkUrl(type: StudyResourceLinkType, rawUrl: string): string {
  let url: URL;
  try { url = new URL(rawUrl.trim()); } catch { throw new Error('Enter a valid HTTPS link.'); }
  if (url.protocol !== 'https:' || url.username || url.password || url.port) throw new Error('Use a public HTTPS link without account credentials.');
  const host = url.hostname.toLowerCase().replace(/^www\./, '');
  if (type === 'youtube') {
    if (!['youtube.com', 'm.youtube.com', 'youtu.be'].includes(host)) throw new Error('Use a youtube.com or youtu.be video or playlist link.');
    let videoId = '';
    if (host === 'youtu.be') videoId = url.pathname.split('/').filter(Boolean)[0] || '';
    else if (url.pathname === '/watch') videoId = url.searchParams.get('v') || '';
    else videoId = url.pathname.match(/^\/(?:shorts|embed|live)\/([A-Za-z0-9_-]{11})\/?$/)?.[1] || '';
    if (VIDEO_ID.test(videoId)) return `https://www.youtube.com/watch?v=${videoId}`;
    if (host === 'youtube.com' && url.pathname === '/playlist' && /^[A-Za-z0-9_-]{10,}$/.test(url.searchParams.get('list') || '')) return `https://www.youtube.com/playlist?list=${url.searchParams.get('list')}`;
    throw new Error('Enter a valid YouTube video or playlist URL, not a search or channel page.');
  }
  if (!['chatgpt.com', 'chat.openai.com'].includes(host)) throw new Error('Use a public ChatGPT shared-conversation link.');
  const shareId = url.pathname.match(/^\/share\/([A-Za-z0-9_-]{8,})\/?$/)?.[1];
  if (!shareId) throw new Error('Use a public ChatGPT /share/ link. Private conversation URLs are not accepted.');
  return `https://chatgpt.com/share/${shareId}`;
}
