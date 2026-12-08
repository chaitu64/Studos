export type AuthCallbackRoute = 'auth-callback' | 'reset-password';
export type AuthCallbackUrl = {
  route: AuthCallbackRoute;
  code: string;
  accessToken: string;
  refreshToken: string;
  tokenHash: string;
  type: string;
  errorCode: string;
  errorDescription: string;
  email: string;
};

export function parseAuthCallbackUrl(
  rawUrl: string,
  options: { platform: string; isDev: boolean; webOrigin?: string },
): AuthCallbackUrl | null {
  let url: URL;
  try { url = new URL(rawUrl); }
  catch { return null; }

  const routeName = `${url.hostname}${url.pathname}`.replace(/^\/+|\/+$/g, '').split('/').pop()?.toLowerCase();
  let route: AuthCallbackRoute | null = null;
  if (url.protocol === 'studos:' && (routeName === 'auth-callback' || routeName === 'reset-password')) {
    route = routeName;
  } else if (options.isDev && (url.protocol === 'exp:' || url.protocol === 'exps:')) {
    const devRoute = url.pathname.match(/(?:^|\/)(?:--\/)?(auth-callback|reset-password)\/?$/i)?.[1]?.toLowerCase();
    if (devRoute === 'auth-callback' || devRoute === 'reset-password') route = devRoute;
  } else if (options.platform === 'web' && options.webOrigin && url.origin === options.webOrigin) {
    const webRoute = url.pathname.match(/(?:^|\/)(auth-callback|reset-password)\/?$/i)?.[1]?.toLowerCase();
    if (webRoute === 'auth-callback' || webRoute === 'reset-password') route = webRoute;
  }
  if (!route) return null;

  const fragment = new URLSearchParams(url.hash.replace(/^#/, ''));
  const get = (key: string) => url.searchParams.get(key) || fragment.get(key) || '';
  return {
    route,
    code: get('code'),
    accessToken: get('access_token'),
    refreshToken: get('refresh_token'),
    tokenHash: get('token_hash'),
    type: get('type'),
    errorCode: get('error_code') || get('error'),
    errorDescription: get('error_description') || get('error_message'),
    email: get('email'),
  };
}
