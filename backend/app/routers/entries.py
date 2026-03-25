"""Vault entries + pins + bulk + export + upload + versioning router."""

import hashlib
import uuid

from fastapi import APIRouter, Depends, HTTPException, Query, Request, UploadFile, File, Form
from fastapi.responses import PlainTextResponse
from sqlalchemy.ext.asyncio import AsyncSession

from app.database.session import get_db
from app.schemas.entries import (
    EntryCreate, EntryUpdate, EntryResponse, EntrySearchResult,
    BulkDeleteRequest, BulkTagRequest, BulkResponse, VersionResponse,
)
from app.services import entry_service, vector_service, version_service, cache_service
from app.config import CONTEXT_TOP_K, CONTEXT_SCORE_THRESHOLD, MAX_UPLOAD_SIZE_MB

router = APIRouter(prefix="/api/vault", tags=["entries"])


@router.get("/entries", response_model=list[EntryResponse])
async def list_entries(search: str | None = Query(None), request: Request = None, db: AsyncSession = Depends(get_db)):
    # Check cache
    cached = await cache_service.get_cached_entries(request.app.state.redis, search)
    if cached:
        return cached
    entries = await entry_service.list_entries(db, search)
    result = [EntryResponse.model_validate(e).model_dump(mode="json") for e in entries]
    await cache_service.set_cached_entries(request.app.state.redis, result, search)
    return result


@router.post("/entries", response_model=EntryResponse, status_code=201)
async def create_entry(body: EntryCreate, request: Request, db: AsyncSession = Depends(get_db)):
    existing = await entry_service.get_entry_by_key(db, body.key)
    if existing:
        raise HTTPException(400, f"Entry with key '{body.key}' already exists")
    entry = await entry_service.create_entry(
        db, request.app.state.qdrant, body.key, body.value, body.tags, body.document_source
    )
    await cache_service.invalidate_entries_cache(request.app.state.redis)
    return entry


@router.get("/entries/{entry_id}", response_model=EntryResponse)
async def get_entry(entry_id: str, db: AsyncSession = Depends(get_db)):
    entry = await entry_service.get_entry(db, entry_id)
    if not entry:
        raise HTTPException(404, "Entry not found")
    return entry


@router.put("/entries/{entry_id}", response_model=EntryResponse)
async def update_entry(entry_id: str, body: EntryUpdate, request: Request, db: AsyncSession = Depends(get_db)):
    entry = await entry_service.update_entry(
        db, request.app.state.qdrant, entry_id, body.value, body.tags
    )
    if not entry:
        raise HTTPException(404, "Entry not found")
    await cache_service.invalidate_entries_cache(request.app.state.redis)
    return entry


@router.delete("/entries/{entry_id}", status_code=204)
async def delete_entry(entry_id: str, request: Request, db: AsyncSession = Depends(get_db)):
    deleted = await entry_service.delete_entry(db, request.app.state.qdrant, entry_id)
    if not deleted:
        raise HTTPException(404, "Entry not found")
    await cache_service.invalidate_entries_cache(request.app.state.redis)


@router.get("/entries/search/semantic", response_model=list[EntrySearchResult])
async def semantic_search(
    q: str = Query(...),
    top_k: int = Query(CONTEXT_TOP_K),
    request: Request = None,
):
    return await vector_service.search_similar(
        request.app.state.qdrant, q, top_k, CONTEXT_SCORE_THRESHOLD
    )


# ── Versioning ───────────────────────────────────────────────────

@router.get("/entries/{entry_id}/versions", response_model=list[VersionResponse])
async def list_versions(entry_id: str, db: AsyncSession = Depends(get_db)):
    entry = await entry_service.get_entry(db, entry_id)
    if not entry:
        raise HTTPException(404, "Entry not found")
    return await version_service.list_versions(db, entry_id)


@router.get("/entries/{entry_id}/versions/{version}", response_model=VersionResponse)
async def get_version(entry_id: str, version: int, db: AsyncSession = Depends(get_db)):
    v = await version_service.get_version(db, entry_id, version)
    if not v:
        raise HTTPException(404, "Version not found")
    return v


@router.post("/entries/{entry_id}/revert/{version}", response_model=EntryResponse)
async def revert_to_version(entry_id: str, version: int, request: Request, db: AsyncSession = Depends(get_db)):
    v = await version_service.get_version(db, entry_id, version)
    if not v:
        raise HTTPException(404, "Version not found")
    entry = await entry_service.update_entry(
        db, request.app.state.qdrant, entry_id, v.value, v.tags
    )
    await cache_service.invalidate_entries_cache(request.app.state.redis)
    return entry


