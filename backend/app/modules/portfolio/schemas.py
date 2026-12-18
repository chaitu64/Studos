from __future__ import annotations

from typing import Any, Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, HttpUrl, model_validator


class PortfolioData(BaseModel):
    model_config = ConfigDict(extra="forbid")

    details: dict[str, Any] | None
    projects: list[dict[str, Any]]


class PortfolioDetailsUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    background: str | None = Field(default=None, max_length=1200)
    strengths: list[str] | None = Field(default=None, max_length=20)
    career_goals: str | None = Field(default=None, max_length=1200)
    career_interests: list[str] | None = Field(default=None, max_length=20)
    preferred_roles: list[str] | None = Field(default=None, max_length=20)
    cgpa: float | None = Field(default=None, ge=0, le=100)
    cgpa_scale: float | None = Field(default=None, gt=0, le=100)
    cgpa_public: bool | None = None
    education_notes: str | None = Field(default=None, max_length=2000)

    @model_validator(mode="after")
    def cgpa_within_scale(self) -> "PortfolioDetailsUpdate":
        if self.cgpa is not None and self.cgpa_scale is not None and self.cgpa > self.cgpa_scale:
            raise ValueError("CGPA cannot exceed its scale.")
        return self


class FeaturedProjectWrite(BaseModel):
    model_config = ConfigDict(extra="forbid")

    source_type: Literal["manual", "github", "studos"] = "manual"
    source_content_id: UUID | None = None
    github_repository_id: int | None = Field(default=None, gt=0)
    github_repository_full_name: str | None = Field(default=None, max_length=200)
    title: str = Field(min_length=1, max_length=180)
    summary: str | None = Field(default=None, max_length=2000)
    role_title: str | None = Field(default=None, max_length=180)
    technologies: list[str] = Field(default_factory=list, max_length=20)
    project_url: HttpUrl | None = Field(default=None, max_length=2048)
    demo_url: HttpUrl | None = Field(default=None, max_length=2048)
    visibility: Literal["private", "public"] = "private"


class FeaturedProjectOrder(BaseModel):
    model_config = ConfigDict(extra="forbid")

    project_ids: list[UUID] = Field(max_length=3)

    @model_validator(mode="after")
    def unique_project_ids(self) -> "FeaturedProjectOrder":
        if len(self.project_ids) != len(set(self.project_ids)):
            raise ValueError("A featured project can appear only once in the order.")
        return self
