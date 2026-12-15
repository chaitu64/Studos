from __future__ import annotations

from dataclasses import dataclass, field


@dataclass(frozen=True)
class AuthenticatedUser:
    user_id: str
    access_token: str = field(repr=False)


def identity(user: AuthenticatedUser) -> dict[str, str]:
    return {"user_id": user.user_id}
