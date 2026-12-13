import type { ToolkitOffer, ToolkitTool } from './v2ToolkitRepository';

export type ToolkitOfferStatus = 'active' | 'expired' | 'no_expiration_date';

export function safeExternalUrl(value: string | null | undefined): string | null {
  if (!value?.trim()) return null;
  try {
    const parsed = new URL(value.trim());
    const hostname = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
    if (!['http:', 'https:'].includes(parsed.protocol) || parsed.username || parsed.password) return null;
    if (!hostname || hostname === 'localhost' || hostname.endsWith('.localhost') || hostname.endsWith('.local') || hostname.endsWith('.internal')) return null;
    if (/^(127\.|10\.|192\.168\.|169\.254\.)/.test(hostname)) return null;
    const match = hostname.match(/^172\.(\d+)\./);
    if (match && Number(match[1]) >= 16 && Number(match[1]) <= 31) return null;
    if (hostname === '::1' || hostname.startsWith('fc') || hostname.startsWith('fd') || hostname.startsWith('fe80:')) return null;
    return parsed.toString();
  } catch { return null; }
}

export function toolkitOfferStatus(offer: ToolkitOffer, now = Date.now()): ToolkitOfferStatus {
  if (!offer.expires_at) return 'no_expiration_date';
  const expires = Date.parse(offer.expires_at);
  return Number.isFinite(expires) && expires > now ? 'active' : 'expired';
}

export function visibleOffers(tool: ToolkitTool, now = Date.now()): ToolkitOffer[] {
  return tool.activeOffers.filter((offer) => offer.verification_status === 'verified' && toolkitOfferStatus(offer, now) !== 'expired');
}
