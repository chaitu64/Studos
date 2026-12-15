from fastapi import APIRouter

from backend.app.modules.profile.router import router as profile_router
from backend.app.modules.github.router import router as github_router
from backend.app.modules.experience.router import router as experience_router
from backend.app.modules.portfolio.router import router as portfolio_router

api_router = APIRouter(prefix="/api/v1")
api_router.include_router(profile_router)
api_router.include_router(github_router)
api_router.include_router(experience_router)
api_router.include_router(portfolio_router)
