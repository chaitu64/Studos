"""Compatibility entry point for the FastAPI server.

Keeps the existing ``python backend/server.py`` and ``npm run start:backend``
commands while the application itself lives in ``backend.app``.
"""

from __future__ import annotations

import os
import sys
from pathlib import Path

import uvicorn

# Running this file directly puts `backend/` rather than the repository root
# on sys.path. Add the root so both the compatibility script and module app
# resolve from the established project-root command.
REPOSITORY_ROOT = str(Path(__file__).resolve().parent.parent)
if REPOSITORY_ROOT not in sys.path:
    sys.path.insert(0, REPOSITORY_ROOT)


def run_server(port: int | None = None) -> None:
    configured_port = port or int(os.getenv("PORT", "5001"))
    uvicorn.run(
        "backend.app.main:app",
        host=os.getenv("HOST", "0.0.0.0"),
        port=configured_port,
        reload=os.getenv("ENVIRONMENT", "development").lower() == "development",
        proxy_headers=False,
        access_log=False,
    )


if __name__ == "__main__":
    run_server()
