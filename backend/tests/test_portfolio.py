from __future__ import annotations

import unittest
from types import SimpleNamespace

from backend.app.modules.portfolio.service import PortfolioService
from backend.app.modules.portfolio.schemas import PortfolioDetailsUpdate
from backend.app.modules.profile.service import AuthenticatedUser


OWNER = "5fcebd5a-45f6-4bd9-848b-221fa8d569ef"


class Response:
    status_code = 200

    def __init__(self, rows):
        self.rows = rows

    def json(self):
        return self.rows


class Gateway:
    def __init__(self):
        self.requests = []

    async def user_request(self, **kwargs):
        self.requests.append(kwargs)
        if kwargs["table"] == "profile_portfolio_details":
            return Response([{"user_id": OWNER, "cgpa": 8.1, "cgpa_public": False}])
        return Response([{"id": str(index), "user_id": OWNER, "position": index} for index in range(4)])


class PortfolioServiceTests(unittest.IsolatedAsyncioTestCase):
    async def test_details_upsert_surfaces_supabase_error_message(self):
        class FailedGateway(Gateway):
            async def privileged_request(self, operation, **kwargs):
                self.requests.append({"operation": operation, **kwargs})
                return ResponseError()

        gateway = FailedGateway()
        with self.assertRaisesRegex(Exception, "row level security denied"):
            await PortfolioService().update_details(
                gateway,
                AuthenticatedUser(OWNER, "verified-token"),
                PortfolioDetailsUpdate(background="A short background", strengths=["Research"]),
            )

    async def test_owner_reads_use_verified_identity_and_are_capped(self):
        gateway = Gateway()
        result = await PortfolioService().read_owner(gateway, AuthenticatedUser(OWNER, "verified-token"))

        self.assertEqual(result.details["cgpa_public"], False)
        self.assertEqual(len(result.projects), 3)
        self.assertEqual([request["params"]["user_id"] for request in gateway.requests], [f"eq.{OWNER}", f"eq.{OWNER}"])
        self.assertTrue(all(request["access_token"] == "verified-token" for request in gateway.requests))
        self.assertTrue(all(request["method"] == "GET" for request in gateway.requests))
        self.assertEqual(gateway.requests[1]["params"]["limit"], "3")

    async def test_upstream_policy_denial_fails_closed(self):
        class DeniedGateway(Gateway):
            async def user_request(self, **kwargs):
                return ResponseError()

        with self.assertRaisesRegex(Exception, "temporarily unavailable"):
            await PortfolioService().read_owner(DeniedGateway(), AuthenticatedUser(OWNER, "verified-token"))


class ResponseError:
    status_code = 403

    def json(self):
        return {"message": "row level security denied"}


if __name__ == "__main__":
    unittest.main()
