"""Pydantic models for auth."""

from datetime import datetime

from pydantic import BaseModel


class RegisterRequest(BaseModel):
    username: str
    password: str


class LoginRequest(BaseModel):
    username: str
    password: str


class TokenResponse(BaseModel):
    token: str
    username: str
    user_id: str


class UserResponse(BaseModel):
    id: str
    username: str
    is_active: bool
    created_at: datetime

    model_config = {"from_attributes": True}
