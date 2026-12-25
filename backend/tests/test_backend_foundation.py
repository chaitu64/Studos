from __future__ import annotations

import asyncio
import base64
import json
import tempfile
import time
import unittest
from unittest.mock import patch
from pathlib import Path
from typing import Any

import fitz
import httpx
from fastapi.testclient import TestClient

from backend.app.core.config import Settings
from backend.app.integrations.supabase import AuthorizedPrivilegedOperation, PrivilegedPurpose, SupabaseGateway
from backend.app.main import create_app
from backend.resource_service import get_resource
import backend.resource_service as resource_service

USER_ID = "25e5b306-b234-4a7a-a87a-f33734bd1234"
OTHER_USER_ID = "5fcebd5a-45f6-4bd9-848b-221fa8d569ef"
TOKEN_SECRET = "this-is-a-test-signature-only"
ALLOWED_ORIGIN = "https://app.studos.test"


def jwt_token(*, user_id: str = USER_ID, issuer: str = "https://project.supabase.test/auth/v1", audience: Any = "authenticated", exp: int | None = None) -> str:
    encode = lambda value: base64.urlsafe_b64encode(json.dumps(value).encode()).rstrip(b"=").decode()
    claims = {"sub": user_id, "iss": issuer, "aud": audience, "exp": exp or int(time.time()) + 300}
    # Mock Auth accepts only the known token below. The test server validates the
    # signature; local claim checks are still exercised independently.
    return f"{encode({'alg': 'HS256', 'typ': 'JWT'})}.{encode(claims)}.{TOKEN_SECRET}"


