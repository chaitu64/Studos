/**
 * Write domains are approved independently after staging persistence and
 * cross-account authorization tests. Read flags never authorize writes.
 */
export const V2_PROFILE_DATABASE_WRITES_APPROVED = true;
export const V2_NOTIFICATION_DATABASE_WRITES_APPROVED = true;
export const V2_SERVICE_DATABASE_WRITES_APPROVED = true;
export const V2_ACADEMIC_RESOURCE_DATABASE_WRITES_APPROVED = true;
export const V2_TEAM_OPENING_DATABASE_WRITES_APPROVED = true;
export const V2_AVAILABILITY_DATABASE_WRITES_APPROVED = true;
export const V2_INTERACTION_DATABASE_WRITES_APPROVED = true;
export const V2_COLLABORATION_DATABASE_WRITES_APPROVED = true;
export const V2_CONTENT_DATABASE_WRITES_APPROVED = true;

export type V2WriteDomain = 'interaction' | 'collaboration' | 'content' | 'resource' | 'service' | 'team_opening' | 'availability';

export function requireV2WriteAuthority(domain: V2WriteDomain) {
  if (domain === 'service') {
    if (!V2_SERVICE_DATABASE_WRITES_APPROVED) throw new Error('V2 service publishing is disabled until authenticated nonproduction persistence and owner-authorization tests are approved.');
    return;
  }
  if (domain === 'resource') {
    if (!V2_ACADEMIC_RESOURCE_DATABASE_WRITES_APPROVED) throw new Error('V2 academic resource publishing is disabled until authenticated nonproduction persistence and authorization tests are approved.');
    return;
  }
  if (domain === 'team_opening') {
    if (!V2_TEAM_OPENING_DATABASE_WRITES_APPROVED) throw new Error('Publishing teammate roles is disabled until team-opening persistence and two-account authorization tests pass in staging.');
    return;
  }
  if (domain === 'availability') {
    if (!V2_AVAILABILITY_DATABASE_WRITES_APPROVED) throw new Error('V2 availability changes require the reviewed Connect database contract and two-account staging tests.');
    return;
  }
  const enabled = domain === 'interaction' ? V2_INTERACTION_DATABASE_WRITES_APPROVED
    : domain === 'collaboration' ? V2_COLLABORATION_DATABASE_WRITES_APPROVED
    : V2_CONTENT_DATABASE_WRITES_APPROVED;
  if (!enabled) throw new Error(`V2 ${domain} writes are disabled until authenticated nonproduction persistence and authorization tests are approved.`);
}
