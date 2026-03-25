"""Entry versioning — tracks all changes to vault entries."""

from sqlalchemy import select, func
from sqlalchemy.ext.asyncio import AsyncSession

from app.database.models import EntryVersion


async def save_version(
    db: AsyncSession,
    entry_id: str,
    value: str,
    tags: list[str],
) -> EntryVersion:
    # Get next version number
    result = await db.execute(
        select(func.coalesce(func.max(EntryVersion.version), 0))
        .where(EntryVersion.entry_id == entry_id)
    )
    next_version = result.scalar() + 1

    version = EntryVersion(
        entry_id=entry_id,
        version=next_version,
        value=value,
        tags=tags,
    )
    db.add(version)
    await db.flush()
    return version


async def list_versions(db: AsyncSession, entry_id: str) -> list[EntryVersion]:
    result = await db.execute(
        select(EntryVersion)
        .where(EntryVersion.entry_id == entry_id)
        .order_by(EntryVersion.version.desc())
    )
    return list(result.scalars().all())


async def get_version(db: AsyncSession, entry_id: str, version: int) -> EntryVersion | None:
    result = await db.execute(
        select(EntryVersion)
        .where(EntryVersion.entry_id == entry_id, EntryVersion.version == version)
    )
    return result.scalar_one_or_none()
