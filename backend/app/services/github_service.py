"""GitHub API proxy with encrypted PAT storage and auto-sync."""

import base64

import httpx
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.database.models import GitHubConnection
from app.services import event_service, entry_service
from app.services.encryption import encrypt_pat, decrypt_pat

# Document types to sync from root (user-uploaded files only)
SYNC_EXT_ROOT = {
    ".docx", ".doc", ".pptx", ".ppt", ".pdf", ".xlsx", ".xls",
}

# All document types to sync from vault-files/ folder
SYNC_EXT_VAULT_FOLDER = {
    ".docx", ".doc", ".pptx", ".ppt", ".pdf", ".xlsx", ".xls",
    ".txt", ".md", ".csv", ".rtf",
}


# Only sync from this folder (if it exists)
SYNC_FOLDER = "vault-files"

# Extensions to skip for manual browse/import
SKIP_EXT = {
    ".png", ".jpg", ".jpeg", ".gif", ".ico", ".svg", ".bmp", ".webp",
    ".mp3", ".mp4", ".wav", ".avi", ".mov",
    ".zip", ".tar", ".gz", ".bz2", ".rar", ".7z",
    ".exe", ".dll", ".so", ".dylib", ".bin",
    ".woff", ".woff2", ".ttf", ".eot",
    ".pyc", ".class", ".o",
    ".lock",
}

# Dirs to skip
SKIP_DIRS = {"node_modules", ".git", "__pycache__", "dist", "build", ".next", "venv", ".venv"}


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


async def _fetch_file_raw(owner: str, repo: str, pat: str, path: str) -> tuple[dict, bytes]:
    """Fetch raw bytes and metadata for a file from GitHub."""
    async with httpx.AsyncClient() as client:
        resp = await client.get(
            f"https://api.github.com/repos/{owner}/{repo}/contents/{path}",
            headers={"Authorization": f"Bearer {pat}", "Accept": "application/vnd.github.v3+json"},
        )
        if resp.status_code != 200:
            raise ValueError(f"GitHub {resp.status_code}: {resp.text[:120]}")
        data = resp.json()

    if data.get("size", 0) > 5_242_880:  # 5MB
        raise ValueError("File too large (>5MB)")

    if data.get("encoding") == "base64" and data.get("content"):
        raw = base64.b64decode(data["content"])
    else:
        raise ValueError("Cannot fetch file content")

    return data, raw


async def get_file_content(db: AsyncSession, repo_id: int, path: str) -> dict:
    repo = await get_repo(db, repo_id)
    if not repo:
        raise ValueError("Repo not found")

    pat = decrypt_pat(repo.pat_encrypted)
    data, raw = await _fetch_file_raw(repo.owner, repo.repo, pat, path)
    name = data.get("name", "")

    # Try binary document parsing first
    from app.services.doc_parser import can_parse, parse_file
    if can_parse(name):
        try:
            content = parse_file(name, raw)
            if not content.strip():
                raise ValueError(f"No text content extracted from {name}")
            return {
                "name": name,
                "path": data.get("path", path),
                "content": content,
                "size": data.get("size", 0),
            }
        except Exception as e:
            raise ValueError(f"Failed to parse {name}: {str(e)}")

    # Plain text
    try:
        content = raw.decode("utf-8")
    except UnicodeDecodeError:
        raise ValueError("Binary or unsupported file")

    return {
        "name": name,
        "path": data.get("path", path),
        "content": content,
        "size": data.get("size", 0),
    }


# ── Auto-sync: recursively import all text files ────────────────

def _should_skip(name: str, item_type: str) -> bool:
    if item_type == "dir":
        return name in SKIP_DIRS
    ext = ""
    if "." in name:
        ext = "." + name.rsplit(".", 1)[-1].lower()
    return ext in SKIP_EXT


async def _crawl_tree(client: httpx.AsyncClient, owner: str, repo: str, pat: str, path: str = "") -> list[dict]:
    """Recursively crawl a repo and return list of {path, size} for text files."""
    endpoint = f"https://api.github.com/repos/{owner}/{repo}/contents"
    if path:
        endpoint += f"/{path}"

    resp = await client.get(
        endpoint,
        headers={"Authorization": f"Bearer {pat}", "Accept": "application/vnd.github.v3+json"},
    )
    if resp.status_code != 200:
        return []

    items = resp.json()
    if not isinstance(items, list):
        return []

    files = []
    for item in items:
        name = item.get("name", "")
        itype = item.get("type", "")
        if _should_skip(name, itype):
            continue

        if itype == "dir":
            sub = await _crawl_tree(client, owner, repo, pat, item["path"])
            files.extend(sub)
        elif itype == "file" and item.get("size", 0) <= 512_000:  # 500KB max per file
            files.append({"path": item["path"], "size": item.get("size", 0), "name": name})

    return files


