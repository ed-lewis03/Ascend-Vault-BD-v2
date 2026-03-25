"""Vault events router."""

from fastapi import APIRouter, Depends, Query
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.database.models import VaultEvent
from app.database.session import get_db
from app.schemas.events import EventResponse

router = APIRouter(prefix="/api/vault", tags=["events"])


@router.get("/events", response_model=list[EventResponse])
async def list_events(
    event_type: str | None = Query(None),
    limit: int = Query(50, le=200),
    offset: int = Query(0),
    db: AsyncSession = Depends(get_db),
):
    stmt = select(VaultEvent).order_by(VaultEvent.created_at.desc())
    if event_type:
        stmt = stmt.where(VaultEvent.event_type == event_type)
    stmt = stmt.offset(offset).limit(limit)
    result = await db.execute(stmt)
    return [EventResponse.model_validate(e) for e in result.scalars().all()]