class BackendFoundationTests(unittest.TestCase):
    def setUp(self) -> None:
        self.valid_token = jwt_token()
        self.requests: list[httpx.Request] = []
        self.settings = Settings(
            environment="test",
            supabase_url="https://project.supabase.test",
            supabase_publishable_key="publishable-test-key",
            supabase_service_role_key="service-role-test-secret",
            allowed_origins=(ALLOWED_ORIGIN,),
            allowed_origin_regex=r"^https?://(?:localhost|127\.0\.0\.1)(?::[0-9]{1,5})?$",
            allowed_hosts=("testserver",),
            public_api_base_url="https://api.studos.test",
        )
        self.temp_dir = tempfile.TemporaryDirectory()
        self.original_storage = resource_service.STORAGE_DIR
        self.original_index = resource_service.INDEX_PATH
        resource_service.STORAGE_DIR = Path(self.temp_dir.name) / "resources"
        resource_service.INDEX_PATH = resource_service.STORAGE_DIR / "resources.json"

        def handler(request: httpx.Request) -> httpx.Response:
            self.requests.append(request)
            if request.url.host == "api.github.com":
                if request.url.path == "/rate_limit":
                    return httpx.Response(200, json={"resources": {"core": {"remaining": 1000, "limit": 5000}}})
                if request.url.path == "/users/octocat":
                    return httpx.Response(200, json={"id": 583231, "login": "octocat", "name": "The Octocat", "public_repos": 0, "followers": 1, "following": 1, "created_at": "2011-01-25T18:44:36Z", "html_url": "https://github.com/octocat"})
                if request.url.path in {"/users/octocat/repos", "/users/octocat/events/public"}:
                    return httpx.Response(200, json=[])
                return httpx.Response(404, json={"message": "not found"})
            if request.url.path == "/auth/v1/user":
                token = request.headers.get("authorization", "").removeprefix("Bearer ")
                parts = token.split(".")
                if len(parts) != 3 or parts[2] != TOKEN_SECRET:
                    return httpx.Response(401, json={"message": "invalid token"})
                try:
                    claims = json.loads(base64.urlsafe_b64decode(parts[1] + "=" * (-len(parts[1]) % 4)))
                except (ValueError, json.JSONDecodeError):
                    return httpx.Response(401, json={"message": "invalid token"})
                if claims.get("sub") != USER_ID:
                    return httpx.Response(401, json={"message": "invalid token"})
                return httpx.Response(200, json={"id": USER_ID, "email": "test-user@example.invalid"})
            if request.url.path == "/rest/v1/":
                return httpx.Response(200, json={"openapi": "3.0.0"})
            if request.url.path == "/rest/v1/owner_cache":
                return httpx.Response(200, json=[])
            if request.url.path == "/rest/v1/profiles":
                target = request.url.params.get("auth_user_id", "eq.").removeprefix("eq.")
                return httpx.Response(200, json=[{"auth_user_id": target, "github_url": "https://github.com/octocat", "college": "Sample University"}])
            if request.url.path == "/rest/v1/github_portfolio_cache":
                return httpx.Response(200, json=[])
            if request.url.path in {"/rest/v1/profile_portfolio_details", "/rest/v1/profile_portfolio_projects"}:
                return httpx.Response(200, json=[])
            if request.url.path == "/rest/v1/user_blocks":
                return httpx.Response(200, json=[])
            return httpx.Response(404, json={"message": "not found"})

        self.transport = httpx.MockTransport(handler)
        self.app = create_app(self.settings, transport=self.transport)
        self.client = TestClient(self.app)
        self.client.__enter__()

    def tearDown(self) -> None:
        self.client.__exit__(None, None, None)
        resource_service.STORAGE_DIR = self.original_storage
        resource_service.INDEX_PATH = self.original_index
        self.temp_dir.cleanup()

    def test_liveness_and_readiness(self) -> None:
        health = self.client.get("/api/v1/health")
        self.assertEqual(health.status_code, 200)
        self.assertEqual(health.json()["data"]["status"], "healthy")
        self.assertEqual(health.headers["x-request-id"], health.json()["meta"]["request_id"])
        ready = self.client.get("/api/v1/ready")
        self.assertEqual(ready.status_code, 200)
        self.assertTrue(ready.json()["data"]["ready"])
        self.assertTrue(any(request.url.path == "/rest/v1/" for request in self.requests))

    def test_production_configuration_requires_explicit_secure_origins_and_hosts(self) -> None:
        with patch.dict("os.environ", {"ENVIRONMENT": "production"}, clear=True):
            with self.assertRaisesRegex(ValueError, "Production requires SUPABASE_URL"):
                Settings.from_env()
        secure = {
            "ENVIRONMENT": "production",
            "SUPABASE_URL": "https://project.supabase.test",
            "SUPABASE_PUBLISHABLE_KEY": "publishable-test-key",
            "ALLOWED_ORIGINS": "https://app.studos.test",
            "ALLOWED_HOSTS": "api.studos.test",
        }
        with patch.dict("os.environ", secure, clear=True):
            production_settings = Settings.from_env()
            self.assertEqual(production_settings.environment, "production")
            self.assertIsNone(production_settings.allowed_origin_regex)
        with patch.dict("os.environ", {**secure, "GITHUB_ANALYTICS_WRITES_ENABLED": "true"}, clear=True):
            self.assertFalse(Settings.from_env().github_analytics_writes_enabled)
        with patch.dict("os.environ", {**secure, "ALLOWED_ORIGINS": "http://app.studos.test"}, clear=True):
            with self.assertRaisesRegex(ValueError, "ALLOWED_ORIGINS must use HTTPS"):
                Settings.from_env()
        with patch.dict("os.environ", {"ENVIRONMENT": "development"}, clear=True):
            self.assertIsNotNone(Settings.from_env().allowed_origin_regex)

    def test_authenticated_identity_and_client_user_id_spoofing(self) -> None:
        response = self.client.get("/api/v1/auth/me?user_id=" + OTHER_USER_ID, headers={"Authorization": f"Bearer {self.valid_token}"})
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["data"]["user_id"], USER_ID)

    def test_portfolio_reads_derive_owner_from_verified_session_and_fail_closed_without_auth(self) -> None:
        self.assertEqual(self.client.get("/api/v1/portfolio").status_code, 401)
        response = self.client.get(
            f"/api/v1/portfolio?user_id={OTHER_USER_ID}",
            headers={"Authorization": f"Bearer {self.valid_token}"},
        )
        self.assertEqual(response.status_code, 200, response.text)
        self.assertIsNone(response.json()["data"]["details"])
        self.assertEqual(response.json()["data"]["projects"], [])
        reads = [request for request in self.requests if request.url.path in {"/rest/v1/profile_portfolio_details", "/rest/v1/profile_portfolio_projects"}]
        self.assertEqual(len(reads), 2)
        self.assertTrue(all(request.url.params["user_id"] == f"eq.{USER_ID}" for request in reads))

    def test_portfolio_details_mutation_requires_auth_and_saves_for_owner(self) -> None:
        self.assertEqual(self.client.patch("/api/v1/portfolio/details", json={"background": "Test"}).status_code, 401)
        response = self.client.patch(
            "/api/v1/portfolio/details",
            json={"background": "Test"},
            headers={"Authorization": f"Bearer {self.valid_token}"},
        )
        self.assertEqual(response.status_code, 200, response.text)
        self.assertEqual(response.json()["data"], {"saved": True})
        writes = [request for request in self.requests if request.url.path == "/rest/v1/profile_portfolio_details" and request.method == "POST"]
        self.assertEqual(len(writes), 1)
        self.assertEqual(writes[0].headers["authorization"], "Bearer service-role-test-secret")
        self.assertEqual(json.loads(writes[0].content), {"background": "Test", "user_id": USER_ID})

    def test_portfolio_background_save_accepts_short_and_long_text_and_strengths_array(self) -> None:
        headers = {"Authorization": f"Bearer {self.valid_token}"}
        descriptions = ["Short background.", "Long background. " * 400]
        for description in descriptions:
            response = self.client.patch(
                "/api/v1/portfolio/details",
                json={
                    "background": description,
                    "strengths": ["Research", "Writing"],
                    "career_goals": description,
                },
                headers=headers,
            )
            self.assertEqual(response.status_code, 200, response.text)

        writes = [request for request in self.requests if request.url.path == "/rest/v1/profile_portfolio_details" and request.method == "POST"]
        self.assertEqual(len(writes), 2)
        for request, description in zip(writes, descriptions):
            self.assertEqual(request.url.params["on_conflict"], "user_id")
            self.assertIn("resolution=merge-duplicates", request.headers["prefer"])
            body = json.loads(request.content)
            self.assertEqual(body["user_id"], USER_ID)
            self.assertEqual(body["background"], description)
            self.assertEqual(body["career_goals"], description)
            self.assertEqual(body["strengths"], ["Research", "Writing"])
            self.assertNotIn("cgpa", body)
            self.assertNotIn("education_notes", body)

    def test_github_read_is_owner_scoped_and_writes_stay_disabled_by_default(self) -> None:
        missing = self.client.get("/api/v1/github/analytics")
        self.assertEqual(missing.status_code, 401)
        headers = {"Authorization": f"Bearer {self.valid_token}"}
        own = self.client.get("/api/v1/github/analytics", headers=headers)
        self.assertEqual(own.status_code, 200, own.text)
        self.assertEqual(own.json()["data"]["cache_state"], "not_synced")
        self.assertFalse(own.json()["data"]["write_actions_enabled"])
        refresh = self.client.post("/api/v1/github/analytics/refresh", headers=headers)
        self.assertEqual(refresh.status_code, 503)
        self.assertEqual(refresh.json()["error"]["code"], "GITHUB_REFRESH_DISABLED")
        self.assertFalse(any(request.url.host == "api.github.com" for request in self.requests))

    def test_public_github_analytics_fails_closed_without_profile_visibility_contract(self) -> None:
        response = self.client.get(
            f"/api/v1/profiles/{OTHER_USER_ID}/github/analytics",
            headers={"Authorization": f"Bearer {self.valid_token}"},
        )
        self.assertEqual(response.status_code, 404)
        self.assertEqual(response.json()["error"]["code"], "PROFILE_NOT_AVAILABLE")
        block_request = next(request for request in self.requests if request.url.path == "/rest/v1/user_blocks")
        self.assertEqual(block_request.headers["accept-profile"], "studos_v2")
        self.assertEqual(block_request.headers["apikey"], "service-role-test-secret")
        block_filter = block_request.url.params["or"]
        self.assertIn(f"blocker_id.eq.{USER_ID},blocked_id.eq.{OTHER_USER_ID}", block_filter)
        self.assertIn(f"blocker_id.eq.{OTHER_USER_ID},blocked_id.eq.{USER_ID}", block_filter)
        self.assertFalse(any(request.url.path == "/rest/v1/github_portfolio_cache" and request.method == "GET" for request in self.requests))

    def test_missing_and_invalid_authentication_are_rejected(self) -> None:
        missing = self.client.get("/api/v1/auth/me")
        invalid = self.client.get("/api/v1/auth/me", headers={"Authorization": "Bearer malformed"})
        self.assertEqual(missing.status_code, 401)
        self.assertEqual(invalid.status_code, 401)
        self.assertEqual(missing.json()["error"]["code"], "AUTH_REQUIRED")

    def test_github_analysis_requires_an_authenticated_owner(self) -> None:
        response = self.client.post("/api/v1/github/analyze")
        self.assertEqual(response.status_code, 401)
        self.assertEqual(response.json()["error"]["code"], "AUTH_REQUIRED")

    def test_expired_wrong_issuer_and_wrong_audience_tokens_are_rejected(self) -> None:
        tokens = [
            jwt_token(exp=int(time.time()) - 10),
            jwt_token(issuer="https://attacker.invalid/auth/v1"),
            jwt_token(audience="public"),
        ]
        # The fake Auth transport accepts their test signature, allowing this
        # API layer to independently enforce issuer, audience, and expiry.
        for token in tokens:
            response = self.client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {token}"})
            self.assertEqual(response.status_code, 401)

    def test_cors_allows_configured_origin_and_rejects_other_origin(self) -> None:
        allowed = self.client.options("/api/v1/health", headers={"Origin": ALLOWED_ORIGIN, "Access-Control-Request-Method": "GET"})
        rejected = self.client.options("/api/v1/health", headers={"Origin": "https://evil.example", "Access-Control-Request-Method": "GET"})
        self.assertEqual(allowed.status_code, 200)
        self.assertEqual(allowed.headers.get("access-control-allow-origin"), ALLOWED_ORIGIN)
        self.assertEqual(rejected.status_code, 400)
        self.assertIsNone(rejected.headers.get("access-control-allow-origin"))

    def test_loopback_expo_preflight_allows_authorization_and_post(self) -> None:
        origin = "http://127.0.0.1:8082"
        response = self.client.options("/api/v1/github/analyze", headers={
            "Origin": origin,
            "Access-Control-Request-Method": "POST",
            "Access-Control-Request-Headers": "authorization,content-type",
        })
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.headers.get("access-control-allow-origin"), origin)
        self.assertIn("POST", response.headers.get("access-control-allow-methods", ""))
        self.assertIn("authorization", response.headers.get("access-control-allow-headers", "").lower())
        self.assertIn("content-type", response.headers.get("access-control-allow-headers", "").lower())

    def test_authenticated_analyze_request_passes_cors_auth_and_github_collection(self) -> None:
        origin = "http://localhost:8082"
        response = self.client.post("/api/v1/github/analyze", headers={
            "Origin": origin, "Authorization": f"Bearer {self.valid_token}",
        })
        self.assertEqual(response.status_code, 200, response.text)
        self.assertEqual(response.headers.get("access-control-allow-origin"), origin)
        analytics = response.json()["data"]["analytics"]
        self.assertEqual(analytics["schema_version"], 2)
        self.assertEqual(analytics["profile"]["username"], "octocat")
        self.assertTrue(any(request.url.host == "api.github.com" and request.url.path == "/users/octocat" for request in self.requests))
        self.assertTrue(any(request.url.path == "/auth/v1/user" and request.headers.get("authorization") == f"Bearer {self.valid_token}" for request in self.requests))

    def test_authenticated_database_reads_use_the_user_token(self) -> None:
        response = self.client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {self.valid_token}"})
        self.assertEqual(response.status_code, 200)
        gateway = self.app.state.supabase
        db_response = asyncio.run(gateway.user_request(
            access_token=self.valid_token, method="GET", schema="studos_v2", table="owner_cache", params={"select": "user_id"}
        ))
        self.assertEqual(db_response.status_code, 200)
        db_request = next(request for request in reversed(self.requests) if request.url.path == "/rest/v1/owner_cache")
        self.assertEqual(db_request.headers["authorization"], f"Bearer {self.valid_token}")
        self.assertEqual(db_request.headers["apikey"], "publishable-test-key")
        self.assertEqual(db_request.headers["accept-profile"], "studos_v2")

    def test_privileged_access_requires_matching_owner_and_keeps_key_server_side(self) -> None:
        with self.assertRaises(PermissionError):
            AuthorizedPrivilegedOperation.owner_scoped(
                actor_user_id=USER_ID, target_user_id=OTHER_USER_ID,
                purpose=PrivilegedPurpose.GITHUB_CACHE_REFRESH, access_token=self.valid_token,
            )
        operation = AuthorizedPrivilegedOperation.owner_scoped(
            actor_user_id=USER_ID, target_user_id=USER_ID,
            purpose=PrivilegedPurpose.GITHUB_CACHE_REFRESH, access_token=self.valid_token,
        )
        response = asyncio.run(self.app.state.supabase.privileged_request(
            operation, method="GET", schema="studos_v2", table="owner_cache", params={"select": "user_id"}
        ))
        self.assertEqual(response.status_code, 200)
        request = next(request for request in reversed(self.requests) if request.url.path == "/rest/v1/owner_cache")
        self.assertEqual(request.headers["apikey"], "service-role-test-secret")
        self.assertNotIn("service-role-test-secret", response.text)
        self.assertNotIn("service-role-test-secret", self.client.get("/api/v1/health").text)
        forged = AuthorizedPrivilegedOperation(
            actor_user_id=USER_ID, target_user_id=USER_ID,
            purpose=PrivilegedPurpose.GITHUB_CACHE_REFRESH, access_token=jwt_token(user_id=OTHER_USER_ID),
        )
        with self.assertRaises(PermissionError):
            asyncio.run(self.app.state.supabase.privileged_request(
                forged, method="GET", schema="studos_v2", table="owner_cache"
            ))
        with self.assertRaises(ValueError):
            asyncio.run(self.app.state.supabase.user_request(
                access_token=self.valid_token, method="GET", schema="studos_v2", table="owner_cache",
                headers={"Authorization": "Bearer attacker"},
            ))

    def test_supabase_timeout_is_bounded_and_mapped_to_gateway_timeout(self) -> None:
        timeout_transport = httpx.MockTransport(lambda request: (_ for _ in ()).throw(httpx.ReadTimeout("late", request=request)))
        async def run() -> None:
            async with httpx.AsyncClient(timeout=httpx.Timeout(1), transport=timeout_transport) as client:
                gateway = SupabaseGateway(self.settings, client)
                with self.assertRaises(Exception) as raised:
                    await gateway.current_user(self.valid_token)
                self.assertEqual(getattr(raised.exception, "status_code", None), 504)
        asyncio.run(run())

    def test_legacy_pdf_health_list_upload_and_file_contract(self) -> None:
        self.assertEqual(self.client.get("/health").json(), {"status": "healthy", "service": "studos-resource-api"})
        self.assertEqual(self.client.get("/api/resources").json(), {"items": []})
        document = fitz.open()
        document.new_page()
        pdf = document.tobytes()
        document.close()
        response = self.client.post(
            "/api/resources",
            data={"title": "Contract PDF", "subject": "Testing"},
            files={"pdf": ("contract.pdf", pdf, "application/pdf")},
        )
        self.assertEqual(response.status_code, 202, response.text)
        resource = response.json()
        self.assertEqual(resource["title"], "Contract PDF")
        original = self.client.get(f"/api/resources/{resource['id']}/original")
        self.assertEqual(original.status_code, 200)
        self.assertTrue(original.content.startswith(b"%PDF-"))
        for _ in range(30):
            current = get_resource(resource["id"])
            if current and current.get("thumbnailStatus") == "completed":
                break
            time.sleep(0.05)
        thumbnail = self.client.get(f"/api/resources/{resource['id']}/thumbnail")
        self.assertEqual(thumbnail.status_code, 200)
        self.assertEqual(thumbnail.headers["content-type"], "image/png")

    def test_pdf_rejects_non_multipart_and_invalid_pdf(self) -> None:
        self.assertEqual(self.client.post("/api/resources", json={}).status_code, 415)
        too_large = self.client.post(
            "/api/resources", content=b"", headers={
                "Content-Type": "multipart/form-data; boundary=test",
                "Content-Length": str(self.settings.max_upload_bytes + 1024 * 1024 + 1),
            },
        )
        self.assertEqual(too_large.status_code, 413)
        response = self.client.post("/api/resources", files={"pdf": ("fake.pdf", b"not a PDF", "application/pdf")})
        self.assertEqual(response.status_code, 400)
        self.assertIn("error", response.json())

    def test_retired_opportunities_endpoint_is_not_reintroduced(self) -> None:
        self.assertEqual(self.client.get("/api/v1/opportunities").status_code, 404)


if __name__ == "__main__":
    unittest.main()
