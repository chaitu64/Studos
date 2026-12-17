from __future__ import annotations

from dataclasses import dataclass, field
from enum import Enum
from typing import Any
from urllib.parse import quote
from uuid import UUID

import httpx

from backend.app.core.config import Settings
from backend.app.core.exceptions import BackendError, SupabaseNotConfigured, UpstreamTimeout


class PrivilegedPurpose(str, Enum):
    GITHUB_CACHE_REFRESH = "github_cache_refresh"
    GITHUB_CACHE_DISCONNECT = "github_cache_disconnect"
    GITHUB_CACHE_PUBLISH = "github_cache_publish"
    EXPERIENCE_OWNER_WRITE = "experience_owner_write"
    PORTFOLIO_OWNER_WRITE = "portfolio_owner_write"


@dataclass(frozen=True)
class AuthorizedPrivilegedOperation:
    actor_user_id: str
    target_user_id: str
    purpose: PrivilegedPurpose
    access_token: str = field(repr=False)

    @classmethod
    def owner_scoped(
        cls, *, actor_user_id: str, target_user_id: str, purpose: PrivilegedPurpose, access_token: str
    ) -> "AuthorizedPrivilegedOperation":
        if actor_user_id != target_user_id:
            raise PermissionError("This operation is only authorized for the authenticated profile owner.")
        return cls(actor_user_id, target_user_id, purpose, access_token)


