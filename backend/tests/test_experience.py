from __future__ import annotations

import unittest
from datetime import date
from uuid import UUID

from pydantic import ValidationError

from backend.app.core.exceptions import BackendError
from backend.app.core.config import Settings
from backend.app.integrations.supabase import AuthorizedPrivilegedOperation, PrivilegedPurpose, SupabaseGateway
from backend.app.modules.experience.schemas import ExperienceAttachmentRequest, ExperienceCreate, ExperienceUpdate
from backend.app.modules.experience.service import ExperienceService
from backend.app.modules.experience.repository import ExperienceRepository
from backend.app.modules.profile.service import AuthenticatedUser


OWNER = "5fcebd5a-45f6-4bd9-848b-221fa8d569ef"


class ExperienceContractTests(unittest.TestCase):
    def test_create_rejects_client_identity_and_verified_status(self):
        with self.assertRaises(ValidationError):
            ExperienceCreate(category="internship", title="Placement", user_id=OWNER)
        with self.assertRaises(ValidationError):
            ExperienceCreate(category="internship", title="Placement", verification_status="verified")
        with self.assertRaises(ValidationError):
            ExperienceCreate(category="internship", title="   ")
        with self.assertRaises(ValidationError):
            ExperienceCreate(category="certification", title="Certificate", credential_url="http://example.com/cert")

    def test_update_rejects_reversed_dates(self):
        with self.assertRaises(ValidationError):
            ExperienceUpdate(start_date=date(2026, 8, 1), end_date=date(2026, 7, 1))

    def test_attachment_type_and_size_are_bounded(self):
        with self.assertRaises(ValidationError):
            ExperienceAttachmentRequest(attachment_kind="certificate", original_filename="x.exe", mime_type="application/x-msdownload", file_size_bytes=20)
        with self.assertRaises(ValidationError):
            ExperienceAttachmentRequest(attachment_kind="certificate", original_filename="x.pdf", mime_type="application/pdf", file_size_bytes=10 * 1024 * 1024 + 1)
        with self.assertRaises(ValidationError):
            ExperienceAttachmentRequest(attachment_kind="photo", original_filename="x.pdf", mime_type="application/pdf", file_size_bytes=20)

    def test_file_content_signatures_and_owner_path_are_checked(self):
        self.assertEqual(ExperienceRepository._actual_mime(b"%PDF-1.7"), "application/pdf")
        self.assertEqual(ExperienceRepository._actual_mime(b"\\x89PNG\\r\\n\\x1a\\n"), None)
        self.assertEqual(ExperienceRepository._actual_mime(bytes.fromhex("89504e470d0a1a0a")), "image/png")
        with self.assertRaises(ValueError):
            SupabaseGateway._experience_storage_path(OWNER, str(UUID(OWNER)), f"{OWNER}/experiences/{OWNER}/../private")


class DisabledPersistenceTests(unittest.IsolatedAsyncioTestCase):
    async def test_create_update_and_delete_fail_closed(self):
        service = ExperienceService(Settings(experience_persistence_enabled=False))
        user = AuthenticatedUser(OWNER, "verified-token")
        with self.assertRaises(BackendError) as create_error:
            await service.create(None, user, ExperienceCreate(category="internship", title="Placement"))
        self.assertEqual(create_error.exception.code, "EXPERIENCE_PERSISTENCE_DISABLED")
        with self.assertRaises(BackendError) as update_error:
            await service.update(None, user, UUID(OWNER), ExperienceUpdate(title="Changed"))
        self.assertEqual(update_error.exception.code, "EXPERIENCE_PERSISTENCE_DISABLED")
        with self.assertRaises(BackendError) as delete_error:
            await service.delete(None, user, UUID(OWNER))
        self.assertEqual(delete_error.exception.code, "EXPERIENCE_PERSISTENCE_DISABLED")

    async def test_upload_request_fails_closed(self):
        service = ExperienceService(Settings(experience_persistence_enabled=False))
        user = AuthenticatedUser(OWNER, "verified-token")
        payload = ExperienceAttachmentRequest(attachment_kind="certificate", original_filename="certificate.pdf", mime_type="application/pdf", file_size_bytes=100)
        with self.assertRaises(BackendError) as context:
            await service.request_upload(None, user, UUID(OWNER), payload)
        self.assertEqual(context.exception.code, "EXPERIENCE_PERSISTENCE_DISABLED")


class PrivilegedWriteAuthorizationTests(unittest.IsolatedAsyncioTestCase):
    async def test_experience_writes_require_matching_owner_filters_and_self_reported_status(self):
        settings = Settings(supabase_url="https://example.supabase.co", supabase_publishable_key="publishable", supabase_service_role_key="secret")
        gateway = SupabaseGateway(settings, None)
        operation = AuthorizedPrivilegedOperation.owner_scoped(actor_user_id=OWNER, target_user_id=OWNER,
            purpose=PrivilegedPurpose.EXPERIENCE_OWNER_WRITE, access_token="verified-token")
        with self.assertRaises(PermissionError):
            await gateway.privileged_request(operation, method="PATCH", schema="studos_v2", table="profile_experiences",
                params={"id": f"eq.{OWNER}", "user_id": "eq.aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"}, json_body={"title": "Other owner"})
        with self.assertRaises(PermissionError):
            await gateway.privileged_request(operation, method="POST", schema="studos_v2", table="profile_experiences",
                params={}, json_body={"user_id": OWNER, "title": "Verified", "verification_status": "verified"})
        with self.assertRaises(PermissionError):
            await gateway.privileged_request(operation, method="DELETE", schema="public", table="profile_experiences",
                params={"user_id": f"eq.{OWNER}"})


if __name__ == "__main__":
    unittest.main()
