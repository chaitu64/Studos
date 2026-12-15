from __future__ import annotations

from backend.app.integrations.supabase import SupabaseGateway
from backend.app.modules.profile.service import AuthenticatedUser


class ProfileAuthorizationService:
    """Shared profile access gate. Visibility is intentionally deny-by-default until its contract exists."""

    async def can_view_profile(self, viewer: AuthenticatedUser, target_user_id: str, gateway: SupabaseGateway) -> bool:
        if viewer.user_id == target_user_id:
            return True
        # This privileged operation validates the viewer session and returns only a boolean.
        is_blocked = await gateway.profile_blocked(
            viewer_id=viewer.user_id, viewer_token=viewer.access_token, target_id=target_user_id
        )
        if is_blocked:
            return False
        # profiles has no visibility field and preferences has no verified privacy contract.
        # Public access remains closed until product defines the policy and its institution rules.
        return False

