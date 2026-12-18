from __future__ import annotations

import os
from dataclasses import dataclass, field
from pathlib import Path
from urllib.parse import urlparse

from dotenv import load_dotenv



def _optional(value: str | None) -> str | None:
    clean = (value or "").strip()
    return clean or None


def _origins(value: str | None) -> tuple[str, ...]:
    return tuple(origin.strip().rstrip("/") for origin in (value or "").split(",") if origin.strip())


@dataclass(frozen=True)
class Settings:
    environment: str = "development"
    supabase_url: str | None = None
    supabase_publishable_key: str | None = field(default=None, repr=False)
    supabase_service_role_key: str | None = field(default=None, repr=False)
    github_api_token: str | None = field(default=None, repr=False)
    github_analytics_writes_enabled: bool = False
    github_analytics_analysis_enabled: bool = True
    experience_persistence_enabled: bool = False
    github_refresh_cooldown_seconds: int = 900
    github_analytics_cache_ttl_seconds: int = 86400
    github_analytics_cache_max_entries: int = 500
    github_request_budget: int = 35
    github_request_budget_authenticated: int = 150
    github_max_repository_pages: int = 10
    github_max_repositories: int = 35
    github_max_commit_repositories: int = 8
    github_max_language_repositories: int = 100
    github_max_request_concurrency: int = 4
    allowed_origins: tuple[str, ...] = ()
    allowed_origin_regex: str | None = None
    allowed_hosts: tuple[str, ...] = ()
    public_api_base_url: str | None = None
    request_timeout_seconds: float = 10.0
    max_upload_bytes: int = 40 * 1024 * 1024

    @property
    def supabase_auth_issuer(self) -> str | None:
        return f"{self.supabase_url.rstrip('/')}/auth/v1" if self.supabase_url else None

    @property
    def supabase_configured(self) -> bool:
        return bool(self.supabase_url and self.supabase_publishable_key)

    @classmethod
    def from_env(cls) -> "Settings":
        # Load the backend-local file for development. Existing process
        # environment values (such as deployment secrets) take precedence.
        backend_env = Path(__file__).resolve().parents[2] / ".env"
        requested_environment = os.getenv("ENVIRONMENT", "development").strip().lower()
        if requested_environment != "production":
            load_dotenv(dotenv_path=backend_env, override=False)

        raw_url = _optional(os.getenv("SUPABASE_URL"))
        if raw_url:
            parsed = urlparse(raw_url)
            if parsed.scheme not in {"https", "http"} or not parsed.netloc or parsed.query or parsed.fragment:
                raise ValueError("SUPABASE_URL must be an absolute HTTP(S) URL without query or fragment.")
            if parsed.scheme != "https" and parsed.hostname not in {"localhost", "127.0.0.1"}:
                raise ValueError("SUPABASE_URL must use HTTPS outside local development.")
            raw_url = raw_url.rstrip("/")

        try:
            timeout = float(os.getenv("REQUEST_TIMEOUT_SECONDS", "10"))
        except ValueError as exc:
            raise ValueError("REQUEST_TIMEOUT_SECONDS must be a number between 1 and 60.") from exc
        if not 1 <= timeout <= 60:
            raise ValueError("REQUEST_TIMEOUT_SECONDS must be between 1 and 60.")

        try:
            max_upload = int(os.getenv("MAX_PDF_UPLOAD_BYTES", str(40 * 1024 * 1024)))
        except ValueError as exc:
            raise ValueError("MAX_PDF_UPLOAD_BYTES must be a positive integer.") from exc
        if not 1 <= max_upload <= 40 * 1024 * 1024:
            raise ValueError("MAX_PDF_UPLOAD_BYTES must be between 1 byte and 40 MiB.")

        def bounded_int(name: str, default: int, minimum: int, maximum: int) -> int:
            try:
                value = int(os.getenv(name, str(default)))
            except ValueError as exc:
                raise ValueError(f"{name} must be an integer between {minimum} and {maximum}.") from exc
            if not minimum <= value <= maximum:
                raise ValueError(f"{name} must be between {minimum} and {maximum}.")
            return value

        environment = os.getenv("ENVIRONMENT", "development").strip().lower()
        publishable_key = _optional(os.getenv("SUPABASE_PUBLISHABLE_KEY") or os.getenv("SUPABASE_ANON_KEY"))
        allowed_origins = _origins(os.getenv("ALLOWED_ORIGINS"))
        # Expo Web may select a nearby port when the default is occupied. Local
        # development/test builds also accept private-network origins.
        allowed_origin_regex = (
            r"^https?://(?:(?:localhost|127\.0\.0\.1)|10\.[0-9]{1,3}\.[0-9]{1,3}\.[0-9]{1,3}|192\.168\.[0-9]{1,3}\.[0-9]{1,3}|172\.(?:1[6-9]|2[0-9]|3[0-1])\.[0-9]{1,3}\.[0-9]{1,3})(?::[0-9]{1,5})?$"
            if environment in {"development", "test"} else None
        )
        allowed_hosts = _origins(os.getenv("ALLOWED_HOSTS"))
        public_api_base_url = _optional(os.getenv("PUBLIC_API_BASE_URL"))

        if environment == "production":
            if not raw_url or not publishable_key:
                raise ValueError("Production requires SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY.")
            if not allowed_origins or not allowed_hosts:
                raise ValueError("Production requires explicit ALLOWED_ORIGINS and ALLOWED_HOSTS.")
            if any(urlparse(origin).scheme != "https" for origin in allowed_origins):
                raise ValueError("Production ALLOWED_ORIGINS must use HTTPS.")
            if public_api_base_url and urlparse(public_api_base_url).scheme != "https":
                raise ValueError("Production PUBLIC_API_BASE_URL must use HTTPS.")

        return cls(
            environment=environment,
            supabase_url=raw_url,
            supabase_publishable_key=publishable_key,
            supabase_service_role_key=_optional(os.getenv("SUPABASE_SERVICE_ROLE_KEY")),
            github_api_token=_optional(os.getenv("GITHUB_API_TOKEN")),
            # Production cache mutations stay disabled until release authorization is explicitly implemented.
            github_analytics_writes_enabled=(environment != "production" and os.getenv("GITHUB_ANALYTICS_WRITES_ENABLED", "false").strip().lower() == "true"),
            github_analytics_analysis_enabled=os.getenv("GITHUB_ANALYTICS_ANALYSIS_ENABLED", "true").strip().lower() == "true",
            # Experience writes require explicit opt-in in every environment.
            experience_persistence_enabled=os.getenv("EXPERIENCE_PERSISTENCE_ENABLED", "false").strip().lower() == "true",
            github_refresh_cooldown_seconds=bounded_int("GITHUB_REFRESH_COOLDOWN_SECONDS", 900, 60, 86400),
            github_analytics_cache_ttl_seconds=bounded_int("GITHUB_ANALYTICS_CACHE_TTL_SECONDS", 86400, 60, 604800),
            github_analytics_cache_max_entries=bounded_int("GITHUB_ANALYTICS_CACHE_MAX_ENTRIES", 500, 10, 10000),
            github_request_budget=bounded_int("GITHUB_REQUEST_BUDGET", 35, 5, 250),
            github_request_budget_authenticated=bounded_int("GITHUB_REQUEST_BUDGET_AUTHENTICATED", 150, 5, 500),
            github_max_repository_pages=bounded_int("GITHUB_MAX_REPOSITORY_PAGES", 10, 1, 100),
            github_max_repositories=bounded_int("GITHUB_MAX_REPOS", 35, 1, 500),
            github_max_commit_repositories=bounded_int("GITHUB_MAX_COMMIT_REPOS", 8, 0, 100),
            github_max_language_repositories=bounded_int("GITHUB_MAX_LANGUAGE_REPOSITORIES", 100, 1, 1000),
            github_max_request_concurrency=bounded_int("GITHUB_MAX_WORKERS", 4, 1, 8),
            allowed_origins=allowed_origins,
            allowed_origin_regex=allowed_origin_regex,
            allowed_hosts=allowed_hosts,
            public_api_base_url=public_api_base_url,
            request_timeout_seconds=timeout,
            max_upload_bytes=max_upload,
        )
