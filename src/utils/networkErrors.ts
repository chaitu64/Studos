export const NETWORK_ERROR_MESSAGE = 'Unable to connect. Check your internet connection and try again.';

/** Convert native DNS/socket failures into a stable message without exposing platform internals. */
export function userFacingNetworkError(cause: unknown, fallback: string): string {
  const record = cause && typeof cause === 'object' ? cause as { message?: unknown; cause?: unknown } : null;
  const message = cause instanceof Error ? cause.message : typeof record?.message === 'string' ? record.message : typeof cause === 'string' ? cause : '';
  const nestedMessage = record?.cause instanceof Error ? record.cause.message : '';
  if (/unknownhost|unable to resolve host|network request failed|failed to fetch|networkerror|timed?\s*out|aborterror|internet connection/i.test(`${message} ${nestedMessage}`)) {
    return NETWORK_ERROR_MESSAGE;
  }
  return message || fallback;
}

/** Retry safe reads on transient transport failures and bound each request on mobile networks. */
export async function fetchWithNetworkRetry(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const method = (init?.method || 'GET').toUpperCase();
  const retryable = method === 'GET' || method === 'HEAD';
  const maxAttempts = retryable ? 3 : 1;
  let lastError: unknown;

  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15_000);
    try {
      return await fetch(input, { ...init, signal: init?.signal || controller.signal });
    } catch (cause) {
      lastError = cause;
      if (attempt + 1 >= maxAttempts) throw cause;
      await new Promise((resolve) => setTimeout(resolve, 350 * (attempt + 1)));
    } finally {
      clearTimeout(timer);
    }
  }
  throw lastError;
}