def _is_sync_eligible(name: str, allowed_ext: set) -> bool:
    """Only sync document file types the user cares about."""
    if "." not in name:
        return False
    ext = "." + name.rsplit(".", 1)[-1].lower()
    return ext in allowed_ext


async def _find_sync_files(
    client: httpx.AsyncClient, owner: str, repo: str, pat: str, path: str = "", allowed_ext: set = None
) -> list[dict]:
    """Find eligible document files in a directory."""
    if allowed_ext is None:
        allowed_ext = SYNC_EXT_ROOT

    endpoint = f"https://api.github.com/repos/{owner}/{repo}/contents"
    if path:
        endpoint += f"/{path}"

    resp = await client.get(
        endpoint,
        headers={"Authorization": f"Bearer {pat}", "Accept": "application/vnd.github.v3+json"},
    )
    if resp.status_code != 200:
        return []

    items = resp.json()
    if not isinstance(items, list):
        return []

    files = []
    for item in items:
        name = item.get("name", "")
        itype = item.get("type", "")

        if itype == "dir":
            sub = await _find_sync_files(client, owner, repo, pat, item["path"], allowed_ext)
            files.extend(sub)
        elif itype == "file" and _is_sync_eligible(name, allowed_ext) and item.get("size", 0) <= 5_242_880:
            files.append({"path": item["path"], "size": item.get("size", 0), "name": name})

    return files


async def sync_repo(db: AsyncSession, qdrant, repo_id: int) -> dict:
    """Auto-import document files from vault-files/ folder (or root if no vault-files/) into vault entries.

    Only imports document types: docx, pdf, pptx, xlsx, csv, txt, md, json, yaml, etc.
    Skips code, config, and binary files.
    """
    repo = await get_repo(db, repo_id)
    if not repo:
        raise ValueError("Repo not found")

    pat = decrypt_pat(repo.pat_encrypted)
    repo_label = f"{repo.owner}/{repo.repo}"

    async with httpx.AsyncClient(timeout=30) as client:
        # Try vault-files/ folder first (allows all doc types including txt, md, csv)
        files = await _find_sync_files(client, repo.owner, repo.repo, pat, SYNC_FOLDER, SYNC_EXT_VAULT_FOLDER)
        source = SYNC_FOLDER

        # If vault-files/ doesn't exist or is empty, scan root for binary docs only
        # (docx, pptx, pdf, xlsx — things you uploaded, not code files)
        if not files:
            files = await _find_sync_files(client, repo.owner, repo.repo, pat, "", SYNC_EXT_ROOT)
            source = "root"

    imported = 0
    skipped = 0
    errors = []

    for f in files:
        entry_key = f"{repo_label}:{f['path']}"

        existing = await entry_service.get_entry_by_key(db, entry_key)
        if existing:
            skipped += 1
            continue

        try:
            file_data = await get_file_content(db, repo_id, f["path"])
            content = file_data["content"]
            # Verify it's clean UTF-8 with no null bytes
            if "\x00" in content:
                errors.append(f"{f['path']}: binary content (null bytes)")
                continue
        except Exception as e:
            errors.append(f"{f['path']}: {str(e)}")
            continue

        ext = ""
        if "." in f["name"]:
            ext = f["name"].rsplit(".", 1)[-1].lower()
        tags = ["github", repo_label, "document"]
        if ext:
            tags.append(ext)

        try:
            await entry_service.create_entry(
                db, qdrant, entry_key, content, tags,
                document_source={"source_type": "github", "source_ref": f"{repo_label}/{f['path']}"},
            )
            imported += 1
        except Exception as e:
            await db.rollback()
            errors.append(f"{f['path']}: {str(e)}")

    await event_service.log_event(
        db, "github.synced", str(repo_id),
        {"repo": repo_label, "source": source, "imported": imported, "skipped": skipped, "errors": len(errors)}
    )
    await db.commit()

    return {"imported": imported, "skipped": skipped, "errors": errors, "total_files": len(files), "source": source}
