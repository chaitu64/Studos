from __future__ import annotations

from uuid import UUID

from fastapi import APIRouter, Depends, Request

from backend.app.api.dependencies import get_supabase_gateway
from backend.app.api.schemas import ApiResponse, Meta
from backend.app.integrations.supabase import SupabaseGateway
from backend.app.modules.experience.schemas import ExperienceAttachmentConfirm, ExperienceAttachmentRequest, ExperienceCreate, ExperienceItem, ExperienceUpdate
from backend.app.modules.experience.service import ExperienceService
from backend.app.modules.profile.security import authenticated_user
from backend.app.modules.profile.service import AuthenticatedUser

router = APIRouter(tags=["Profile experiences"])


def _service(request: Request) -> ExperienceService:
    return request.app.state.experiences


@router.get("/experiences/capabilities", response_model=ApiResponse[dict[str, bool]])
async def experience_capabilities(request: Request, user: AuthenticatedUser = Depends(authenticated_user)):
    service = _service(request)
    enabled = service.writes_enabled
    return ApiResponse(data={"writes_enabled": enabled, "uploads_enabled": enabled}, meta=Meta(request_id=request.state.request_id))


@router.get("/experiences", response_model=ApiResponse[list[ExperienceItem]])
async def list_own_experiences(request: Request, user: AuthenticatedUser = Depends(authenticated_user), gateway: SupabaseGateway = Depends(get_supabase_gateway)):
    rows = await _service(request).list_owner(gateway, user)
    return ApiResponse(data=rows, meta=Meta(request_id=request.state.request_id))


@router.get("/experiences/{experience_id}", response_model=ApiResponse[ExperienceItem])
async def get_own_experience(experience_id: UUID, request: Request, user: AuthenticatedUser = Depends(authenticated_user), gateway: SupabaseGateway = Depends(get_supabase_gateway)):
    item = await _service(request).get_owner(gateway, user, experience_id)
    return ApiResponse(data=item, meta=Meta(request_id=request.state.request_id))


@router.post("/experiences", response_model=ApiResponse[ExperienceItem])
async def create_experience(payload: ExperienceCreate, request: Request, user: AuthenticatedUser = Depends(authenticated_user), gateway: SupabaseGateway = Depends(get_supabase_gateway)):
    item = await _service(request).create(gateway, user, payload)
    return ApiResponse(data=item, meta=Meta(request_id=request.state.request_id))


@router.patch("/experiences/{experience_id}", response_model=ApiResponse[ExperienceItem])
async def update_experience(experience_id: UUID, payload: ExperienceUpdate, request: Request, user: AuthenticatedUser = Depends(authenticated_user), gateway: SupabaseGateway = Depends(get_supabase_gateway)):
    item = await _service(request).update(gateway, user, experience_id, payload)
    return ApiResponse(data=item, meta=Meta(request_id=request.state.request_id))


@router.delete("/experiences/{experience_id}", response_model=ApiResponse[dict[str, bool]])
async def delete_experience(experience_id: UUID, request: Request, user: AuthenticatedUser = Depends(authenticated_user), gateway: SupabaseGateway = Depends(get_supabase_gateway)):
    await _service(request).delete(gateway, user, experience_id)
    return ApiResponse(data={"removed": True}, meta=Meta(request_id=request.state.request_id))


@router.get("/profiles/{profile_user_id}/experiences", response_model=ApiResponse[list[ExperienceItem]])
async def list_public_experiences(profile_user_id: UUID, request: Request, user: AuthenticatedUser = Depends(authenticated_user), gateway: SupabaseGateway = Depends(get_supabase_gateway)):
    rows = await _service(request).list_public(gateway, user, profile_user_id)
    return ApiResponse(data=rows, meta=Meta(request_id=request.state.request_id))


@router.post("/experiences/{experience_id}/attachments/upload-request", response_model=ApiResponse[dict[str, str]])
async def request_experience_attachment_upload(experience_id: UUID, payload: ExperienceAttachmentRequest, request: Request, user: AuthenticatedUser = Depends(authenticated_user), gateway: SupabaseGateway = Depends(get_supabase_gateway)):
    result = await _service(request).request_upload(gateway, user, experience_id, payload)
    return ApiResponse(data=result, meta=Meta(request_id=request.state.request_id))


@router.post("/experiences/{experience_id}/attachments/confirm", response_model=ApiResponse[dict])
async def confirm_experience_attachment(experience_id: UUID, payload: ExperienceAttachmentConfirm, request: Request, user: AuthenticatedUser = Depends(authenticated_user), gateway: SupabaseGateway = Depends(get_supabase_gateway)):
    result = await _service(request).confirm_upload(gateway, user, experience_id, payload)
    return ApiResponse(data=result.model_dump(mode="json"), meta=Meta(request_id=request.state.request_id))


@router.delete("/experiences/{experience_id}/attachments/{attachment_id}", response_model=ApiResponse[dict[str, bool]])
async def remove_experience_attachment(experience_id: UUID, attachment_id: UUID, request: Request, user: AuthenticatedUser = Depends(authenticated_user), gateway: SupabaseGateway = Depends(get_supabase_gateway)):
    await _service(request).remove_attachment(gateway, user, experience_id, attachment_id)
    return ApiResponse(data={"removed": True}, meta=Meta(request_id=request.state.request_id))


@router.get("/experiences/{experience_id}/attachments/{attachment_id}/download-url", response_model=ApiResponse[dict[str, str]])
async def get_experience_attachment_download_url(experience_id: UUID, attachment_id: UUID, request: Request, user: AuthenticatedUser = Depends(authenticated_user), gateway: SupabaseGateway = Depends(get_supabase_gateway)):
    result = await _service(request).attachment_url(gateway, user, experience_id, attachment_id)
    return ApiResponse(data=result, meta=Meta(request_id=request.state.request_id))


@router.get("/profiles/{profile_user_id}/experiences/{experience_id}/attachments/{attachment_id}/download-url", response_model=ApiResponse[dict[str, str]])
async def get_public_experience_attachment_download_url(profile_user_id: UUID, experience_id: UUID, attachment_id: UUID, request: Request, user: AuthenticatedUser = Depends(authenticated_user), gateway: SupabaseGateway = Depends(get_supabase_gateway)):
    result = await _service(request).public_attachment_url(gateway, user, profile_user_id, experience_id, attachment_id)
    return ApiResponse(data=result, meta=Meta(request_id=request.state.request_id))
