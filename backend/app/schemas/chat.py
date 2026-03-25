"""Pydantic models for chat."""

from datetime import datetime

from pydantic import BaseModel


class ChatRequest(BaseModel):
    session_id: str | None = None
    text: str


class ChatMessageResponse(BaseModel):
    id: int
    session_id: str
    role: str
    text: str
    created_at: datetime

    model_config = {"from_attributes": True}


class ChatResponse(BaseModel):
    session_id: str
    reply: str
    messages: list[ChatMessageResponse]


class SessionResponse(BaseModel):
    id: str
    title: str | None
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}
