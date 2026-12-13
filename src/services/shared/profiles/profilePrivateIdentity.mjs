/** Private profile rows are keyed by auth.users.id, independent of profiles.id. */
export function profilePrivateLookupId(authUserId) {
  if (!authUserId) throw new Error('An authenticated user ID is required for private profile lookup.');
  return authUserId;
}
