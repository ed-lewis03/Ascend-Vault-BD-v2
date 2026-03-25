"""Pydantic models for vault events."""

from datetime import datetime

from pydantic import BaseModel


class EventResponse(BaseModel):
    id: int
    event_type: str
    entity_id: str | None
    payload: dict | None
    created_at: datetime

    model_config = {"from_attributes": True}
