"""Vault entry CRUD with versioning, vector embedding, caching, and event logging."""

import csv
import hashlib
import io
import json
import uuid

from sqlalchemy import select, delete as sa_delete, func
from sqlalchemy.ext.asyncio import AsyncSession
from qdrant_client import AsyncQdrantClient

from app.database.models import VaultEntry, PinnedEntry, Document
from app.services import event_service, vector_service, version_service


async def list_entries(db: AsyncSession, search: str | None = None) -> list[VaultEntry]:
    stmt = select(VaultEntry).order_by(VaultEntry.created_at.desc())
    if search:
        q = f"%{search.lower()}%"
        stmt = stmt.where(
            VaultEntry.key.ilike(q) | VaultEntry.value.ilike(q)
        )
    result = await db.execute(stmt)
    return list(result.scalars().all())


async def get_entry(db: AsyncSession, entry_id: str) -> VaultEntry | None:
    result = await db.execute(select(VaultEntry).where(VaultEntry.id == entry_id))
    return result.scalar_one_or_none()


async def get_entry_by_key(db: AsyncSession, key: str) -> VaultEntry | None:
    result = await db.execute(select(VaultEntry).where(VaultEntry.key == key))
    return result.scalar_one_or_none()


async def create_entry(
    db: AsyncSession,
    qdrant: AsyncQdrantClient,
    key: str,
    value: str,
    tags: list[str],
    document_source: dict | None = None,
) -> VaultEntry:
    entry_id = str(uuid.uuid4())

    # If content comes from a document source, create/dedup the document
    doc_id = None
    if document_source:
        content_hash = hashlib.sha256(value.encode()).hexdigest()
        existing = await db.execute(
            select(Document).where(Document.content_hash == content_hash)
        )
        doc = existing.scalar_one_or_none()
        if not doc:
            doc = Document(
                id=str(uuid.uuid4()),
                source_type=document_source.get("source_type", "paste"),
                source_ref=document_source.get("source_ref"),
                raw_content=value,
                content_hash=content_hash,
                size_bytes=len(value.encode()),
            )
            db.add(doc)
        doc_id = doc.id

    # Embed in Qdrant
    point_id = await vector_service.upsert_entry(qdrant, entry_id, key, tags, value)

    entry = VaultEntry(
        id=entry_id,
        key=key,
        value=value,
        tags=tags,
        document_id=doc_id,
        qdrant_point_id=point_id,
        version=1,
    )
    db.add(entry)

    # Save initial version
    await version_service.save_version(db, entry_id, value, tags)

    await event_service.log_event(
        db, "entry.created", entry_id, {"key": key, "tags": tags}
    )
    await db.commit()
    return entry


async def update_entry(
    db: AsyncSession,
    qdrant: AsyncQdrantClient,
    entry_id: str,
    value: str | None = None,
    tags: list[str] | None = None,
) -> VaultEntry | None:
    entry = await get_entry(db, entry_id)
    if not entry:
        return None

    changed = {}
    if value is not None and value != entry.value:
        changed["value"] = {"old": entry.value[:100], "new": value[:100]}
        entry.value = value
    if tags is not None and tags != entry.tags:
        changed["tags"] = {"old": entry.tags, "new": tags}
        entry.tags = tags

    if changed:
        # Bump version
        entry.version = (entry.version or 0) + 1
        await version_service.save_version(db, entry.id, entry.value, entry.tags)

        # Re-embed
        if entry.qdrant_point_id:
            await vector_service.delete_entry(qdrant, entry.qdrant_point_id)
        point_id = await vector_service.upsert_entry(
            qdrant, entry.id, entry.key, entry.tags, entry.value
        )
        entry.qdrant_point_id = point_id

        await event_service.log_event(db, "entry.updated", entry_id, changed)
        await db.commit()

    return entry


async def delete_entry(
    db: AsyncSession, qdrant: AsyncQdrantClient, entry_id: str
) -> bool:
    entry = await get_entry(db, entry_id)
    if not entry:
        return False

    # Remove from Qdrant
    if entry.qdrant_point_id:
        await vector_service.delete_entry(qdrant, entry.qdrant_point_id)

    # Remove pins
    await db.execute(sa_delete(PinnedEntry).where(PinnedEntry.entry_id == entry_id))

    await event_service.log_event(
        db, "entry.deleted", entry_id, {"key": entry.key}
    )
    await db.delete(entry)
    await db.commit()
    return True


# ── Bulk Operations ──────────────────────────────────────────────

async def bulk_delete(
    db: AsyncSession, qdrant: AsyncQdrantClient, entry_ids: list[str]
) -> int:
    count = 0
    for eid in entry_ids:
        if await delete_entry(db, qdrant, eid):
            count += 1
    return count


async def bulk_tag(
    db: AsyncSession, qdrant: AsyncQdrantClient, entry_ids: list[str], add_tags: list[str], remove_tags: list[str]
) -> int:
    count = 0
    for eid in entry_ids:
        entry = await get_entry(db, eid)
        if not entry:
            continue
        new_tags = list(set(entry.tags + add_tags) - set(remove_tags))
        if new_tags != entry.tags:
            await update_entry(db, qdrant, eid, tags=new_tags)
            count += 1
    return count


# ── Export ────────────────────────────────────────────────────────

async def export_entries(db: AsyncSession, fmt: str = "json", entry_ids: list[str] | None = None) -> str:
    if entry_ids:
        result = await db.execute(
            select(VaultEntry).where(VaultEntry.id.in_(entry_ids))
        )
    else:
        result = await db.execute(
            select(VaultEntry).order_by(VaultEntry.created_at.desc())
        )
    entries = list(result.scalars().all())

    if fmt == "csv":
        output = io.StringIO()
        writer = csv.writer(output)
        writer.writerow(["id", "key", "value", "tags", "created_at", "updated_at", "version"])
        for e in entries:
            writer.writerow([e.id, e.key, e.value, "|".join(e.tags), e.created_at.isoformat(), e.updated_at.isoformat(), e.version])
        return output.getvalue()
    else:
        return json.dumps([
            {
                "id": e.id, "key": e.key, "value": e.value,
                "tags": e.tags, "version": e.version,
                "created_at": e.created_at.isoformat(),
                "updated_at": e.updated_at.isoformat(),
            }
            for e in entries
        ], indent=2)


# ── Pins ──────────────────────────────────────────────────────────

async def list_pinned(db: AsyncSession) -> list[str]:
    result = await db.execute(select(PinnedEntry.entry_id))
    return [row[0] for row in result.all()]


async def pin_entry(db: AsyncSession, entry_id: str) -> bool:
    existing = await db.execute(
        select(PinnedEntry).where(PinnedEntry.entry_id == entry_id)
    )
    if existing.scalar_one_or_none():
        return False
    db.add(PinnedEntry(entry_id=entry_id))
    await event_service.log_event(db, "entry.pinned", entry_id)
    await db.commit()
    return True


async def unpin_entry(db: AsyncSession, entry_id: str) -> bool:
    result = await db.execute(
        sa_delete(PinnedEntry).where(PinnedEntry.entry_id == entry_id)
    )
    if result.rowcount == 0:
        return False
    await event_service.log_event(db, "entry.unpinned", entry_id)
    await db.commit()
    return True
