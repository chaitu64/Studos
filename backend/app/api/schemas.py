from __future__ import annotations

from typing import Generic, TypeVar

from pydantic import BaseModel

T = TypeVar("T")


class Meta(BaseModel):
    request_id: str


class ApiResponse(BaseModel, Generic[T]):
    data: T
    meta: Meta


class ApiError(BaseModel):
    code: str
    message: str
    details: list[dict[str, str]] | None = None


class ApiErrorResponse(BaseModel):
    error: ApiError
    meta: Meta


class HealthData(BaseModel):
    status: str
    service: str


class ReadinessData(BaseModel):
    ready: bool
    dependencies: dict[str, str]


class IdentityData(BaseModel):
    user_id: str
