from __future__ import annotations

import base64
import json
import time
from typing import Any
from uuid import UUID

from fastapi import Depends
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from backend.app.api.dependencies import get_settings, get_supabase_gateway
from backend.app.core.config import Settings
from backend.app.core.exceptions import BackendError, SupabaseNotConfigured
from backend.app.integrations.supabase import SupabaseGateway
from backend.app.modules.profile.service import AuthenticatedUser

bearer = HTTPBearer(auto_error=False)


def _claims_from_verified_jwt(token: str) -> dict[str, Any] | None:
    """Decode claims only after Supabase Auth has verified the token signature."""
    try:
        parts = token.split(".")
        if len(parts) != 3:
            return None
        segment = parts[1] + "=" * (-len(parts[1]) % 4)
        value = json.loads(base64.urlsafe_b64decode(segment.encode("ascii")))
        return value if isinstance(value, dict) else None
    except (ValueError, UnicodeError, json.JSONDecodeError):
        return None


async def authenticated_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer),
    settings: Settings = Depends(get_settings),
    supabase: SupabaseGateway = Depends(get_supabase_gateway),
) -> AuthenticatedUser:
    if credentials is None or credentials.scheme.lower() != "bearer" or not credentials.credentials:
        raise BackendError("AUTH_REQUIRED", "A valid Supabase access token is required.", 401)
    if not settings.supabase_configured:
        raise SupabaseNotConfigured()

    token = credentials.credentials
    verified_user = await supabase.current_user(token)
    claims = _claims_from_verified_jwt(token)
    verified_id = verified_user.get("id") if verified_user else None
    try:
        user_id = str(UUID(str(verified_id)))
    except (ValueError, TypeError, AttributeError):
        raise BackendError("INVALID_TOKEN", "The Supabase access token is invalid.", 401) from None

    issuer = settings.supabase_auth_issuer
    audience = claims.get("aud") if claims else None
    audiences = audience if isinstance(audience, list) else [audience]
    expires_at = claims.get("exp") if claims else None
    subject = claims.get("sub") if claims else None
    try:
        not_expired = isinstance(expires_at, (int, float)) and float(expires_at) > time.time()
    except (TypeError, ValueError):
        not_expired = False
    if (
        not claims
        or claims.get("iss") != issuer
        or "authenticated" not in audiences
        or not not_expired
        or subject != user_id
    ):
        raise BackendError("INVALID_TOKEN", "The Supabase access token is invalid or expired.", 401)
    return AuthenticatedUser(user_id=user_id, access_token=token)
