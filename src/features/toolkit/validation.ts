import type { AiToolInput } from './models';

export function normalizeWebsiteUrl(input: string) {
  const raw = input.trim();
  if (!raw) throw new Error('Enter the official website URL.');
  const candidate = /^[a-z][a-z\d+.-]*:\/\//i.test(raw) ? raw : `https://${raw}`;
  let url: URL;
  try { url = new URL(candidate); } catch { throw new Error('Enter a valid website URL.'); }
  if (url.protocol !== 'https:' || !url.hostname.includes('.') || url.username || url.password) throw new Error('Enter a valid HTTPS website URL.');
  return url.toString().replace(/\/$/, '');
}

export function validateToolInput(input: AiToolInput) {
  const name = input.name.trim();
  const description = input.description.trim();
  if (!name) throw new Error('Enter the AI tool name.');
  if (!description) throw new Error('Enter a description.');
  return { name, description, websiteUrl: normalizeWebsiteUrl(input.websiteUrl) };
}

export function validateToolReview(rating: number, review: string, useCase: string) {
  const text = review.trim();
  const use = useCase.trim();
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) throw new Error('Choose a rating from 1 to 5 stars.');
  if (!text) throw new Error('Write about your experience before submitting.');
  if (text.length > 5000) throw new Error('Reviews can be up to 5000 characters.');
  if (use.length > 500) throw new Error('Use case can be up to 500 characters.');
  return { review: text, useCase: use || null };
}
