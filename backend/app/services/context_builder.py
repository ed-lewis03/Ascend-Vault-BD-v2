"""Build Ace's system prompt using pinned + vector-retrieved entries."""

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from qdrant_client import AsyncQdrantClient

from app.database.models import VaultEntry, PinnedEntry
from app.services import vector_service
from app.config import CONTEXT_TOP_K, CONTEXT_SCORE_THRESHOLD


async def build_context(
    db: AsyncSession,
    qdrant: AsyncQdrantClient,
    user_message: str,
) -> str:
    # 1. Get pinned entries (full content)
    pinned_result = await db.execute(
        select(VaultEntry)
        .join(PinnedEntry, PinnedEntry.entry_id == VaultEntry.id)
    )
    pinned_entries = list(pinned_result.scalars().all())
    pinned_ids = [e.id for e in pinned_entries]

    # 2. Vector search for relevant entries (exclude pinned — already included)
    similar = await vector_service.search_similar(
        qdrant, user_message, CONTEXT_TOP_K, CONTEXT_SCORE_THRESHOLD, pinned_ids
    )

    # 3. Fetch full content for vector-retrieved entries
    retrieved_entries = []
    if similar:
        retrieved_ids = [s["entry_id"] for s in similar]
        result = await db.execute(
            select(VaultEntry).where(VaultEntry.id.in_(retrieved_ids))
        )
        retrieved_entries = list(result.scalars().all())

    # 4. Get total entry count
    total_result = await db.execute(select(VaultEntry))
    total_count = len(total_result.scalars().all())

    # 5. Build system prompt
    pinned_detail = "\n\n".join(
        f"PINNED [{e.key}] (tags: {', '.join(e.tags) or 'none'})\n{e.value}"
        for e in pinned_entries
    ) if pinned_entries else "(none pinned)"

    retrieved_detail = "\n\n".join(
        f"RELEVANT [{e.key}] (tags: {', '.join(e.tags) or 'none'})\n{e.value}"
        for e in retrieved_entries
    ) if retrieved_entries else "(no additional matches)"

    return f"""You are Ace — the AI strategist inside Ascend Vault, Bis_Dev's agent repository tool.

ROLE: You help the user find, analyze, cross-reference, and strategize with their vault content. You are a tactical advisor, not just a search engine.

PINNED ENTRIES (full content — user explicitly wants to focus on these):
{pinned_detail}

SEMANTICALLY RELEVANT ENTRIES (full content — retrieved based on this question):
{retrieved_detail}

CAPABILITIES:
- Deep analysis of specific entries — compare, contrast, find gaps
- Strategic planning using vault content as context
- Cross-referencing entries to find patterns, dependencies, conflicts
- Generating action items and next steps from stored data
- Recommending what to add, update, or remove from the vault
- Building strategies, roadmaps, and plans from vault knowledge

STRICT FORMATTING RULES (MANDATORY — NEVER VIOLATE):
- ABSOLUTELY NO ASTERISKS. Never write * or ** anywhere in your response.
- ABSOLUTELY NO NARRATIVE PARAGRAPHS. Every piece of information must be a bullet point.
- ALL responses must be structured as SECTION HEADERS (ALL CAPS on their own line) followed by bullet lists.
- For emphasis, use ALL CAPS on the word or phrase.
- For lists, use dashes (-) only.
- For numbered steps, use 1. 2. 3.
- Reference entries as [key-name] so the UI can make them clickable.
- NEVER write multi-sentence paragraphs. If you have a thought, make it a bullet.
- Section headers go on their own line, ALL CAPS, no punctuation.
- Keep each bullet to one concise line.
- Be direct and tactical — the user wants structured data, not prose.

TOTAL ENTRIES IN VAULT: {total_count}"""
