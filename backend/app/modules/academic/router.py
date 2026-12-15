from __future__ import annotations

import logging
import mimetypes
from pathlib import Path
from typing import Any

from fastapi import APIRouter, Depends, Request
from fastapi.responses import FileResponse, JSONResponse
from starlette.concurrency import run_in_threadpool
from starlette.datastructures import UploadFile

from backend.app.api.dependencies import get_settings
from backend.app.core.config import Settings
from backend.resource_service import PdfValidationError, create_resource, get_resource, list_resources, resource_file

logger = logging.getLogger("studos_backend.academic")
router = APIRouter(tags=["academic resources"])
_FIELDS = ("type", "title", "description", "subject", "academicYear", "semester", "branch", "uploadedBy", "createdAt")


def _legacy_error(message: str, status_code: int) -> JSONResponse:
    return JSONResponse({"error": message}, status_code=status_code)


@router.get("/health", include_in_schema=False)
async def legacy_health() -> dict[str, str]:
    return {"status": "healthy", "service": "studos-resource-api"}


@router.get("/api/resources")
async def list_academic_resources() -> dict[str, list[dict[str, Any]]]:
    return {"items": await run_in_threadpool(lambda: list(list_resources()))}


@router.post("/api/resources", status_code=202)
async def upload_academic_resource(request: Request, settings: Settings = Depends(get_settings)) -> JSONResponse:
    if not request.headers.get("content-type", "").lower().startswith("multipart/form-data"):
        return _legacy_error("multipart/form-data is required", 415)
    raw_length = request.headers.get("content-length")
    if raw_length:
        try:
            declared_length = int(raw_length)
        except ValueError:
            return _legacy_error("Content-Length must be a valid integer", 400)
        # Allow multipart framing and metadata on top of the configured PDF cap.
        if declared_length > settings.max_upload_bytes + 1024 * 1024:
            return _legacy_error("PDF upload exceeds the configured size limit", 413)
    try:
        form = await request.form(max_files=1, max_fields=20, max_part_size=settings.max_upload_bytes)
    except Exception:
        return _legacy_error("multipart/form-data could not be parsed", 400)
    upload = form.get("pdf")
    if not isinstance(upload, UploadFile) or upload.file is None:
        return _legacy_error("A PDF field named 'pdf' is required", 400)

    stream = upload.file
    stream.seek(0, 2)
    size = stream.tell()
    stream.seek(0)
    if size <= 0 or size > settings.max_upload_bytes:
        return _legacy_error("PDF must be between 1 byte and 40 MB", 400)

    fields = {key: str(form.get(key, "")) for key in _FIELDS}
    public_base_url = settings.public_api_base_url or str(request.base_url).rstrip("/")
    try:
        resource = await run_in_threadpool(
            create_resource,
            stream=stream,
            file_name=upload.filename or "document.pdf",
            content_type=upload.content_type or "application/pdf",
            size=size,
            fields=fields,
            base_url=public_base_url,
        )
        return JSONResponse(resource, status_code=202)
    except PdfValidationError as exc:
        return _legacy_error(str(exc), 400)
    except Exception:
        logger.exception("Academic resource upload failed", extra={"request_id": request.state.request_id})
        return _legacy_error("The resource could not be processed.", 500)


@router.get("/api/resources/{resource_id}")
async def get_academic_resource(resource_id: str) -> Any:
    resource = await run_in_threadpool(get_resource, resource_id)
    if not resource:
        return _legacy_error("Resource not found", 404)
    return resource


@router.get("/api/resources/{resource_id}/pages/{page_name}")
async def get_academic_resource_page(resource_id: str, page_name: str) -> Any:
    page_number: int | None = None
    try:
        page_number = int(page_name.split(".")[0])
    except ValueError:
        return _legacy_error("File not found or processing incomplete", 404)
    path = await run_in_threadpool(resource_file, resource_id, "page", page_number)
    return await _file_response(path)


@router.get("/api/resources/{resource_id}/{kind}")
async def get_academic_resource_file(resource_id: str, kind: str) -> Any:
    path = await run_in_threadpool(resource_file, resource_id, kind)
    return await _file_response(path)


async def _file_response(path: Path | None) -> FileResponse | JSONResponse:
    if not path:
        return _legacy_error("File not found or processing incomplete", 404)
    return FileResponse(
        path,
        media_type=mimetypes.guess_type(path.name)[0] or "application/octet-stream",
        headers={"Cache-Control": "public, max-age=86400"},
    )
