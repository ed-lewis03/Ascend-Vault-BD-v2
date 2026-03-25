"""GitHub connections router."""

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from sqlalchemy.ext.asyncio import AsyncSession

from app.database.session import get_db
from app.schemas.github import GitHubRepoConnect, GitHubRepoResponse, GitHubImportRequest
from app.schemas.entries import EntryResponse
from app.services import github_service, entry_service

router = APIRouter(prefix="/api/vault/github", tags=["github"])


@router.get("/repos", response_model=list[GitHubRepoResponse])
async def list_repos(db: AsyncSession = Depends(get_db)):
    return await github_service.list_repos(db)


@router.post("/repos", response_model=GitHubRepoResponse, status_code=201)
async def connect_repo(body: GitHubRepoConnect, db: AsyncSession = Depends(get_db)):
    try:
        conn = await github_service.connect_repo(db, body.owner, body.repo, body.pat)
    except ValueError as e:
        raise HTTPException(400, str(e))
    return {
        "id": conn.id,
        "owner": conn.owner,
        "repo": conn.repo,
        "pat_masked": f"····{body.pat[-4:]}",
        "added_at": conn.added_at,
    }


@router.delete("/repos/{repo_id}", status_code=204)
async def disconnect_repo(repo_id: int, db: AsyncSession = Depends(get_db)):
    deleted = await github_service.disconnect_repo(db, repo_id)
    if not deleted:
        raise HTTPException(404, "Repo not found")


@router.get("/repos/{repo_id}/tree")
async def browse_tree(repo_id: int, path: str = Query(""), db: AsyncSession = Depends(get_db)):
    try:
        return await github_service.browse_tree(db, repo_id, path)
    except ValueError as e:
        raise HTTPException(400, str(e))


@router.get("/repos/{repo_id}/file")
async def get_file(repo_id: int, path: str = Query(...), db: AsyncSession = Depends(get_db)):
    try:
        return await github_service.get_file_content(db, repo_id, path)
    except ValueError as e:
        raise HTTPException(400, str(e))


@router.post("/repos/{repo_id}/sync")
async def sync_repo(repo_id: int, request: Request, db: AsyncSession = Depends(get_db)):
    """Auto-import all text files from a connected repo into vault entries."""
    try:
        result = await github_service.sync_repo(db, request.app.state.qdrant, repo_id)
    except ValueError as e:
        raise HTTPException(400, str(e))
    return result


@router.post("/repos/{repo_id}/import", response_model=EntryResponse, status_code=201)
async def import_file(
    repo_id: int,
    body: GitHubImportRequest,
    request: Request,
    db: AsyncSession = Depends(get_db),
):
    try:
        file_data = await github_service.get_file_content(db, repo_id, body.path)
    except ValueError as e:
        raise HTTPException(400, str(e))

    repo = await github_service.get_repo(db, repo_id)
    key = body.key or f"{repo.owner}/{repo.repo}:{body.path}"
    tags = body.tags or ["github", f"{repo.owner}/{repo.repo}"]

    existing = await entry_service.get_entry_by_key(db, key)
    if existing:
        raise HTTPException(400, f"Entry with key '{key}' already exists")

    return await entry_service.create_entry(
        db,
        request.app.state.qdrant,
        key,
        file_data["content"],
        tags,
        document_source={"source_type": "github", "source_ref": f"{repo.owner}/{repo.repo}/{body.path}"},
    )