class SupabaseGateway:
    """One place for user-scoped PostgREST and narrowly authorized service-role calls."""

    def __init__(self, settings: Settings, client: httpx.AsyncClient):
        self.settings = settings
        self.client = client

    def _require_config(self) -> tuple[str, str]:
        if not self.settings.supabase_configured:
            raise SupabaseNotConfigured()
        assert self.settings.supabase_url and self.settings.supabase_publishable_key
        return self.settings.supabase_url, self.settings.supabase_publishable_key

    async def current_user(self, access_token: str) -> dict[str, Any]:
        base_url, publishable_key = self._require_config()
        try:
            response = await self.client.get(
                f"{base_url}/auth/v1/user",
                headers={"apikey": publishable_key, "Authorization": f"Bearer {access_token}"},
            )
        except httpx.TimeoutException as exc:
            raise UpstreamTimeout("Supabase Auth") from exc
        except httpx.RequestError as exc:
            raise BackendError("SUPABASE_AUTH_UNAVAILABLE", "Supabase Auth is temporarily unavailable.", 502) from exc
        if response.status_code in {401, 403}:
            return {}
        if response.status_code == 429 or response.status_code >= 500:
            raise BackendError("SUPABASE_AUTH_UNAVAILABLE", "Supabase Auth is temporarily unavailable.", 502)
        if response.status_code != 200:
            return {}
        try:
            result = response.json()
        except ValueError:
            return {}
        return result if isinstance(result, dict) else {}

    async def check_database(self) -> bool:
        base_url, publishable_key = self._require_config()
        api_key = self.settings.supabase_service_role_key or publishable_key
        try:
            response = await self.client.get(
                f"{base_url}/rest/v1/",
                headers={
                    "apikey": api_key,
                    "Authorization": f"Bearer {api_key}",
                    "Accept": "application/openapi+json",
                },
            )
        except httpx.TimeoutException as exc:
            raise UpstreamTimeout("Supabase Data API") from exc
        except httpx.RequestError as exc:
            raise BackendError("SUPABASE_UNAVAILABLE", "Supabase Data API is temporarily unavailable.", 502) from exc
        return response.status_code == 200

    async def user_request(
        self, *, access_token: str, method: str, schema: str, table: str, params: dict[str, str] | None = None,
        json_body: Any = None, headers: dict[str, str] | None = None,
    ) -> httpx.Response:
        base_url, publishable_key = self._require_config()
        url = f"{base_url}/rest/v1/{quote(table, safe='')}"
        request_headers = {
            "apikey": publishable_key,
            "Authorization": f"Bearer {access_token}",
            "Accept-Profile": schema,
            "Content-Profile": schema,
        }
        request_headers.update(_safe_headers(headers))
        try:
            return await self.client.request(method, url, params=params, json=json_body, headers=request_headers)
        except httpx.TimeoutException as exc:
            raise UpstreamTimeout("Supabase Data API") from exc
        except httpx.RequestError as exc:
            raise BackendError("SUPABASE_UNAVAILABLE", "Supabase Data API is temporarily unavailable.", 502) from exc

    async def privileged_request(
        self, operation: AuthorizedPrivilegedOperation, *, method: str, schema: str, table: str,
        params: dict[str, str] | None = None, json_body: Any = None, headers: dict[str, str] | None = None,
    ) -> httpx.Response:
        base_url, _ = self._require_config()
        service_key = self.settings.supabase_service_role_key
        if not service_key:
            raise SupabaseNotConfigured()
        if operation.actor_user_id != operation.target_user_id or operation.purpose not in set(PrivilegedPurpose):
            raise PermissionError("A matching owner authorization is required for this privileged operation.")
        if operation.purpose == PrivilegedPurpose.EXPERIENCE_OWNER_WRITE:
            if schema != "studos_v2" or table not in {"profile_experiences", "profile_experience_attachments"} or method not in {"POST", "PATCH", "DELETE"}:
                raise PermissionError("Experience authorization only permits owner-scoped Experience table writes.")
            if method == "POST":
                owner_field = "user_id" if table == "profile_experiences" else "owner_id"
                if not isinstance(json_body, dict) or json_body.get(owner_field) != operation.target_user_id:
                    raise PermissionError("Experience inserts must use the authenticated owner identity.")
                if table == "profile_experiences" and json_body.get("verification_status", "self_reported") != "self_reported":
                    raise PermissionError("Credentials cannot be self-declared as verified.")
            else:
                owner_field = "user_id" if table == "profile_experiences" else "owner_id"
                if not params or params.get(owner_field) != f"eq.{operation.target_user_id}":
                    raise PermissionError("Experience mutations must filter by the authenticated owner.")
            protected = {"source_work_experience_id", "source_content_id"}
            if not (method == "POST" and table == "profile_experiences" and json_body.get("verification_status") == "self_reported"):
                protected.add("verification_status")
            if json_body and any(key in json_body for key in protected):
                raise PermissionError("Verification and source relationships are managed by the backend.")
        if operation.purpose == PrivilegedPurpose.PORTFOLIO_OWNER_WRITE:
            if schema != "studos_v2" or table not in {"profile_portfolio_details", "profile_portfolio_projects"} or method not in {"POST", "PATCH", "DELETE"}:
                raise PermissionError("Portfolio authorization only permits owner-scoped portfolio writes.")
            if method == "POST":
                if not isinstance(json_body, dict) or json_body.get("user_id") != operation.target_user_id:
                    raise PermissionError("Portfolio inserts must use the authenticated owner identity.")
            elif not params or params.get("user_id") != f"eq.{operation.target_user_id}":
                raise PermissionError("Portfolio mutations must filter by the authenticated owner.")
        # A constructed operation object is not proof of authorization. Verify
        # its bearer through Supabase Auth immediately before bypassing RLS.
        verified_user = await self.current_user(operation.access_token)
        if verified_user.get("id") != operation.actor_user_id:
            raise PermissionError("The privileged operation must be authorized by its authenticated owner.")
        request_headers = {
            "apikey": service_key,
            "Authorization": f"Bearer {service_key}",
            "Accept-Profile": schema,
            "Content-Profile": schema,
        }
        request_headers.update(_safe_headers(headers))
        try:
            return await self.client.request(
                method, f"{base_url}/rest/v1/{quote(table, safe='')}", params=params, json=json_body, headers=request_headers
            )
        except httpx.TimeoutException as exc:
            raise UpstreamTimeout("Supabase Data API") from exc
        except httpx.RequestError as exc:
            raise BackendError("SUPABASE_UNAVAILABLE", "Supabase Data API is temporarily unavailable.", 502) from exc

    @staticmethod
    def _experience_storage_path(owner_id: str, experience_id: str, path: str | None = None) -> str:
        owner = _uuid(owner_id)
        experience = _uuid(experience_id)
        prefix = f"{owner}/experiences/{experience}"
        if path is None:
            return prefix
        if not path.startswith(prefix + "/") or ".." in path.split("/") or "\\" in path or len(path) > 1024:
            raise ValueError("Experience storage path is outside the authorized owner folder.")
        return path

    async def _experience_storage(self, *, user_id: str, access_token: str, method: str, path: str,
                                  action: str, json_body: Any = None) -> httpx.Response:
        base_url, _ = self._require_config()
        verified_user = await self.current_user(access_token)
        if verified_user.get("id") != user_id:
            raise PermissionError("Experience storage requires the matching authenticated owner.")
        service_key = self._service_key()
        try:
            response = await self.client.request(
                method, f"{base_url}/storage/v1/{action}/{quote('studos-media', safe='')}/{quote(path, safe='/')}",
                json=json_body,
                headers={"apikey": service_key, "Authorization": f"Bearer {service_key}", "Accept": "application/json"},
            )
        except httpx.TimeoutException as exc:
            raise UpstreamTimeout("Supabase Storage") from exc
        except httpx.RequestError as exc:
            raise BackendError("EXPERIENCE_STORAGE_UNAVAILABLE", "Experience file storage is temporarily unavailable.", 502) from exc
        return response

    async def create_experience_upload_url(self, *, user_id: str, access_token: str, experience_id: str,
                                           upload_id: str) -> httpx.Response:
        owner, experience, upload = _uuid(user_id), _uuid(experience_id), _uuid(upload_id)
        return await self._experience_storage(user_id=owner, access_token=access_token, method="POST",
            path=f"{owner}/experiences/{experience}/{upload}", action="object/upload/sign", json_body={"upsert": False})

    async def verify_experience_object(self, *, user_id: str, access_token: str, experience_id: str,
                                       path: str) -> httpx.Response:
        safe_path = self._experience_storage_path(user_id, experience_id, path)
        return await self._experience_storage(user_id=user_id, access_token=access_token, method="GET",
            path=safe_path, action="object/authenticated")

    async def delete_experience_object(self, *, user_id: str, access_token: str, experience_id: str,
                                       path: str) -> httpx.Response:
        safe_path = self._experience_storage_path(user_id, experience_id, path)
        base_url, _ = self._require_config()
        verified_user = await self.current_user(access_token)
        if verified_user.get("id") != user_id:
            raise PermissionError("Experience storage requires the matching authenticated owner.")
        service_key = self._service_key()
        try:
            return await self.client.delete(f"{base_url}/storage/v1/object/studos-media",
                json={"prefixes": [safe_path]}, headers={"apikey": service_key, "Authorization": f"Bearer {service_key}"})
        except httpx.TimeoutException as exc:
            raise UpstreamTimeout("Supabase Storage") from exc
        except httpx.RequestError as exc:
            raise BackendError("EXPERIENCE_STORAGE_UNAVAILABLE", "Experience file storage is temporarily unavailable.", 502) from exc

    async def create_experience_download_url(self, *, user_id: str, access_token: str, experience_id: str,
                                            path: str, expires_in: int = 300) -> httpx.Response:
        safe_path = self._experience_storage_path(user_id, experience_id, path)
        return await self._experience_storage(user_id=user_id, access_token=access_token, method="POST",
            path=safe_path, action="object/sign", json_body={"expiresIn": min(max(expires_in, 60), 600)})

    async def public_experience_request(
        self, *, viewer_id: str, viewer_token: str, table: str, params: dict[str, str],
    ) -> httpx.Response:
        """Read public portfolio rows after verifying the viewer; never accept client SQL filters."""
        if table not in {"profile_experiences", "profile_experience_attachments", "contents", "achievement_details"}:
            raise ValueError("This table is not available through the public experience reader.")
        base_url, _ = self._require_config()
        service_key = self._service_key()
        verified_user = await self.current_user(viewer_token)
        if verified_user.get("id") != viewer_id:
            raise PermissionError("Public experience reads require the matching authenticated viewer.")
        try:
            return await self.client.get(
                f"{base_url}/rest/v1/{quote(table, safe='')}",
                params=params,
                headers={"apikey": service_key, "Authorization": f"Bearer {service_key}", "Accept-Profile": "studos_v2"},
            )
        except httpx.TimeoutException as exc:
            raise UpstreamTimeout("Supabase Data API") from exc
        except httpx.RequestError as exc:
            raise BackendError("SUPABASE_UNAVAILABLE", "Supabase Data API is temporarily unavailable.", 502) from exc

    async def create_public_experience_download_url(
        self, *, viewer_id: str, viewer_token: str, owner_id: str, experience_id: str,
        path: str, expires_in: int = 300,
    ) -> httpx.Response:
        """Sign an attachment only after the caller has been authenticated.

        The repository validates that the parent experience is public before
        calling this method. The storage object is still kept in the private
        bucket and is exposed only through this short-lived signed URL.
        """
        viewer = _uuid(viewer_id)
        owner = _uuid(owner_id)
        experience = _uuid(experience_id)
        safe_path = self._experience_storage_path(owner, experience, path)
        base_url, _ = self._require_config()
        verified_user = await self.current_user(viewer)
        if verified_user.get("id") != viewer:
            raise PermissionError("Public experience storage requires the matching authenticated viewer.")
        service_key = self._service_key()
        try:
            return await self.client.post(
                f"{base_url}/storage/v1/object/sign/{quote('studos-media', safe='')}/{quote(safe_path, safe='/')}",
                json={"expiresIn": min(max(expires_in, 60), 600)},
                headers={"apikey": service_key, "Authorization": f"Bearer {service_key}", "Accept": "application/json"},
            )
        except httpx.TimeoutException as exc:
            raise UpstreamTimeout("Supabase Storage") from exc
        except httpx.RequestError as exc:
            raise BackendError("EXPERIENCE_STORAGE_UNAVAILABLE", "Experience file storage is temporarily unavailable.", 502) from exc

    async def write_github_portfolio_cache(
        self, *, owner_id: str, access_token: str, github_username: str, github_account_id: int,
        analytics: dict[str, Any], fetched_at: str, published: bool,
    ) -> httpx.Response:
        owner = _uuid(owner_id)
        await self._verify_owner(owner, access_token)
        if analytics.get("schema_version") not in {1, 2}:
            raise ValueError("Only supported GitHub analytics schemas can be persisted.")
        service_key = self._service_key()
        try:
            return await self.client.post(
                f"{self.settings.supabase_url}/rest/v1/github_portfolio_cache",
                params={"on_conflict": "user_id"},
                json={"user_id": owner, "github_username": github_username, "github_account_id": github_account_id,
                      "analytics": analytics, "fetched_at": fetched_at, "published": published},
                headers={"apikey": service_key, "Authorization": f"Bearer {service_key}", "Accept-Profile": "studos_v2",
                         "Content-Profile": "studos_v2", "Prefer": "resolution=merge-duplicates,return=representation"},
            )
        except httpx.TimeoutException as exc:
            raise UpstreamTimeout("Supabase Data API") from exc
        except httpx.RequestError as exc:
            raise BackendError("SUPABASE_UNAVAILABLE", "Supabase Data API is temporarily unavailable.", 502) from exc

    async def set_github_portfolio_publication(self, *, owner_id: str, access_token: str, published: bool) -> httpx.Response:
        owner = _uuid(owner_id)
        await self._verify_owner(owner, access_token)
        service_key = self._service_key()
        try:
            return await self.client.patch(
                f"{self.settings.supabase_url}/rest/v1/github_portfolio_cache",
                params={"user_id": f"eq.{owner}"}, json={"published": published},
                headers={"apikey": service_key, "Authorization": f"Bearer {service_key}", "Accept-Profile": "studos_v2",
                         "Content-Profile": "studos_v2", "Prefer": "return=representation"},
            )
        except httpx.TimeoutException as exc:
            raise UpstreamTimeout("Supabase Data API") from exc
        except httpx.RequestError as exc:
            raise BackendError("SUPABASE_UNAVAILABLE", "Supabase Data API is temporarily unavailable.", 502) from exc

    async def delete_github_portfolio_cache(self, *, owner_id: str, access_token: str) -> httpx.Response:
        owner = _uuid(owner_id)
        await self._verify_owner(owner, access_token)
        service_key = self._service_key()
        try:
            return await self.client.delete(
                f"{self.settings.supabase_url}/rest/v1/github_portfolio_cache",
                params={"user_id": f"eq.{owner}"},
                headers={"apikey": service_key, "Authorization": f"Bearer {service_key}", "Accept-Profile": "studos_v2",
                         "Content-Profile": "studos_v2", "Prefer": "return=minimal"},
            )
        except httpx.TimeoutException as exc:
            raise UpstreamTimeout("Supabase Data API") from exc
        except httpx.RequestError as exc:
            raise BackendError("SUPABASE_UNAVAILABLE", "Supabase Data API is temporarily unavailable.", 502) from exc

    async def read_published_github_portfolio(
        self, *, viewer_id: str, viewer_token: str, target_id: str,
    ) -> httpx.Response:
        viewer, target = _uuid(viewer_id), _uuid(target_id)
        if viewer == target:
            raise ValueError("Use the owner-scoped GitHub cache read for your own profile.")
        await self._verify_owner(viewer, viewer_token)
        service_key = self._service_key()
        try:
            return await self.client.get(
                f"{self.settings.supabase_url}/rest/v1/github_portfolio_cache",
                params={"select": "user_id,github_username,github_account_id,analytics,fetched_at,published",
                        "user_id": f"eq.{target}", "published": "eq.true", "limit": "1"},
                headers={"apikey": service_key, "Authorization": f"Bearer {service_key}", "Accept-Profile": "studos_v2"},
            )
        except httpx.TimeoutException as exc:
            raise UpstreamTimeout("Supabase Data API") from exc
        except httpx.RequestError as exc:
            raise BackendError("SUPABASE_UNAVAILABLE", "Supabase Data API is temporarily unavailable.", 502) from exc

    async def profile_blocked(self, *, viewer_id: str, viewer_token: str, target_id: str) -> bool:
        """Check both V2 block directions and return no relationship data."""
        viewer, target = _uuid(viewer_id), _uuid(target_id)
        await self._verify_owner(viewer, viewer_token)
        service_key = self._service_key()
        try:
            response = await self.client.get(
                f"{self.settings.supabase_url}/rest/v1/user_blocks",
                params={"select": "blocker_id", "or": f"(and(blocker_id.eq.{viewer},blocked_id.eq.{target}),and(blocker_id.eq.{target},blocked_id.eq.{viewer}))", "limit": "1"},
                headers={"apikey": service_key, "Authorization": f"Bearer {service_key}", "Accept-Profile": "studos_v2"},
            )
        except httpx.TimeoutException as exc:
            raise UpstreamTimeout("Supabase Data API") from exc
        except httpx.RequestError as exc:
            raise BackendError("SUPABASE_UNAVAILABLE", "Supabase Data API is temporarily unavailable.", 502) from exc
        if response.status_code != 200:
            raise BackendError("PROFILE_ACCESS_CHECK_UNAVAILABLE", "Profile analytics are unavailable.", 503)
        try:
            rows = response.json()
        except ValueError as exc:
            raise BackendError("PROFILE_ACCESS_CHECK_UNAVAILABLE", "Profile analytics are unavailable.", 503) from exc
        if not isinstance(rows, list):
            raise BackendError("PROFILE_ACCESS_CHECK_UNAVAILABLE", "Profile analytics are unavailable.", 503)
        return bool(rows)

    async def _verify_owner(self, owner_id: str, access_token: str) -> None:
        if not self._service_key():
            raise SupabaseNotConfigured()
        verified = await self.current_user(access_token)
        if verified.get("id") != owner_id:
            raise PermissionError("This operation requires the matching authenticated owner.")

    def _service_key(self) -> str:
        key = self.settings.supabase_service_role_key
        if not key:
            raise SupabaseNotConfigured()
        return key


def _safe_headers(headers: dict[str, str] | None) -> dict[str, str]:
    reserved = {"authorization", "apikey", "accept-profile", "content-profile"}
    provided = headers or {}
    if any(name.lower() in reserved for name in provided):
        raise ValueError("Authentication and schema headers are managed by the Supabase gateway.")
    return provided


def _uuid(value: str) -> str:
    return str(UUID(value))
