from __future__ import annotations

from uuid import UUID

from fastapi import APIRouter, Depends, Request

from backend.app.api.schemas import ApiResponse, Meta
from backend.app.integrations.supabase import SupabaseGateway
from backend.app.modules.github.schemas import CachedAnalytics, PublicAnalytics, PublishRequest
from backend.app.modules.github.service import GitHubAnalyticsService
from backend.app.modules.profile.security import authenticated_user
from backend.app.modules.profile.service import AuthenticatedUser
from backend.app.api.dependencies import get_supabase_gateway

router = APIRouter(tags=["GitHub analytics"])


def _service(request: Request) -> GitHubAnalyticsService:
    return request.app.state.github_analytics


@router.get("/github/analytics", response_model=ApiResponse[CachedAnalytics])
async def own_github_analytics(
    request: Request,
    user: AuthenticatedUser = Depends(authenticated_user),
    gateway: SupabaseGateway = Depends(get_supabase_gateway),
) -> ApiResponse[CachedAnalytics]:
    data = await _service(request).owner_analytics(user, gateway)
    return ApiResponse(data=data, meta=Meta(request_id=request.state.request_id))


@router.post("/github/analytics/refresh", response_model=ApiResponse[CachedAnalytics])
async def refresh_own_github_analytics(
    request: Request,
    user: AuthenticatedUser = Depends(authenticated_user),
    gateway: SupabaseGateway = Depends(get_supabase_gateway),
) -> ApiResponse[CachedAnalytics]:
    data = await _service(request).refresh(user, gateway, request.app.state.http_client)
    return ApiResponse(data=data, meta=Meta(request_id=request.state.request_id))


@router.post("/github/analyze", response_model=ApiResponse[CachedAnalytics])
async def analyze_own_github_profile(
    request: Request,
    user: AuthenticatedUser = Depends(authenticated_user),
    gateway: SupabaseGateway = Depends(get_supabase_gateway),
) -> ApiResponse[CachedAnalytics]:
    data = await _service(request).analyze(user, gateway, request.app.state.http_client)
    return ApiResponse(data=data, meta=Meta(request_id=request.state.request_id))


@router.put("/github/analytics/publication", response_model=ApiResponse[CachedAnalytics])
async def set_github_analytics_publication(
    request: Request,
    body: PublishRequest,
    user: AuthenticatedUser = Depends(authenticated_user),
    gateway: SupabaseGateway = Depends(get_supabase_gateway),
) -> ApiResponse[CachedAnalytics]:
    data = await _service(request).set_publication(user, gateway, body.published)
    return ApiResponse(data=data, meta=Meta(request_id=request.state.request_id))


@router.delete("/github/analytics", response_model=ApiResponse[dict[str, bool]])
async def disconnect_github_analytics(
    request: Request,
    user: AuthenticatedUser = Depends(authenticated_user),
    gateway: SupabaseGateway = Depends(get_supabase_gateway),
) -> ApiResponse[dict[str, bool]]:
    data = await _service(request).disconnect(user, gateway)
    return ApiResponse(data=data, meta=Meta(request_id=request.state.request_id))


@router.get("/profiles/{profile_user_id}/github/analytics", response_model=ApiResponse[PublicAnalytics])
async def public_github_analytics(
    request: Request,
    profile_user_id: UUID,
    user: AuthenticatedUser = Depends(authenticated_user),
    gateway: SupabaseGateway = Depends(get_supabase_gateway),
) -> ApiResponse[PublicAnalytics]:
    data = await _service(request).public_analytics(user, str(profile_user_id), gateway)
    return ApiResponse(data=data, meta=Meta(request_id=request.state.request_id))
