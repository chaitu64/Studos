from __future__ import annotations

from typing import Any

from backend.app.core.exceptions import BackendError
from backend.app.integrations.supabase import SupabaseGateway
from backend.app.modules.portfolio.schemas import FeaturedProjectOrder, FeaturedProjectWrite, PortfolioData, PortfolioDetailsUpdate
from backend.app.modules.profile.service import AuthenticatedUser
from backend.app.integrations.supabase import AuthorizedPrivilegedOperation, PrivilegedPurpose


DETAIL_FIELDS = "user_id,background,strengths,career_goals,career_interests,preferred_roles,cgpa,cgpa_scale,cgpa_public,education_notes,updated_at"
PROJECT_FIELDS = "id,user_id,source_type,source_content_id,github_repository_id,github_repository_full_name,title,summary,role_title,technologies,project_url,demo_url,position,visibility,created_at,updated_at"


class PortfolioService:
    @staticmethod
    def writes_disabled() -> None:
        raise BackendError(
            "PORTFOLIO_PERSISTENCE_DISABLED",
            "Portfolio changes are disabled until authenticated persistence and project-limit authorization tests pass.",
            503,
        )

    async def update_details(self, gateway: SupabaseGateway, user: AuthenticatedUser, payload: PortfolioDetailsUpdate) -> None:
        operation = AuthorizedPrivilegedOperation.owner_scoped(
            actor_user_id=user.user_id, target_user_id=user.user_id,
            purpose=PrivilegedPurpose.PORTFOLIO_OWNER_WRITE, access_token=user.access_token,
        )
        body = payload.model_dump(exclude_unset=True)
        body["user_id"] = user.user_id
        response = await gateway.privileged_request(
            operation, method="POST", schema="studos_v2", table="profile_portfolio_details",
            params={"on_conflict": "user_id"}, json_body=body,
            headers={"Prefer": "resolution=merge-duplicates,return=minimal"},
        )
        if response.status_code not in {200, 201, 204}:
            message = "Portfolio details could not be saved."
            try:
                upstream = response.json()
            except ValueError:
                upstream = None
            if isinstance(upstream, dict):
                upstream_message = upstream.get("message") or upstream.get("error")
                details = upstream.get("details")
                if isinstance(upstream_message, str) and upstream_message.strip():
                    message = upstream_message.strip()
                    if isinstance(details, str) and details.strip():
                        message = f"{message} {details.strip()}"
            raise BackendError("PORTFOLIO_DETAILS_SAVE_FAILED", message, 502)

    async def create_project(self, gateway: SupabaseGateway, user: AuthenticatedUser, payload: FeaturedProjectWrite) -> None:
        operation = AuthorizedPrivilegedOperation.owner_scoped(
            actor_user_id=user.user_id, target_user_id=user.user_id,
            purpose=PrivilegedPurpose.PORTFOLIO_OWNER_WRITE, access_token=user.access_token,
        )
        existing = await gateway.user_request(
            access_token=user.access_token, method="GET", schema="studos_v2", table="profile_portfolio_projects",
            params={"select": "id,position", "user_id": f"eq.{user.user_id}", "order": "position.desc", "limit": "3"},
        )
        if existing.status_code != 200:
            raise BackendError("PORTFOLIO_PROJECTS_UNAVAILABLE", "Featured projects are temporarily unavailable.", 503)
        try:
            rows = existing.json()
        except ValueError as exc:
            raise BackendError("PORTFOLIO_PROJECTS_UNAVAILABLE", "Featured projects are temporarily unavailable.", 503) from exc
        if not isinstance(rows, list):
            raise BackendError("PORTFOLIO_PROJECTS_UNAVAILABLE", "Featured projects are temporarily unavailable.", 503)
        if len(rows) >= 3:
            raise BackendError("PORTFOLIO_PROJECT_LIMIT_REACHED", "You can feature up to three projects.", 409)
        body = payload.model_dump(mode="json", exclude_none=True)
        # The database constrains positions to the 1-based range 1..3.
        body.update({"user_id": user.user_id, "position": max((int(row.get("position", 0)) for row in rows if isinstance(row, dict)), default=0) + 1})
        response = await gateway.privileged_request(
            operation, method="POST", schema="studos_v2", table="profile_portfolio_projects",
            json_body=body, headers={"Prefer": "return=minimal"},
        )
        if response.status_code not in {200, 201, 204}:
            raise BackendError("PORTFOLIO_PROJECT_SAVE_FAILED", "Featured project could not be saved.", 502)

    def update_project(self, project_id: str, payload: FeaturedProjectWrite) -> None:
        self.writes_disabled()

    def reorder_projects(self, payload: FeaturedProjectOrder) -> None:
        self.writes_disabled()

    def delete_project(self, project_id: str) -> None:
        self.writes_disabled()

    async def read_owner(self, gateway: SupabaseGateway, user: AuthenticatedUser) -> PortfolioData:
        detail_response, project_response = await self._read_rows(gateway, user)
        details = self._one(detail_response, "PORTFOLIO_DETAILS_UNAVAILABLE")
        projects = self._many(project_response, "PORTFOLIO_PROJECTS_UNAVAILABLE")
        # This is an owner view; private featured projects remain visible only
        # to the owner. Visitors have no route to this response.
        return PortfolioData(details=details, projects=projects[:3])

    async def _read_rows(self, gateway: SupabaseGateway, user: AuthenticatedUser):
        import asyncio

        return await asyncio.gather(
            gateway.user_request(
                access_token=user.access_token, method="GET", schema="studos_v2", table="profile_portfolio_details",
                params={"select": DETAIL_FIELDS, "user_id": f"eq.{user.user_id}", "limit": "1"},
            ),
            gateway.user_request(
                access_token=user.access_token, method="GET", schema="studos_v2", table="profile_portfolio_projects",
                params={"select": PROJECT_FIELDS, "user_id": f"eq.{user.user_id}", "order": "position.asc", "limit": "3"},
            ),
        )

    @staticmethod
    def _one(response: Any, code: str) -> dict[str, Any] | None:
        rows = PortfolioService._many(response, code)
        if len(rows) > 1:
            raise BackendError(code, "Portfolio data is temporarily unavailable.", 503)
        return rows[0] if rows else None

    @staticmethod
    def _many(response: Any, code: str) -> list[dict[str, Any]]:
        if response.status_code != 200:
            raise BackendError(code, "Portfolio data is temporarily unavailable.", 503)
        try:
            rows = response.json()
        except ValueError as exc:
            raise BackendError(code, "Portfolio data is temporarily unavailable.", 503) from exc
        if not isinstance(rows, list) or any(not isinstance(row, dict) for row in rows):
            raise BackendError(code, "Portfolio data is temporarily unavailable.", 503)
        return rows
