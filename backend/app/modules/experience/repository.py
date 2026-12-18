from __future__ import annotations

import re
from datetime import datetime, timezone
from typing import Any
from uuid import UUID, uuid4

import httpx

from backend.app.core.exceptions import BackendError
from backend.app.integrations.supabase import SupabaseGateway
from backend.app.modules.profile.service import AuthenticatedUser
from backend.app.modules.experience.schemas import ExperienceAttachment, ExperienceItem
from backend.app.modules.experience.schemas import ExperienceAttachmentConfirm, ExperienceAttachmentRequest, ExperienceCreate, ExperienceUpdate
from backend.app.integrations.supabase import AuthorizedPrivilegedOperation, PrivilegedPurpose

EXPERIENCE_FIELDS = "id,user_id,category,title,organization,role_title,description,start_date,end_date,credential_id,credential_url,visibility,verification_status,created_at,updated_at,source_work_experience_id,source_content_id"
ATTACHMENT_FIELDS = "id,experience_id,owner_id,attachment_kind,storage_path,original_filename,mime_type,file_size_bytes,created_at"
STORAGE_BUCKET_LIMIT = 10 * 1024 * 1024
MIME_SIGNATURES = {
    "application/pdf": lambda data: data.startswith(b"%PDF-"),
    "image/png": lambda data: data.startswith(b"\x89PNG\r\n\x1a\n"),
    "image/jpeg": lambda data: data.startswith(b"\xff\xd8\xff"),
    "image/webp": lambda data: len(data) >= 12 and data[:4] == b"RIFF" and data[8:12] == b"WEBP",
}


def _rows(response: httpx.Response, *, code: str, accepted_statuses: tuple[int, ...] = (200,)) -> list[dict[str, Any]]:
    if response.status_code not in accepted_statuses:
        if response.status_code >= 500 or response.status_code in {401, 403}:
            raise BackendError(code, "Experience data is temporarily unavailable.", 503)
        raise BackendError(code, "Experience data could not be loaded.", 503)
    try:
        body = response.json()
    except ValueError as exc:
        raise BackendError(code, "Experience data could not be loaded.", 503) from exc
    if not isinstance(body, list) or any(not isinstance(row, dict) for row in body):
        raise BackendError(code, "Experience data could not be loaded.", 503)
    return body


def _text(value: Any) -> str | None:
    result = str(value).strip() if value is not None else ""
    return result or None


def _date(value: Any) -> Any:
    return value if value else None


def _sort_date(item: ExperienceItem) -> str:
    if item.start_date:
        return item.start_date.isoformat()
    return item.created_at.isoformat() if item.created_at else ""


def _normalize_work_category(value: Any) -> str:
    normalized = str(value or "").strip().lower()
    return normalized if normalized in {"internship", "employment", "leadership", "volunteering"} else "employment"


