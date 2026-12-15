from __future__ import annotations

import httpx
from fastapi import Request

from backend.app.core.config import Settings
from backend.app.integrations.supabase import SupabaseGateway


def get_settings(request: Request) -> Settings:
    return request.app.state.settings


def get_http_client(request: Request) -> httpx.AsyncClient:
    return request.app.state.http_client


def get_supabase_gateway(request: Request) -> SupabaseGateway:
    return request.app.state.supabase
