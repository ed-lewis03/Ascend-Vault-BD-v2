"""Pydantic models for GitHub connections."""

from datetime import datetime

from pydantic import BaseModel


class GitHubRepoConnect(BaseModel):
    owner: str
    repo: str
    pat: str


class GitHubRepoResponse(BaseModel):
    id: int
    owner: str
    repo: str
    pat_masked: str
    added_at: datetime

    model_config = {"from_attributes": True}


class GitHubImportRequest(BaseModel):
    path: str
    key: str | None = None
    tags: list[str] = []
