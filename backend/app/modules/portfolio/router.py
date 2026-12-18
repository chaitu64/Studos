from __future__ import annotations

from uuid import UUID

from fastapi import APIRouter, Depends, Request

from backend.app.api.dependencies import get_supabase_gateway
from backend.app.api.schemas import ApiResponse, Meta
from backend.app.integrations.supabase import SupabaseGateway
from backend.app.modules.portfolio.schemas import FeaturedProjectOrder, FeaturedProjectWrite, PortfolioData, PortfolioDetailsUpdate
from backend.app.modules.portfolio.service import PortfolioService
from backend.app.modules.profile.security import authenticated_user
from backend.app.modules.profile.service import AuthenticatedUser

router = APIRouter(prefix="/portfolio", tags=["Student portfolio"])


@router.get("", response_model=ApiResponse[PortfolioData])
async def read_owner_portfolio(
    request: Request,
    user: AuthenticatedUser = Depends(authenticated_user),
    gateway: SupabaseGateway = Depends(get_supabase_gateway),
) -> ApiResponse[PortfolioData]:
    service: PortfolioService = request.app.state.portfolio
    data = await service.read_owner(gateway, user)
    return ApiResponse(data=data, meta=Meta(request_id=request.state.request_id))


@router.patch("/details", response_model=ApiResponse[dict[str, bool]])
async def update_portfolio_details(
    payload: PortfolioDetailsUpdate,
    request: Request,
    user: AuthenticatedUser = Depends(authenticated_user),
    gateway: SupabaseGateway = Depends(get_supabase_gateway),
) -> ApiResponse[dict[str, bool]]:
    await request.app.state.portfolio.update_details(gateway, user, payload)
    return ApiResponse(data={"saved": True}, meta=Meta(request_id=request.state.request_id))


@router.post("/projects", response_model=ApiResponse[dict[str, bool]])
async def create_featured_project(
    payload: FeaturedProjectWrite,
    request: Request,
    user: AuthenticatedUser = Depends(authenticated_user),
    gateway: SupabaseGateway = Depends(get_supabase_gateway),
) -> ApiResponse[dict[str, bool]]:
    await request.app.state.portfolio.create_project(gateway, user, payload)
    return ApiResponse(data={"saved": True}, meta=Meta(request_id=request.state.request_id))


@router.patch("/projects/{project_id}", response_model=ApiResponse[dict[str, bool]])
async def update_featured_project(project_id: UUID, payload: FeaturedProjectWrite, request: Request, user: AuthenticatedUser = Depends(authenticated_user)):
    request.app.state.portfolio.update_project(str(project_id), payload)


@router.put("/projects/order", response_model=ApiResponse[dict[str, bool]])
async def reorder_featured_projects(payload: FeaturedProjectOrder, request: Request, user: AuthenticatedUser = Depends(authenticated_user)):
    request.app.state.portfolio.reorder_projects(payload)


@router.delete("/projects/{project_id}", response_model=ApiResponse[dict[str, bool]])
async def delete_featured_project(project_id: UUID, request: Request, user: AuthenticatedUser = Depends(authenticated_user)):
    request.app.state.portfolio.delete_project(str(project_id))
