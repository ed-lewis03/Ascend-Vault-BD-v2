"""Authentication router."""

from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.database.session import get_db
from app.database.models import User
from app.schemas.auth import RegisterRequest, LoginRequest, TokenResponse, UserResponse
from app.services.auth_service import (
    register_user, authenticate_user, create_token, require_auth,
)

router = APIRouter(prefix="/api/vault/auth", tags=["auth"])


@router.post("/register", response_model=TokenResponse, status_code=201)
async def register(body: RegisterRequest, db: AsyncSession = Depends(get_db)):
    user = await register_user(db, body.username, body.password)
    token = create_token(user.id, user.username)
    return TokenResponse(token=token, username=user.username, user_id=user.id)


@router.post("/login", response_model=TokenResponse)
async def login(body: LoginRequest, db: AsyncSession = Depends(get_db)):
    user = await authenticate_user(db, body.username, body.password)
    token = create_token(user.id, user.username)
    return TokenResponse(token=token, username=user.username, user_id=user.id)


@router.get("/me", response_model=UserResponse)
async def me(user: User = Depends(require_auth)):
    return user