# ── Bulk Operations ──────────────────────────────────────────────

@router.post("/entries/bulk/delete", response_model=BulkResponse)
async def bulk_delete(body: BulkDeleteRequest, request: Request, db: AsyncSession = Depends(get_db)):
    count = await entry_service.bulk_delete(db, request.app.state.qdrant, body.entry_ids)
    await cache_service.invalidate_entries_cache(request.app.state.redis)
    return {"affected": count}


@router.post("/entries/bulk/tag", response_model=BulkResponse)
async def bulk_tag(body: BulkTagRequest, request: Request, db: AsyncSession = Depends(get_db)):
    count = await entry_service.bulk_tag(
        db, request.app.state.qdrant, body.entry_ids, body.add_tags, body.remove_tags
    )
    await cache_service.invalidate_entries_cache(request.app.state.redis)
    return {"affected": count}


# ── Export ────────────────────────────────────────────────────────

@router.get("/entries/export/{fmt}")
async def export_entries(fmt: str, entry_ids: str | None = Query(None), db: AsyncSession = Depends(get_db)):
    if fmt not in ("json", "csv"):
        raise HTTPException(400, "Format must be json or csv")
    ids = entry_ids.split(",") if entry_ids else None
    content = await entry_service.export_entries(db, fmt, ids)
    media = "application/json" if fmt == "json" else "text/csv"
    return PlainTextResponse(content, media_type=media, headers={
        "Content-Disposition": f"attachment; filename=vault-export.{fmt}"
    })


# ── File Upload ──────────────────────────────────────────────────

@router.post("/entries/upload", response_model=EntryResponse, status_code=201)
async def upload_file(
    request: Request,
    file: UploadFile = File(...),
    key: str = Form(None),
    tags: str = Form(""),
    db: AsyncSession = Depends(get_db),
):
    content = await file.read()
    if len(content) > MAX_UPLOAD_SIZE_MB * 1024 * 1024:
        raise HTTPException(413, f"File too large (max {MAX_UPLOAD_SIZE_MB}MB)")

    # Try binary document parsing first
    from app.services.doc_parser import can_parse, parse_file
    filename = file.filename or ""
    if can_parse(filename):
        try:
            text = parse_file(filename, content)
            if not text.strip():
                raise HTTPException(400, f"No text content extracted from {filename}")
        except HTTPException:
            raise
        except Exception as e:
            raise HTTPException(400, f"Failed to parse {filename}: {str(e)}")
    else:
        try:
            text = content.decode("utf-8")
        except UnicodeDecodeError:
            raise HTTPException(400, "Binary files not supported — upload docx, pptx, pdf, xlsx, or text files")

    entry_key = key or file.filename or f"upload-{uuid.uuid4().hex[:8]}"
    tag_list = [t.strip() for t in tags.split(",") if t.strip()] if tags else ["upload"]

    existing = await entry_service.get_entry_by_key(db, entry_key)
    if existing:
        raise HTTPException(400, f"Entry with key '{entry_key}' already exists")

    entry = await entry_service.create_entry(
        db, request.app.state.qdrant, entry_key, text, tag_list,
        document_source={"source_type": "upload", "source_ref": file.filename},
    )
    await cache_service.invalidate_entries_cache(request.app.state.redis)
    return entry


# ── Pins ──────────────────────────────────────────────────────────

@router.get("/pins", response_model=list[str])
async def list_pins(db: AsyncSession = Depends(get_db)):
    return await entry_service.list_pinned(db)


@router.post("/pins/{entry_id}", status_code=201)
async def pin_entry(entry_id: str, db: AsyncSession = Depends(get_db)):
    entry = await entry_service.get_entry(db, entry_id)
    if not entry:
        raise HTTPException(404, "Entry not found")
    pinned = await entry_service.pin_entry(db, entry_id)
    if not pinned:
        raise HTTPException(409, "Already pinned")
    return {"pinned": entry_id}


@router.delete("/pins/{entry_id}", status_code=204)
async def unpin_entry(entry_id: str, db: AsyncSession = Depends(get_db)):
    unpinned = await entry_service.unpin_entry(db, entry_id)
    if not unpinned:
        raise HTTPException(404, "Not pinned")
