from fastapi import APIRouter, Depends, Request

from backend.app.api.schemas import ApiResponse, IdentityData, Meta
from backend.app.api.dependencies import get_settings, get_supabase_gateway
from backend.app.core.config import Settings
from backend.app.core.exceptions import BackendError, SupabaseNotConfigured
from backend.app.integrations.supabase import SupabaseGateway
from backend.app.modules.profile.security import authenticated_user
from backend.app.modules.profile.service import AuthenticatedUser, identity

router = APIRouter(prefix="/auth", tags=["authentication"])


@router.get("/me", response_model=ApiResponse[IdentityData])
async def current_identity(
    request: Request,
    user: AuthenticatedUser = Depends(authenticated_user),
) -> ApiResponse[IdentityData]:
    return ApiResponse(data=IdentityData(**identity(user)), meta=Meta(request_id=request.state.request_id))
