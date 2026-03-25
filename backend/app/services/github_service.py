"""GitHub API proxy with encrypted PAT storage."""

import httpx
from sqlalchemy import select, delete as sa_delete
from sqlalchemy.ext.asyncio import AsyncSession

from app.database.models import GitHubConnection
from app.services import event_service
from app.services.encryption import encrypt_pat, decrypt_pat


async def list_repos(db: AsyncSession) -> list[dict]:
    result = await db.execute(
        select(GitHubConnection).order_by(GitHubConnection.added_at.desc())
    )
    repos = result.scalars().all()
    return [
        {
            "id": r.id,
            "owner": r.owner,
            "repo": r.repo,
            "pat_masked": f"····{decrypt_pat(r.pat_encrypted)[-4:]}",
            "added_at": r.added_at,
        }
        for r in repos
    ]


async def get_repo(db: AsyncSession, repo_id: int) -> GitHubConnection | None:
    result = await db.execute(
        select(GitHubConnection).where(GitHubConnection.id == repo_id)
    )
    return result.scalar_one_or_none()


async def connect_repo(
    db: AsyncSession, owner: str, repo: str, pat: str
) -> GitHubConnection:
    # Validate the PAT works
    async with httpx.AsyncClient() as client:
        resp = await client.get(
            f"https://api.github.com/repos/{owner}/{repo}",
            headers={"Authorization": f"Bearer {pat}", "Accept": "application/vnd.github.v3+json"},
        )
        if resp.status_code != 200:
            raise ValueError(f"GitHub {resp.status_code}: {resp.text[:120]}")

    conn = GitHubConnection(
        owner=owner,
        repo=repo,
        pat_encrypted=encrypt_pat(pat),
    )
    db.add(conn)
    await event_service.log_event(
        db, "github.connected", None, {"owner": owner, "repo": repo}
    )
    await db.commit()
    return conn


async def disconnect_repo(db: AsyncSession, repo_id: int) -> bool:
    repo = await get_repo(db, repo_id)
    if not repo:
        return False
    await event_service.log_event(
        db, "github.disconnected", None, {"owner": repo.owner, "repo": repo.repo}
    )
    await db.delete(repo)
    await db.commit()
    return True


async def browse_tree(db: AsyncSession, repo_id: int, path: str = "") -> list[dict]:
    repo = await get_repo(db, repo_id)
    if not repo:
        raise ValueError("Repo not found")

    pat = decrypt_pat(repo.pat_encrypted)
    endpoint = f"/repos/{repo.owner}/{repo.repo}/contents"
    if path:
        endpoint += f"/{path}"

    async with httpx.AsyncClient() as client:
        resp = await client.get(
            f"https://api.github.com{endpoint}",
            headers={"Authorization": f"Bearer {pat}", "Accept": "application/vnd.github.v3+json"},
        )
        if resp.status_code != 200:
            raise ValueError(f"GitHub {resp.status_code}: {resp.text[:120]}")
        return resp.json()


async def get_file_content(db: AsyncSession, repo_id: int, path: str) -> dict:
    repo = await get_repo(db, repo_id)
    if not repo:
        raise ValueError("Repo not found")

    pat = decrypt_pat(repo.pat_encrypted)

    async with httpx.AsyncClient() as client:
        resp = await client.get(
            f"https://api.github.com/repos/{repo.owner}/{repo.repo}/contents/{path}",
            headers={"Authorization": f"Bearer {pat}", "Accept": "application/vnd.github.v3+json"},
        )
        if resp.status_code != 200:
            raise ValueError(f"GitHub {resp.status_code}: {resp.text[:120]}")
        data = resp.json()

    if data.get("size", 0) > 1048576:
        raise ValueError("File too large (>1MB)")

    import base64
    content = ""
    if data.get("encoding") == "base64" and data.get("content"):
        content = base64.b64decode(data["content"]).decode("utf-8", errors="replace")
    elif data.get("content"):
        content = data["content"]
    else:
        raise ValueError("Binary or unsupported file")

    return {
        "name": data.get("name", ""),
        "path": data.get("path", path),
        "content": content,
        "size": data.get("size", 0),
    }
