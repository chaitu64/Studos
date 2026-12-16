from __future__ import annotations

import time
from collections import defaultdict, deque
from uuid import UUID

from backend.app.core.exceptions import BackendError
from backend.app.core.config import Settings
from backend.app.integrations.supabase import SupabaseGateway
from backend.app.modules.experience.repository import ExperienceRepository
from backend.app.modules.experience.schemas import ExperienceAttachmentConfirm, ExperienceAttachmentRequest, ExperienceCreate, ExperienceItem, ExperienceUpdate
from backend.app.modules.profile.service import AuthenticatedUser


class ExperienceService:
    """Owner-scoped Experience operations, enabled only by explicit configuration."""

    def __init__(self, settings: Settings | None = None) -> None:
        self.settings = settings or Settings.from_env()
        self.repository = ExperienceRepository()
        self._requests: dict[str, deque[float]] = defaultdict(deque)

    @property
    def writes_enabled(self) -> bool:
        return (
            self.settings.experience_persistence_enabled
            and self.settings.supabase_configured
            and bool(self.settings.supabase_service_role_key)
        )

    def rate_limit(self, user_id: str) -> None:
        now = time.monotonic()
        if len(self._requests) > 10_000:
            stale = [key for key, events in self._requests.items() if not events or events[-1] <= now - 60]
            for key in stale:
                self._requests.pop(key, None)
        events = self._requests[user_id]
        while events and events[0] <= now - 60:
            events.popleft()
        if len(events) >= 60:
            raise BackendError("EXPERIENCE_RATE_LIMITED", "Please wait before changing experiences again.", 429)
        events.append(now)

    def _require_writes(self, user: AuthenticatedUser) -> None:
        self.rate_limit(user.user_id)
        if not self.writes_enabled:
            raise BackendError("EXPERIENCE_PERSISTENCE_DISABLED", "Experience saving and uploads are disabled. Configure EXPERIENCE_PERSISTENCE_ENABLED=true and the backend Supabase service-role key after validating the database and storage setup.", 503)

    async def list_owner(self, gateway: SupabaseGateway, user: AuthenticatedUser) -> list[ExperienceItem]:
        self.rate_limit(user.user_id)
        return await self.repository.list_owner(gateway, user)

    async def get_owner(self, gateway: SupabaseGateway, user: AuthenticatedUser, experience_id: UUID) -> ExperienceItem:
        self.rate_limit(user.user_id)
        item = await self.repository.get_owner(gateway, user, str(experience_id))
        if item is None:
            raise BackendError("EXPERIENCE_NOT_FOUND", "Experience was not found.", 404)
        return item

    async def list_public(self, gateway: SupabaseGateway, viewer: AuthenticatedUser, owner_id: UUID) -> list[ExperienceItem]:
        self.rate_limit(viewer.user_id)
        return await self.repository.list_public(gateway, viewer, str(owner_id))

    async def create(self, gateway: SupabaseGateway, user: AuthenticatedUser, payload: ExperienceCreate) -> ExperienceItem:
        self._require_writes(user)
        return await self.repository.create(gateway, user, payload)

    async def update(self, gateway: SupabaseGateway, user: AuthenticatedUser, experience_id: UUID, payload: ExperienceUpdate) -> ExperienceItem:
        self._require_writes(user)
        return await self.repository.update(gateway, user, str(experience_id), payload)

    async def delete(self, gateway: SupabaseGateway, user: AuthenticatedUser, experience_id: UUID) -> None:
        self._require_writes(user)
        await self.repository.soft_delete(gateway, user, str(experience_id))

    async def request_upload(self, gateway: SupabaseGateway, user: AuthenticatedUser, experience_id: UUID, payload: ExperienceAttachmentRequest) -> dict[str, str]:
        self._require_writes(user)
        return await self.repository.request_upload(gateway, user, str(experience_id), payload)

    async def confirm_upload(self, gateway: SupabaseGateway, user: AuthenticatedUser, experience_id: UUID, payload: ExperienceAttachmentConfirm):
        self._require_writes(user)
        return await self.repository.confirm_upload(gateway, user, str(experience_id), payload)

    async def remove_attachment(self, gateway: SupabaseGateway, user: AuthenticatedUser, experience_id: UUID, attachment_id: UUID) -> None:
        self._require_writes(user)
        await self.repository.remove_attachment(gateway, user, str(experience_id), str(attachment_id))

    async def attachment_url(self, gateway: SupabaseGateway, user: AuthenticatedUser, experience_id: UUID, attachment_id: UUID) -> dict[str, str]:
        self.rate_limit(user.user_id)
        return await self.repository.attachment_url(gateway, user, str(experience_id), str(attachment_id))

    async def public_attachment_url(self, gateway: SupabaseGateway, viewer: AuthenticatedUser, owner_id: UUID, experience_id: UUID, attachment_id: UUID) -> dict[str, str]:
        self.rate_limit(viewer.user_id)
        return await self.repository.public_attachment_url(gateway, viewer, str(owner_id), str(experience_id), str(attachment_id))
