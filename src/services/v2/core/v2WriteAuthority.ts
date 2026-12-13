import { isV2Enabled } from './v2FeatureFlags';

/**
 * Keep mutations disabled until authenticated nonproduction persistence and
 * authorization tests have passed. Feature flags select read previews only;
 * they must never independently authorize database writes.
 */
export const V2_MUTATION_RUNTIME_APPROVED = false;

// Narrow approvals remain independent and default off until each contract has
// nonproduction persistence, authorization, and RLS verification.
export const V2_PROFILE_DATABASE_WRITES_APPROVED = true;
export const V2_NOTIFICATION_DATABASE_WRITES_APPROVED = true;
// Service publishing remains separately blocked until nonproduction persistence
// and cross-account ownership tests pass. This does not inherit the generic gate.
export const V2_SERVICE_DATABASE_WRITES_APPROVED = false;
// Academic resource publishing is independently gated from services and the
// general content mutation preview. Keep it off until its own authenticated
// persistence, attachment, and authorization checks are approved.
export const V2_ACADEMIC_RESOURCE_DATABASE_WRITES_APPROVED = false;

export const V2_INTERACTION_DATABASE_WRITES_APPROVED = V2_MUTATION_RUNTIME_APPROVED && __DEV__ && isV2Enabled('V2_INTERACTIONS');
export const V2_COLLABORATION_DATABASE_WRITES_APPROVED = V2_MUTATION_RUNTIME_APPROVED && __DEV__ && process.env.EXPO_PUBLIC_V2_COLLABORATION === 'true';
export const V2_CONTENT_DATABASE_WRITES_APPROVED = V2_MUTATION_RUNTIME_APPROVED && __DEV__ && (
  isV2Enabled('V2_HOME_FEED') || isV2Enabled('V2_IDEA_HUB') || isV2Enabled('V2_SWIPE') || isV2Enabled('V2_ACADEMIC_RESOURCES')
);

export type V2WriteDomain = 'interaction' | 'collaboration' | 'content' | 'resource' | 'service';

export function requireV2WriteAuthority(domain: V2WriteDomain) {
  if (domain === 'service') {
    if (!V2_SERVICE_DATABASE_WRITES_APPROVED) throw new Error('V2 service publishing is disabled until authenticated nonproduction persistence and owner-authorization tests are approved.');
    return;
  }
  if (domain === 'resource') {
    if (!V2_ACADEMIC_RESOURCE_DATABASE_WRITES_APPROVED) throw new Error('V2 academic resource publishing is disabled until authenticated nonproduction persistence and authorization tests are approved.');
    return;
  }
  const enabled = domain === 'interaction' ? V2_INTERACTION_DATABASE_WRITES_APPROVED
    : domain === 'collaboration' ? V2_COLLABORATION_DATABASE_WRITES_APPROVED
    : V2_CONTENT_DATABASE_WRITES_APPROVED;
  if (!enabled) throw new Error(`V2 ${domain} writes are disabled until authenticated nonproduction persistence and authorization tests are approved.`);
}
