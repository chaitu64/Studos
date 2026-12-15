class BackendError(Exception):
    """An expected API error with a stable public code and safe message."""

    def __init__(self, code: str, message: str, status_code: int):
        super().__init__(message)
        self.code = code
        self.message = message
        self.status_code = status_code


class UpstreamTimeout(BackendError):
    def __init__(self, service: str):
        super().__init__("UPSTREAM_TIMEOUT", f"The {service} service timed out.", 504)


class SupabaseNotConfigured(BackendError):
    def __init__(self):
        super().__init__("SUPABASE_NOT_CONFIGURED", "Supabase is not configured for this backend.", 503)
