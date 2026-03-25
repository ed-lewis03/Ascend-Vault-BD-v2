"""Pydantic models for vault entries."""

from datetime import datetime

from pydantic import BaseModel


class EntryCreate(BaseModel):
    key: str
    value: str
    tags: list[str] = []
    document_source: dict | None = None


class EntryUpdate(BaseModel):
    value: str | None = None
    tags: list[str] | None = None


class EntryResponse(BaseModel):
    id: str
    key: str
    value: str
    tags: list[str]
    document_id: str | None = None
    version: int = 1
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}


class EntrySearchResult(BaseModel):
    entry_id: str
    key: str
    score: float


class BulkDeleteRequest(BaseModel):
    entry_ids: list[str]


class BulkTagRequest(BaseModel):
    entry_ids: list[str]
    add_tags: list[str] = []
    remove_tags: list[str] = []


class BulkResponse(BaseModel):
    affected: int


class VersionResponse(BaseModel):
    id: int
    entry_id: str
    version: int
    value: str
    tags: list[str]
    created_at: datetime

    model_config = {"from_attributes": True}