class ExperienceRepository:
    async def list_owner(self, gateway: SupabaseGateway, user: AuthenticatedUser) -> list[ExperienceItem]:
        new_rows_response = await gateway.user_request(
            access_token=user.access_token, method="GET", schema="studos_v2", table="profile_experiences",
            params={"select": EXPERIENCE_FIELDS, "user_id": f"eq.{user.user_id}", "removed_at": "is.null", "order": "created_at.desc"},
        )
        new_rows = _rows(new_rows_response, code="EXPERIENCE_READ_FAILED")
        new_ids = {str(row.get("id")) for row in new_rows}
        work_ids = {str(row.get("source_work_experience_id")) for row in new_rows if row.get("source_work_experience_id")}
        content_ids = {str(row.get("source_content_id")) for row in new_rows if row.get("source_content_id")}
        attachments = await self._owner_attachments(gateway, user, new_ids)

        work_response = await gateway.user_request(
            access_token=user.access_token, method="GET", schema="studos_v2", table="work_experience",
            params={"select": "id,user_id,experience_kind,organization,role_title,description,start_date,end_date,created_at,updated_at,removed_at",
                    "user_id": f"eq.{user.user_id}", "removed_at": "is.null", "order": "start_date.desc"},
        )
        work_rows = _rows(work_response, code="EXPERIENCE_LEGACY_READ_FAILED")

        items = [self._new_item(row, attachments.get(str(row.get("id")), [])) for row in new_rows]
        for row in work_rows:
            if str(row.get("id")) in work_ids:
                continue
            items.append(ExperienceItem(
                id=f"legacy-work:{row['id']}", category=_normalize_work_category(row.get("experience_kind")),
                title=_text(row.get("role_title")) or _text(row.get("organization")) or "Experience",
                organization=_text(row.get("organization")), role_title=_text(row.get("role_title")),
                description=_text(row.get("description")), start_date=_date(row.get("start_date")),
                end_date=_date(row.get("end_date")), visibility="private", created_at=row.get("created_at"),
                updated_at=row.get("updated_at"), source_work_experience_id=str(row.get("id")),
            ))

        items.extend(await self._owner_achievement_items(gateway, user, content_ids))
        return sorted(items, key=_sort_date, reverse=True)

    async def get_owner(self, gateway: SupabaseGateway, user: AuthenticatedUser, experience_id: str) -> ExperienceItem | None:
        return next((row for row in await self.list_owner(gateway, user) if row.id == experience_id), None)

    async def list_public(self, gateway: SupabaseGateway, viewer: AuthenticatedUser, owner_id: str) -> list[ExperienceItem]:
        # A profile can be opened through the public-profile route even when it
        # belongs to the signed-in user. Keep the owner on the RLS-scoped read
        # path instead of requiring the privileged cross-profile block check.
        if viewer.user_id == owner_id:
            return await self.list_owner(gateway, viewer)
        if await gateway.profile_blocked(viewer_id=viewer.user_id, viewer_token=viewer.access_token, target_id=owner_id):
            raise BackendError("PROFILE_NOT_AVAILABLE", "This profile is unavailable.", 404)
        response = await gateway.public_experience_request(
            viewer_id=viewer.user_id, viewer_token=viewer.access_token, table="profile_experiences",
            params={"select": EXPERIENCE_FIELDS, "user_id": f"eq.{owner_id}", "visibility": "eq.public",
                    "removed_at": "is.null", "order": "created_at.desc", "limit": "100"},
        )
        rows = _rows(response, code="EXPERIENCE_PUBLIC_READ_FAILED")
        ids = {str(row.get("id")) for row in rows}
        attachments = await self._public_attachments(gateway, viewer, owner_id, ids)
        items = [self._new_item(row, attachments.get(str(row.get("id")), [])) for row in rows]
        items.extend(await self._public_achievement_items(gateway, viewer, owner_id, {str(row.get("source_content_id")) for row in rows if row.get("source_content_id")}))
        return sorted(items, key=_sort_date, reverse=True)

    async def public_attachment_url(
        self, gateway: SupabaseGateway, viewer: AuthenticatedUser, owner_id: str,
        experience_id: str, attachment_id: str,
    ) -> dict[str, str]:
        experiences = await gateway.public_experience_request(
            viewer_id=viewer.user_id, viewer_token=viewer.access_token, table="profile_experiences",
            params={"select": "id", "id": f"eq.{experience_id}", "user_id": f"eq.{owner_id}",
                    "visibility": "eq.public", "removed_at": "is.null", "limit": "1"},
        )
        if not _rows(experiences, code="EXPERIENCE_PUBLIC_READ_FAILED"):
            raise BackendError("EXPERIENCE_NOT_FOUND", "Experience was not found.", 404)
        response = await gateway.public_experience_request(
            viewer_id=viewer.user_id, viewer_token=viewer.access_token, table="profile_experience_attachments",
            params={"select": "storage_path", "id": f"eq.{attachment_id}", "experience_id": f"eq.{experience_id}",
                    "owner_id": f"eq.{owner_id}", "limit": "1"},
        )
        rows = _rows(response, code="EXPERIENCE_ATTACHMENT_READ_FAILED")
        if not rows:
            raise BackendError("EXPERIENCE_ATTACHMENT_NOT_FOUND", "Attachment was not found.", 404)
        signed = await gateway.create_public_experience_download_url(
            viewer_id=viewer.user_id, viewer_token=viewer.access_token, owner_id=owner_id,
            experience_id=experience_id, path=str(rows[0]["storage_path"]), expires_in=300,
        )
        if signed.status_code not in {200, 201}:
            raise BackendError("EXPERIENCE_DOWNLOAD_UNAVAILABLE", "The attachment could not be opened. Please retry.", 502)
        try:
            url = signed.json().get("signedURL") or signed.json().get("signedUrl")
        except ValueError:
            url = None
        if not url:
            raise BackendError("EXPERIENCE_DOWNLOAD_UNAVAILABLE", "The attachment could not be opened. Please retry.", 502)
        base_url, _ = gateway._require_config()
        return {"signed_url": url if url.startswith("http") else f"{base_url}/storage/v1{url}"}

    async def owns(self, gateway: SupabaseGateway, user: AuthenticatedUser, experience_id: str) -> dict[str, Any]:
        response = await gateway.user_request(access_token=user.access_token, method="GET", schema="studos_v2", table="profile_experiences",
            params={"select": EXPERIENCE_FIELDS, "id": f"eq.{experience_id}", "user_id": f"eq.{user.user_id}", "removed_at": "is.null", "limit": "1"})
        rows = _rows(response, code="EXPERIENCE_READ_FAILED")
        if not rows:
            raise BackendError("EXPERIENCE_NOT_FOUND", "Experience was not found.", 404)
        return rows[0]

    @staticmethod
    def _owner_operation(user: AuthenticatedUser) -> AuthorizedPrivilegedOperation:
        return AuthorizedPrivilegedOperation.owner_scoped(actor_user_id=user.user_id, target_user_id=user.user_id,
            purpose=PrivilegedPurpose.EXPERIENCE_OWNER_WRITE, access_token=user.access_token)

    async def _write(self, gateway: SupabaseGateway, user: AuthenticatedUser, *, method: str, table: str,
                     params: dict[str, str], body: dict[str, Any] | None = None) -> httpx.Response:
        response = await gateway.privileged_request(self._owner_operation(user), method=method, schema="studos_v2", table=table,
            params=params, json_body=body, headers={"Prefer": "return=representation"})
        if response.status_code not in {200, 201, 204}:
            raise BackendError("EXPERIENCE_WRITE_FAILED", "The experience could not be saved. Please retry.", 502)
        return response

    async def create(self, gateway: SupabaseGateway, user: AuthenticatedUser, payload: ExperienceCreate) -> ExperienceItem:
        body = payload.model_dump(mode="json", exclude_none=True)
        body.update({"user_id": user.user_id, "verification_status": "self_reported"})
        response = await self._write(gateway, user, method="POST", table="profile_experiences", params={}, body=body)
        rows = _rows(response, code="EXPERIENCE_WRITE_FAILED", accepted_statuses=(200, 201))
        if len(rows) != 1:
            raise BackendError("EXPERIENCE_WRITE_FAILED", "The experience was not saved. Please retry.", 502)
        return self._new_item(rows[0], [])

    async def update(self, gateway: SupabaseGateway, user: AuthenticatedUser, experience_id: str, payload: ExperienceUpdate) -> ExperienceItem:
        current = await self.owns(gateway, user, experience_id)
        if current.get("verification_status") == "verified":
            raise BackendError("VERIFIED_EXPERIENCE_READ_ONLY", "Verified experience records cannot be changed by students.", 403)
        body = payload.model_dump(mode="json", exclude_unset=True)
        if not body:
            raise BackendError("EXPERIENCE_EMPTY_UPDATE", "Change at least one experience field before saving.", 422)
        if body.get("title") is None or body.get("category") is None:
            raise BackendError("EXPERIENCE_INVALID_UPDATE", "Title and category cannot be cleared.", 422)
        start_date = body.get("start_date", current.get("start_date"))
        end_date = body.get("end_date", current.get("end_date"))
        if start_date and end_date and end_date < start_date:
            raise BackendError("EXPERIENCE_INVALID_DATES", "End date must be on or after start date.", 422)
        if "verification_status" in body or "user_id" in body or "source_work_experience_id" in body or "source_content_id" in body:
            raise BackendError("EXPERIENCE_INVALID_UPDATE", "This field cannot be changed.", 422)
        body["updated_at"] = datetime.now(timezone.utc).isoformat()
        response = await self._write(gateway, user, method="PATCH", table="profile_experiences",
            params={"id": f"eq.{experience_id}", "user_id": f"eq.{user.user_id}", "removed_at": "is.null"}, body=body)
        rows = _rows(response, code="EXPERIENCE_WRITE_FAILED")
        if len(rows) != 1:
            raise BackendError("EXPERIENCE_NOT_FOUND", "Experience was not found.", 404)
        attachments = await self._owner_attachments(gateway, user, {experience_id})
        return self._new_item(rows[0], attachments.get(experience_id, []))

    async def soft_delete(self, gateway: SupabaseGateway, user: AuthenticatedUser, experience_id: str) -> None:
        current = await self.owns(gateway, user, experience_id)
        if current.get("verification_status") == "verified":
            raise BackendError("VERIFIED_EXPERIENCE_READ_ONLY", "Verified experience records cannot be changed by students.", 403)
        attachments = await self._owner_attachments(gateway, user, {experience_id})
        for attachment in attachments.get(experience_id, []):
            path_response = await gateway.user_request(access_token=user.access_token, method="GET", schema="studos_v2", table="profile_experience_attachments",
                params={"select": "storage_path", "id": f"eq.{attachment.id}", "owner_id": f"eq.{user.user_id}", "experience_id": f"eq.{experience_id}", "limit": "1"})
            path_rows = _rows(path_response, code="EXPERIENCE_ATTACHMENT_READ_FAILED")
            if path_rows:
                storage_response = await gateway.delete_experience_object(user_id=user.user_id, access_token=user.access_token,
                    experience_id=experience_id, path=str(path_rows[0]["storage_path"]))
                if storage_response.status_code not in {200, 204, 404}:
                    raise BackendError("EXPERIENCE_STORAGE_CLEANUP_FAILED", "Attached files could not be removed. Experience was not deleted.", 502)
        if attachments.get(experience_id):
            await self._write(gateway, user, method="DELETE", table="profile_experience_attachments",
                params={"experience_id": f"eq.{experience_id}", "owner_id": f"eq.{user.user_id}"})
        deleted = await self._write(gateway, user, method="PATCH", table="profile_experiences",
            params={"id": f"eq.{experience_id}", "user_id": f"eq.{user.user_id}", "removed_at": "is.null"},
            body={"removed_at": datetime.now(timezone.utc).isoformat(), "updated_at": datetime.now(timezone.utc).isoformat()})
        if len(_rows(deleted, code="EXPERIENCE_WRITE_FAILED")) != 1:
            raise BackendError("EXPERIENCE_NOT_FOUND", "Experience was not found.", 404)

    async def request_upload(self, gateway: SupabaseGateway, user: AuthenticatedUser, experience_id: str,
                             payload: ExperienceAttachmentRequest) -> dict[str, str]:
        await self.owns(gateway, user, experience_id)
        self._safe_filename(payload.original_filename)
        if payload.file_size_bytes > STORAGE_BUCKET_LIMIT:
            raise BackendError("EXPERIENCE_FILE_TOO_LARGE", "Files must be 10 MB or smaller.", 413)
        upload_id = str(uuid4())
        response = await gateway.create_experience_upload_url(user_id=user.user_id, access_token=user.access_token,
            experience_id=experience_id, upload_id=upload_id)
        if response.status_code not in {200, 201}:
            raise BackendError("EXPERIENCE_UPLOAD_UNAVAILABLE", "A secure upload could not be prepared. Please retry.", 502)
        try:
            data = response.json()
            token = data.get("token")
            if not token:
                signed = data.get("signedURL") or data.get("url")
                token = signed.split("token=", 1)[1].split("&", 1)[0] if signed and "token=" in signed else None
        except (ValueError, AttributeError):
            token = None
        if not token:
            raise BackendError("EXPERIENCE_UPLOAD_UNAVAILABLE", "A secure upload could not be prepared. Please retry.", 502)
        return {"upload_request_id": upload_id, "token": token, "storage_path": f"{user.user_id}/experiences/{experience_id}/{upload_id}"}

    @staticmethod
    def _actual_mime(data: bytes) -> str | None:
        return next((mime for mime, matches in MIME_SIGNATURES.items() if matches(data[:16])), None)

    @staticmethod
    def _safe_filename(value: str) -> str:
        name = value.replace("\\", "/").split("/")[-1].strip()
        name = re.sub(r"[\x00-\x1f\x7f]", "", name)
        if not name or len(name) > 255:
            raise BackendError("EXPERIENCE_INVALID_FILENAME", "Choose a valid file name up to 255 characters.", 422)
        return name

    async def confirm_upload(self, gateway: SupabaseGateway, user: AuthenticatedUser, experience_id: str,
                             payload: ExperienceAttachmentConfirm) -> ExperienceAttachment:
        await self.owns(gateway, user, experience_id)
        upload_id = str(payload.upload_request_id)
        path = f"{user.user_id}/experiences/{experience_id}/{upload_id}"
        try:
            filename = self._safe_filename(payload.original_filename)
        except BackendError:
            await gateway.delete_experience_object(user_id=user.user_id, access_token=user.access_token, experience_id=experience_id, path=path)
            raise
        existing_response = await gateway.user_request(access_token=user.access_token, method="GET", schema="studos_v2", table="profile_experience_attachments",
            params={"select": ATTACHMENT_FIELDS, "owner_id": f"eq.{user.user_id}", "experience_id": f"eq.{experience_id}", "storage_path": f"eq.{path}", "limit": "1"})
        existing = _rows(existing_response, code="EXPERIENCE_ATTACHMENT_READ_FAILED")
        if existing:
            return self._attachment_map(existing)[experience_id][0]
        storage_response = await gateway.verify_experience_object(user_id=user.user_id, access_token=user.access_token,
            experience_id=experience_id, path=path)
        if storage_response.status_code != 200:
            raise BackendError("EXPERIENCE_UPLOAD_NOT_FOUND", "The uploaded file is unavailable. Retry the upload.", 409)
        content = storage_response.content
        mime = self._actual_mime(content)
        if not content or len(content) > STORAGE_BUCKET_LIMIT or not mime:
            await gateway.delete_experience_object(user_id=user.user_id, access_token=user.access_token, experience_id=experience_id, path=path)
            raise BackendError("EXPERIENCE_INVALID_FILE", "The file content is invalid or exceeds the 10 MB limit.", 422)
        if payload.attachment_kind == "photo" and not mime.startswith("image/"):
            await gateway.delete_experience_object(user_id=user.user_id, access_token=user.access_token, experience_id=experience_id, path=path)
            raise BackendError("EXPERIENCE_INVALID_FILE", "Photo attachments must contain an image.", 422)
        body = {"experience_id": experience_id, "owner_id": user.user_id, "attachment_kind": payload.attachment_kind,
                "storage_path": path, "original_filename": filename,
                "mime_type": mime, "file_size_bytes": len(content)}
        response = await gateway.privileged_request(self._owner_operation(user), method="POST", schema="studos_v2",
            table="profile_experience_attachments", params={"on_conflict": "experience_id,storage_path"}, json_body=body,
            headers={"Prefer": "resolution=ignore-duplicates,return=representation"})
        if response.status_code not in {200, 201, 204}:
            await gateway.delete_experience_object(user_id=user.user_id, access_token=user.access_token, experience_id=experience_id, path=path)
            raise BackendError("EXPERIENCE_ATTACHMENT_WRITE_FAILED", "The attachment could not be linked. The uploaded file was removed.", 502)
        rows = _rows(response, code="EXPERIENCE_ATTACHMENT_WRITE_FAILED")
        if not rows:
            # Idempotent retry after a lost confirmation response.
            existing_response = await gateway.user_request(access_token=user.access_token, method="GET", schema="studos_v2", table="profile_experience_attachments",
                params={"select": ATTACHMENT_FIELDS, "owner_id": f"eq.{user.user_id}", "experience_id": f"eq.{experience_id}", "storage_path": f"eq.{path}", "limit": "1"})
            existing_rows = _rows(existing_response, code="EXPERIENCE_ATTACHMENT_READ_FAILED")
            if existing_rows:
                return self._attachment_map(existing_rows)[experience_id][0]
            raise BackendError("EXPERIENCE_ATTACHMENT_WRITE_FAILED", "The uploaded file could not be linked. Retry confirmation.", 502)
        return self._attachment_map(rows)[experience_id][0]

    async def remove_attachment(self, gateway: SupabaseGateway, user: AuthenticatedUser, experience_id: str, attachment_id: str) -> None:
        await self.owns(gateway, user, experience_id)
        response = await gateway.user_request(access_token=user.access_token, method="GET", schema="studos_v2", table="profile_experience_attachments",
            params={"select": "id,storage_path", "id": f"eq.{attachment_id}", "experience_id": f"eq.{experience_id}", "owner_id": f"eq.{user.user_id}", "limit": "1"})
        rows = _rows(response, code="EXPERIENCE_ATTACHMENT_READ_FAILED")
        if not rows:
            # Idempotent removal lets a client safely retry after a lost response.
            return
        storage = await gateway.delete_experience_object(user_id=user.user_id, access_token=user.access_token, experience_id=experience_id, path=str(rows[0]["storage_path"]))
        if storage.status_code not in {200, 204, 404}:
            raise BackendError("EXPERIENCE_STORAGE_DELETE_FAILED", "The attachment could not be removed. Please retry.", 502)
        await self._write(gateway, user, method="DELETE", table="profile_experience_attachments",
            params={"id": f"eq.{attachment_id}", "experience_id": f"eq.{experience_id}", "owner_id": f"eq.{user.user_id}"})

    async def attachment_url(self, gateway: SupabaseGateway, user: AuthenticatedUser, experience_id: str, attachment_id: str) -> dict[str, str]:
        await self.owns(gateway, user, experience_id)
        response = await gateway.user_request(access_token=user.access_token, method="GET", schema="studos_v2", table="profile_experience_attachments",
            params={"select": "storage_path", "id": f"eq.{attachment_id}", "experience_id": f"eq.{experience_id}", "owner_id": f"eq.{user.user_id}", "limit": "1"})
        rows = _rows(response, code="EXPERIENCE_ATTACHMENT_READ_FAILED")
        if not rows:
            raise BackendError("EXPERIENCE_ATTACHMENT_NOT_FOUND", "Attachment was not found.", 404)
        signed = await gateway.create_experience_download_url(user_id=user.user_id, access_token=user.access_token,
            experience_id=experience_id, path=str(rows[0]["storage_path"]), expires_in=300)
        if signed.status_code not in {200, 201}:
            raise BackendError("EXPERIENCE_DOWNLOAD_UNAVAILABLE", "The certificate could not be opened. Please retry.", 502)
        try:
            url = signed.json().get("signedURL") or signed.json().get("signedUrl")
        except ValueError:
            url = None
        if not url:
            raise BackendError("EXPERIENCE_DOWNLOAD_UNAVAILABLE", "The certificate could not be opened. Please retry.", 502)
        base_url, _ = gateway._require_config()
        return {"signed_url": url if url.startswith("http") else f"{base_url}/storage/v1{url}"}

    async def _owner_attachments(self, gateway: SupabaseGateway, user: AuthenticatedUser, ids: set[str]) -> dict[str, list[ExperienceAttachment]]:
        if not ids:
            return {}
        response = await gateway.user_request(
            access_token=user.access_token, method="GET", schema="studos_v2", table="profile_experience_attachments",
            params={"select": ATTACHMENT_FIELDS, "experience_id": f"in.({','.join(sorted(ids))})", "owner_id": f"eq.{user.user_id}"},
        )
        rows = _rows(response, code="EXPERIENCE_ATTACHMENT_READ_FAILED")
        result = self._attachment_map(rows)
        preview_count = 0
        for row in rows:
            if preview_count >= 20:
                break
            if not str(row.get("mime_type", "")).startswith("image/"):
                continue
            signed = await gateway.create_experience_download_url(user_id=user.user_id, access_token=user.access_token,
                experience_id=str(row.get("experience_id")), path=str(row.get("storage_path")), expires_in=300)
            if signed.status_code not in {200, 201}:
                continue
            try:
                url = signed.json().get("signedURL") or signed.json().get("signedUrl")
            except ValueError:
                url = None
            if url:
                if not url.startswith("http"):
                    base_url, _ = gateway._require_config()
                    url = f"{base_url}/storage/v1{url}"
                attachment_id = str(row.get("id"))
                for attachment in result.get(str(row.get("experience_id")), []):
                    if attachment.id == attachment_id:
                        attachment.preview_url = url
                        preview_count += 1
                        break
        return result

    async def _public_attachments(
        self, gateway: SupabaseGateway, viewer: AuthenticatedUser, owner_id: str, ids: set[str],
    ) -> dict[str, list[ExperienceAttachment]]:
        if not ids:
            return {}
        response = await gateway.public_experience_request(
            viewer_id=viewer.user_id, viewer_token=viewer.access_token, table="profile_experience_attachments",
            params={"select": ATTACHMENT_FIELDS, "experience_id": f"in.({','.join(sorted(ids))})", "owner_id": f"eq.{owner_id}"},
        )
        rows = _rows(response, code="EXPERIENCE_ATTACHMENT_READ_FAILED")
        result = self._attachment_map(rows)
        preview_count = 0
        for row in rows:
            if preview_count >= 20 or not str(row.get("mime_type", "")).startswith("image/"):
                continue
            signed = await gateway.create_public_experience_download_url(
                viewer_id=viewer.user_id, viewer_token=viewer.access_token, owner_id=owner_id,
                experience_id=str(row.get("experience_id")), path=str(row.get("storage_path")), expires_in=300,
            )
            if signed.status_code not in {200, 201}:
                continue
            try:
                url = signed.json().get("signedURL") or signed.json().get("signedUrl")
            except ValueError:
                url = None
            if url:
                if not url.startswith("http"):
                    base_url, _ = gateway._require_config()
                    url = f"{base_url}/storage/v1{url}"
                for attachment in result.get(str(row.get("experience_id")), []):
                    if attachment.id == str(row.get("id")):
                        attachment.preview_url = url
                        preview_count += 1
                        break
        return result

    @staticmethod
    def _attachment_map(rows: list[dict[str, Any]]) -> dict[str, list[ExperienceAttachment]]:
        result: dict[str, list[ExperienceAttachment]] = {}
        for row in rows:
            # Storage paths stay server-only; clients receive metadata and request an authorized URL.
            item = ExperienceAttachment(
                id=str(row.get("id")), attachment_kind=row.get("attachment_kind"),
                original_filename=_text(row.get("original_filename")), mime_type=str(row.get("mime_type")),
                file_size_bytes=int(row.get("file_size_bytes") or 0), created_at=row.get("created_at"),
            )
            result.setdefault(str(row.get("experience_id")), []).append(item)
        return result

    @staticmethod
    def _new_item(row: dict[str, Any], attachments: list[ExperienceAttachment]) -> ExperienceItem:
        return ExperienceItem(
            id=str(row.get("id")), category=row.get("category"), title=str(row.get("title")),
            organization=_text(row.get("organization")), role_title=_text(row.get("role_title")),
            description=_text(row.get("description")), start_date=_date(row.get("start_date")),
            end_date=_date(row.get("end_date")), credential_id=_text(row.get("credential_id")),
            credential_url=_text(row.get("credential_url")), visibility=row.get("visibility", "private"),
            verification_status=row.get("verification_status", "self_reported"), created_at=row.get("created_at"),
            updated_at=row.get("updated_at"), source_work_experience_id=_text(row.get("source_work_experience_id")),
            source_content_id=_text(row.get("source_content_id")), attachments=attachments,
        )

    async def _owner_achievement_items(self, gateway: SupabaseGateway, user: AuthenticatedUser, linked_ids: set[str]) -> list[ExperienceItem]:
        response = await gateway.user_request(
            access_token=user.access_token, method="GET", schema="studos_v2", table="contents",
            params={"select": "id,title,description,visibility,status,created_at,updated_at,deleted_at", "author_id": f"eq.{user.user_id}",
                    "content_type": "eq.achievement", "deleted_at": "is.null", "order": "created_at.desc", "limit": "100"},
        )
        contents = [row for row in _rows(response, code="EXPERIENCE_ACHIEVEMENT_READ_FAILED") if str(row.get("id")) not in linked_ids]
        return await self._achievement_items(gateway, user, None, contents)

    async def _public_achievement_items(self, gateway: SupabaseGateway, viewer: AuthenticatedUser, owner_id: str, linked_ids: set[str]) -> list[ExperienceItem]:
        response = await gateway.public_experience_request(
            viewer_id=viewer.user_id, viewer_token=viewer.access_token, table="contents",
            params={"select": "id,title,description,visibility,status,created_at,updated_at,deleted_at", "author_id": f"eq.{owner_id}",
                    "content_type": "eq.achievement", "visibility": "eq.public", "status": "eq.published",
                    "deleted_at": "is.null", "order": "created_at.desc", "limit": "100"},
        )
        contents = [row for row in _rows(response, code="EXPERIENCE_ACHIEVEMENT_READ_FAILED") if str(row.get("id")) not in linked_ids]
        return await self._achievement_items(gateway, None, viewer, contents)

    async def _achievement_items(self, gateway: SupabaseGateway, owner: AuthenticatedUser | None, viewer: AuthenticatedUser | None, contents: list[dict[str, Any]]) -> list[ExperienceItem]:
        ids = [str(row.get("id")) for row in contents]
        if not ids:
            return []
        params = {"select": "content_id,achievement_type,issuing_organization,achieved_date,credential_url,credential_id", "content_id": f"in.({','.join(ids)})"}
        if owner:
            response = await gateway.user_request(access_token=owner.access_token, method="GET", schema="studos_v2", table="achievement_details", params=params)
        else:
            assert viewer is not None
            response = await gateway.public_experience_request(viewer_id=viewer.user_id, viewer_token=viewer.access_token, table="achievement_details", params=params)
        details = {str(row.get("content_id")): row for row in _rows(response, code="EXPERIENCE_ACHIEVEMENT_READ_FAILED")}
        result = []
        for content in contents:
            detail = details.get(str(content.get("id")), {})
            result.append(ExperienceItem(
                id=f"legacy-achievement:{content['id']}", category="achievement", title=str(content.get("title") or "Achievement"),
                organization=_text(detail.get("issuing_organization")), role_title=_text(detail.get("achievement_type")),
                description=_text(content.get("description")), start_date=_date(detail.get("achieved_date")),
                credential_id=_text(detail.get("credential_id")), credential_url=_text(detail.get("credential_url")),
                visibility="public" if content.get("visibility") == "public" and content.get("status") == "published" else "private",
                created_at=content.get("created_at"), updated_at=content.get("updated_at"), source_content_id=str(content.get("id")),
            ))
        return result
