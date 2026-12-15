from __future__ import annotations

from typing import Any

from pydantic import BaseModel, ConfigDict


class ResourceRecord(BaseModel):
    model_config = ConfigDict(extra="allow")

    id: str
    type: str
    title: str
    description: str
    subject: str
    pdfUrl: str
    pageCount: int
    fileSize: int
    fileType: str
    fileName: str
    thumbnailStatus: str


class ResourceList(BaseModel):
    items: list[dict[str, Any]]
