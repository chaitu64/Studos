from __future__ import annotations

from datetime import date, datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, HttpUrl, field_validator, model_validator

ExperienceCategory = Literal[
    "hackathon", "competition", "internship", "employment", "course", "certification",
    "award", "achievement", "leadership", "volunteering", "workshop", "event",
    "research", "publication", "other",
]
ExperienceVisibility = Literal["private", "public"]
AttachmentKind = Literal["certificate", "photo", "document"]
ALLOWED_ATTACHMENT_MIME_TYPES = {"application/pdf", "image/jpeg", "image/png", "image/webp"}
MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024


class ExperienceFields(BaseModel):
    model_config = ConfigDict(extra="forbid")

    category: ExperienceCategory | None = None
    title: str | None = Field(default=None, min_length=1, max_length=180)
    organization: str | None = Field(default=None, max_length=180)
    role_title: str | None = Field(default=None, max_length=180)
    description: str | None = Field(default=None, max_length=5000)
    start_date: date | None = None
    end_date: date | None = None
    credential_id: str | None = Field(default=None, max_length=250)
    credential_url: HttpUrl | None = Field(default=None, max_length=2048)
    visibility: ExperienceVisibility | None = None

    @field_validator("title", mode="before")
    @classmethod
    def trim_title(cls, value: str | None) -> str | None:
        return value.strip() if value is not None else None

    @field_validator("credential_url")
    @classmethod
    def require_https_credential_url(cls, value: HttpUrl | None) -> HttpUrl | None:
        if value is not None and value.scheme != "https":
            raise ValueError("Credential and publication URLs must use HTTPS.")
        return value

    @model_validator(mode="after")
    def validate_dates(self) -> "ExperienceFields":
        if self.start_date and self.end_date and self.end_date < self.start_date:
            raise ValueError("End date must be on or after start date.")
        return self


class ExperienceCreate(ExperienceFields):
    category: ExperienceCategory
    title: str = Field(min_length=1, max_length=180)
    visibility: ExperienceVisibility = "private"


class ExperienceUpdate(ExperienceFields):
    pass


class ExperienceAttachmentRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    attachment_kind: AttachmentKind
    original_filename: str = Field(min_length=1, max_length=255)
    mime_type: str = Field(min_length=1, max_length=100)
    file_size_bytes: int = Field(gt=0, le=MAX_ATTACHMENT_BYTES)

    @field_validator("original_filename")
    @classmethod
    def filename_is_plain(cls, value: str) -> str:
        name = value.replace("\\", "/").split("/")[-1].strip()
        if not name or any(ord(character) < 32 or ord(character) == 127 for character in name):
            raise ValueError("Choose a valid file name.")
        return name

    @model_validator(mode="after")
    def validate_attachment_type(self) -> "ExperienceAttachmentRequest":
        if self.mime_type.lower() not in ALLOWED_ATTACHMENT_MIME_TYPES:
            raise ValueError("Choose a PDF, JPEG, PNG, or WebP file.")
        if self.attachment_kind == "photo" and not self.mime_type.lower().startswith("image/"):
            raise ValueError("Photo attachments must be an image.")
        return self


class ExperienceAttachmentConfirm(BaseModel):
    model_config = ConfigDict(extra="forbid")
    upload_request_id: UUID
    attachment_kind: AttachmentKind
    original_filename: str = Field(min_length=1, max_length=255)


class ExperienceAttachment(BaseModel):
    id: str
    attachment_kind: AttachmentKind
    original_filename: str | None = None
    mime_type: str
    file_size_bytes: int
    created_at: datetime | None = None
    preview_url: HttpUrl | None = None


class ExperienceItem(BaseModel):
    id: str
    category: ExperienceCategory
    title: str
    organization: str | None = None
    role_title: str | None = None
    description: str | None = None
    start_date: date | None = None
    end_date: date | None = None
    credential_id: str | None = None
    credential_url: str | None = None
    visibility: ExperienceVisibility
    verification_status: Literal["self_reported", "verified"] = "self_reported"
    created_at: datetime | None = None
    updated_at: datetime | None = None
    source_work_experience_id: str | None = None
    source_content_id: str | None = None
    attachments: list[ExperienceAttachment] = Field(default_factory=list)
