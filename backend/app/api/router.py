from fastapi import APIRouter

from backend.app.modules.profile.router import router as profile_router
from backend.app.modules.github.router import router as github_router

api_router = APIRouter(prefix="/api/v1")
api_router.include_router(profile_router)
api_router.include_router(github_router)
