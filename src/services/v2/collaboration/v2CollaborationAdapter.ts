import { v2CollaborationRepository, type CollaborationTarget, type CollaborationTargetType } from './v2CollaborationRepository';

export type CollaborationSource = 'v2' | 'legacy';
export type CollaborationRoute = { source: CollaborationSource; id: string; contentType?: CollaborationTargetType };

/** Rejects legacy labels and unwraps the explicit V2 IDs used by Connect cards. */
export function collaborationTarget(route: CollaborationRoute): CollaborationTarget {
  if (route.source !== 'v2') throw new Error('Legacy collaboration IDs cannot be used by V2 services.');
  const id = route.id.startsWith('opening:v2:') ? route.id.slice('opening:v2:'.length)
    : route.id.startsWith('v2:') ? route.id.slice(3) : route.id;
  if (!route.contentType) throw new Error('V2 collaboration content type is required.');
  return { source: 'v2', id, contentType: route.contentType };
}

export const v2CollaborationAdapter = {
  target: collaborationTarget,
  availability: (route: CollaborationRoute) => v2CollaborationRepository.availability(collaborationTarget(route)),
  status: (route: CollaborationRoute) => v2CollaborationRepository.status(collaborationTarget(route)),
  incoming: (route: CollaborationRoute, cursor?: { createdAt: string; id: string } | null) => v2CollaborationRepository.incoming(collaborationTarget(route).id, cursor),
  acceptedCollaborators: (route: CollaborationRoute) => v2CollaborationRepository.acceptedCollaborators(collaborationTarget(route).id),
  submit: (route: CollaborationRoute, role: string | null, message: string | null) => v2CollaborationRepository.submit(collaborationTarget(route), role, message),
};
