export type AuthSessionTransition =
  | 'signed-out'
  | 'identity-changed'
  | 'refresh-profile'
  | 'session-updated';

export function getAuthSessionTransition(
  event: string,
  previousUserId: string | null,
  nextUserId: string | null,
  profileResolvedUserId: string | null,
): AuthSessionTransition {
  if (event === 'SIGNED_OUT' || !nextUserId) return 'signed-out';
  if (previousUserId !== nextUserId) return 'identity-changed';
  if (event === 'USER_UPDATED') return 'refresh-profile';
  if ((event === 'INITIAL_SESSION' || event === 'SIGNED_IN') && profileResolvedUserId !== nextUserId) {
    return 'refresh-profile';
  }
  return 'session-updated';
}

export function shouldBlockAuthenticatedTree(
  authLoading: boolean,
  userId: string | null,
  profileResolvedUserId: string | null,
): boolean {
  return authLoading || Boolean(userId && profileResolvedUserId !== userId);
}

export function isCurrentProfileRequest(
  requestId: number,
  currentRequestId: number,
  requestedUserId: string,
  currentUserId: string | null,
): boolean {
  return requestId === currentRequestId && requestedUserId === currentUserId;
}
