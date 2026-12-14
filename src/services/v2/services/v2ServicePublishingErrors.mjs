const value = (error, key) => error && typeof error[key] === 'string' ? error[key] : '';

/** Turn an internal Supabase failure into a useful, non-sensitive form message. */
export function servicePublishingErrorMessage(error) {
  const code = value(error, 'code').toUpperCase();
  const message = value(error, 'message');
  if (/auth|jwt|session|sign in|sign-in|authentication required/i.test(message) || ['PGRST301', '401'].includes(code)) {
    return 'Please sign in to publish your service.';
  }
  if (/category/i.test(message)) return 'Choose a valid service category.';
  if (/price|pricing|amount|currency/i.test(message)) return 'Enter a valid price and currency.';
  if (code === '42501' || /permission|not authorized|not owned|ownership/i.test(message)) {
    return 'Your account cannot publish this service.';
  }
  if (/failed to fetch|network request failed|networkerror/i.test(message)) {
    return 'Check your connection and retry publishing.';
  }
  if (code === 'P0001' && /unsupported service detail field|unsupported detail field/i.test(message)) {
    return 'Service publishing is temporarily unavailable while a server update is pending. Your form is still open; try again later.';
  }
  return 'Service publishing failed. Please try again.';
}

/** Diagnostic fields are only emitted by the caller in development builds. */
export function servicePublishingDiagnostic(error) {
  return {
    code: value(error, 'code'),
    message: value(error, 'message') || (error instanceof Error ? error.message : ''),
    details: value(error, 'details'),
    hint: value(error, 'hint'),
  };
}
