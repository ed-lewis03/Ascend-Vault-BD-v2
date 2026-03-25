"""Append-only vault event log."""

from sqlalchemy.ext.asyncio import AsyncSession

from app.database.models import VaultEvent


async def log_event(
    db: AsyncSession,
    event_type: str,
    entity_id: str | None = None,
    payload: dict | None = None,
) -> VaultEvent:
    event = VaultEvent(event_type=event_type, entity_id=entity_id, payload=payload)
    db.add(event)
    await db.flush()
    return event
