from __future__ import annotations

import logging
import time
import uuid
from contextlib import asynccontextmanager
from typing import Any

import httpx
from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException
from starlette.middleware.trustedhost import TrustedHostMiddleware

from backend.app.api.router import api_router
from backend.app.api.schemas import ApiError, ApiErrorResponse, HealthData, Meta, ReadinessData
from backend.app.core.config import Settings
from backend.app.core.exceptions import BackendError, SupabaseNotConfigured
from backend.app.core.logging import configure_logging
from backend.app.integrations.supabase import SupabaseGateway
from backend.app.modules.academic.router import router as academic_router
from backend.app.modules.github.service import GitHubAnalyticsService
from backend.app.modules.experience.service import ExperienceService
from backend.app.modules.portfolio.service import PortfolioService

logger = logging.getLogger("studos_backend")


def _request_id(request: Request) -> str:
    return getattr(request.state, "request_id", str(uuid.uuid4()))


def _error_response(request: Request, code: str, message: str, status_code: int, details: list[dict[str, str]] | None = None) -> JSONResponse:
    body = ApiErrorResponse(
        error=ApiError(code=code, message=message, details=details),
        meta=Meta(request_id=_request_id(request)),
    )
    return JSONResponse(body.model_dump(exclude_none=True), status_code=status_code)


def create_app(settings: Settings | None = None, *, transport: httpx.AsyncBaseTransport | None = None) -> FastAPI:
    configure_logging()
    configured = settings or Settings.from_env()

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        timeout = httpx.Timeout(configured.request_timeout_seconds)
        async with httpx.AsyncClient(timeout=timeout, transport=transport, follow_redirects=False) as client:
            app.state.http_client = client
            app.state.supabase = SupabaseGateway(configured, client)
            app.state.github_analytics = GitHubAnalyticsService(configured)
            app.state.experiences = ExperienceService(configured)
            app.state.portfolio = PortfolioService()
            yield

    app = FastAPI(
        title="StudOS Backend",
        version="1.0.0",
        description="Authenticated API foundation and academic resource processing.",
        docs_url=None if configured.environment == "production" else "/docs",
        redoc_url=None,
        openapi_url=None if configured.environment == "production" else "/openapi.json",
        lifespan=lifespan,
    )
    app.state.settings = configured

    if configured.allowed_hosts:
        app.add_middleware(TrustedHostMiddleware, allowed_hosts=list(configured.allowed_hosts))
    app.add_middleware(
        CORSMiddleware,
        allow_origins=list(configured.allowed_origins),
        allow_origin_regex=configured.allowed_origin_regex,
        allow_credentials=True,
        allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
        allow_headers=["Authorization", "Content-Type", "X-Request-ID"],
        expose_headers=["X-Request-ID"],
        max_age=600,
    )

    @app.middleware("http")
    async def request_context(request: Request, call_next):
        incoming_id = request.headers.get("x-request-id", "")
        try:
            request_id = str(uuid.UUID(incoming_id))
        except (ValueError, AttributeError):
            request_id = str(uuid.uuid4())
        request.state.request_id = request_id
        started = time.perf_counter()
        try:
            response = await call_next(request)
        except Exception:
            logger.exception(
                "Unhandled request failure",
                extra={"request_id": request_id, "method": request.method, "path": request.url.path},
            )
            response = _error_response(request, "INTERNAL_ERROR", "The request could not be completed.", 500)
        response.headers["X-Request-ID"] = request_id
        logger.info(
            "Request completed",
            extra={
                "request_id": request_id,
                "method": request.method,
                "path": request.url.path,
                "status_code": response.status_code,
                "error_code": getattr(request.state, "error_code", None),
                "duration_ms": round((time.perf_counter() - started) * 1000, 2),
            },
        )
        return response

    @app.exception_handler(BackendError)
    async def backend_error_handler(request: Request, exc: BackendError):
        request.state.error_code = exc.code
        return _error_response(request, exc.code, exc.message, exc.status_code)

    @app.exception_handler(RequestValidationError)
    async def request_validation_handler(request: Request, exc: RequestValidationError):
        details = [
            {"field": ".".join(str(part) for part in item.get("loc", ()) if part != "body"), "message": str(item.get("msg", "Invalid value."))}
            for item in exc.errors()
        ]
        return _error_response(request, "VALIDATION_ERROR", "Request validation failed.", 422, details)

    @app.exception_handler(StarletteHTTPException)
    async def http_error_handler(request: Request, exc: StarletteHTTPException):
        messages = {404: ("NOT_FOUND", "The requested resource was not found."), 405: ("METHOD_NOT_ALLOWED", "The method is not allowed.")}
        code, message = messages.get(exc.status_code, ("HTTP_ERROR", "The request could not be completed."))
        return _error_response(request, code, message, exc.status_code)

    @app.exception_handler(Exception)
    async def unhandled_error_handler(request: Request, exc: Exception):
        logger.exception("Unhandled application error", extra={"request_id": _request_id(request)})
        return _error_response(request, "INTERNAL_ERROR", "The request could not be completed.", 500)

    @app.get("/health", include_in_schema=False)
    async def root_health() -> dict[str, str]:
        return {"status": "healthy", "service": "studos-resource-api"}

    @app.get("/api/v1/health", response_model=dict[str, Any], tags=["operations"])
    async def health(request: Request) -> dict[str, Any]:
        return {"data": HealthData(status="healthy", service="studos-backend").model_dump(), "meta": {"request_id": _request_id(request)}}

    @app.get("/api/v1/ready", response_model=dict[str, Any], tags=["operations"])
    async def readiness(request: Request) -> JSONResponse:
        gateway: SupabaseGateway = request.app.state.supabase
        try:
            if not configured.supabase_configured:
                raise SupabaseNotConfigured()
            reachable = await gateway.check_database()
        except BackendError as exc:
            data = ReadinessData(ready=False, dependencies={"supabase": "unavailable" if exc.status_code != 503 else "not_configured"})
            return JSONResponse({"data": data.model_dump(), "meta": {"request_id": _request_id(request)}}, status_code=503)
        status = "ready" if reachable else "unavailable"
        data = ReadinessData(ready=reachable, dependencies={"supabase": status})
        return JSONResponse({"data": data.model_dump(), "meta": {"request_id": _request_id(request)}}, status_code=200 if reachable else 503)

    app.include_router(api_router)
    app.include_router(academic_router)
    return app


app = create_app()
