"""Ace chat router — Claude proxy with smart context, streaming, rate limiting, and tool use."""

import json

import anthropic
from fastapi import APIRouter, Depends, HTTPException, Request, Query
from sse_starlette.sse import EventSourceResponse
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import ANTHROPIC_API_KEY, ANTHROPIC_MODEL, ACE_MAX_TOKENS
from app.database.session import get_db, SessionLocal
from app.schemas.chat import ChatRequest, ChatResponse, ChatMessageResponse, SessionResponse
from app.services import chat_service, context_builder, event_service, entry_service
from app.services.rate_limiter import check_rate_limit

router = APIRouter(prefix="/api/vault", tags=["ace"])

_client: anthropic.AsyncAnthropic | None = None


def _get_client() -> anthropic.AsyncAnthropic:
    global _client
    if _client is None:
        if not ANTHROPIC_API_KEY:
            raise RuntimeError("ANTHROPIC_API_KEY not configured")
        _client = anthropic.AsyncAnthropic(api_key=ANTHROPIC_API_KEY)
    return _client


# ── Tool definitions for Ace ─────────────────────────────────────
ACE_TOOLS = [
    {
        "name": "create_entry",
        "description": "Create a new vault entry. Use when the user asks to add, store, or save something to the vault.",
        "input_schema": {
            "type": "object",
            "properties": {
                "key": {"type": "string", "description": "Unique key/name for the entry"},
                "value": {"type": "string", "description": "The content to store"},
                "tags": {"type": "array", "items": {"type": "string"}, "description": "Tags for categorization"},
            },
            "required": ["key", "value"],
        },
    },
    {
        "name": "update_entry",
        "description": "Update an existing vault entry's content or tags. Use when the user asks to modify, edit, or change an entry.",
        "input_schema": {
            "type": "object",
            "properties": {
                "key": {"type": "string", "description": "The key of the entry to update"},
                "value": {"type": "string", "description": "New content (omit to keep current)"},
                "tags": {"type": "array", "items": {"type": "string"}, "description": "New tags (omit to keep current)"},
            },
            "required": ["key"],
        },
    },
    {
        "name": "delete_entry",
        "description": "Delete a vault entry. Use when the user asks to remove or delete an entry.",
        "input_schema": {
            "type": "object",
            "properties": {
                "key": {"type": "string", "description": "The key of the entry to delete"},
            },
            "required": ["key"],
        },
    },
]


async def _execute_tool(tool_name: str, tool_input: dict, db: AsyncSession, qdrant) -> str:
    """Execute a tool call from Ace and return a result string."""
    if tool_name == "create_entry":
        existing = await entry_service.get_entry_by_key(db, tool_input["key"])
        if existing:
            return f"Entry '{tool_input['key']}' already exists. Use update_entry to modify it."
        entry = await entry_service.create_entry(
            db, qdrant, tool_input["key"], tool_input["value"],
            tool_input.get("tags", [])
        )
        return f"Created entry '{entry.key}' (id: {entry.id})"

    elif tool_name == "update_entry":
        entry = await entry_service.get_entry_by_key(db, tool_input["key"])
        if not entry:
            return f"Entry '{tool_input['key']}' not found."
        updated = await entry_service.update_entry(
            db, qdrant, entry.id,
            tool_input.get("value"), tool_input.get("tags")
        )
        return f"Updated entry '{updated.key}' (version {updated.version})"

    elif tool_name == "delete_entry":
        entry = await entry_service.get_entry_by_key(db, tool_input["key"])
        if not entry:
            return f"Entry '{tool_input['key']}' not found."
        await entry_service.delete_entry(db, qdrant, entry.id)
        return f"Deleted entry '{tool_input['key']}'"

    return f"Unknown tool: {tool_name}"


@router.post("/ace/chat", response_model=ChatResponse)
async def ace_chat(body: ChatRequest, request: Request, db: AsyncSession = Depends(get_db)):
    await check_rate_limit(request)

    if not body.text.strip():
        raise HTTPException(400, "Message cannot be empty")

    # Get or create session
    session_id = body.session_id
    if session_id:
        session = await chat_service.get_session(db, session_id)
        if not session:
            raise HTTPException(404, "Session not found")
    else:
        title = body.text[:60].strip()
        session = await chat_service.create_session(db, title)
        session_id = session.id

    # Persist user message
    await chat_service.add_message(db, session_id, "user", body.text)

    # Build context from pinned + vector-retrieved entries
    system_prompt = await context_builder.build_context(
        db, request.app.state.qdrant, body.text
    )

    # Get conversation history
    messages = await chat_service.get_messages(db, session_id)
    api_messages = [{"role": m.role, "content": m.text} for m in messages]

    # Call Claude with tools
    try:
        client = _get_client()
        response = await client.messages.create(
            model=ANTHROPIC_MODEL,
            max_tokens=ACE_MAX_TOKENS,
            system=system_prompt,
            messages=api_messages,
            tools=ACE_TOOLS,
        )

        # Handle tool use loop (max 3 rounds)
        rounds = 0
        while response.stop_reason == "tool_use" and rounds < 3:
            rounds += 1
            tool_results = []
            text_parts = []

            for block in response.content:
                if block.type == "text":
                    text_parts.append(block.text)
                elif block.type == "tool_use":
                    result = await _execute_tool(
                        block.name, block.input, db, request.app.state.qdrant
                    )
                    tool_results.append({
                        "type": "tool_result",
                        "tool_use_id": block.id,
                        "content": result,
                    })

            # Add assistant message and tool results to conversation
            api_messages.append({"role": "assistant", "content": response.content})
            api_messages.append({"role": "user", "content": tool_results})

            response = await client.messages.create(
                model=ANTHROPIC_MODEL,
                max_tokens=ACE_MAX_TOKENS,
                system=system_prompt,
                messages=api_messages,
                tools=ACE_TOOLS,
            )

        reply = "".join(
            block.text for block in response.content if block.type == "text"
        ) or "Done."
    except Exception as e:
        reply = f"Error: {str(e)}"

    # Persist assistant reply
    await chat_service.add_message(db, session_id, "assistant", reply)
    await event_service.log_event(db, "chat.message", session_id)
    await db.commit()

    # Return full conversation
    all_messages = await chat_service.get_messages(db, session_id)
    return ChatResponse(
        session_id=session_id,
        reply=reply,
        messages=[ChatMessageResponse.model_validate(m) for m in all_messages],
    )


# ── Streaming endpoint ───────────────────────────────────────────

@router.post("/ace/chat/stream")
async def ace_chat_stream(body: ChatRequest, request: Request, db: AsyncSession = Depends(get_db)):
    await check_rate_limit(request)

    if not body.text.strip():
        raise HTTPException(400, "Message cannot be empty")

    session_id = body.session_id
    if session_id:
        session = await chat_service.get_session(db, session_id)
        if not session:
            raise HTTPException(404, "Session not found")
    else:
        title = body.text[:60].strip()
        session = await chat_service.create_session(db, title)
        session_id = session.id

    await chat_service.add_message(db, session_id, "user", body.text)

    system_prompt = await context_builder.build_context(
        db, request.app.state.qdrant, body.text
    )

    messages = await chat_service.get_messages(db, session_id)
    api_messages = [{"role": m.role, "content": m.text} for m in messages]

    await db.commit()

    async def generate():
        full_reply = ""
        try:
            client = _get_client()
            yield {"event": "start", "data": json.dumps({"session_id": session_id})}

            async with client.messages.stream(
                model=ANTHROPIC_MODEL,
                max_tokens=ACE_MAX_TOKENS,
                system=system_prompt,
                messages=api_messages,
            ) as stream:
                async for text in stream.text_stream:
                    full_reply += text
                    yield {"event": "text", "data": text}

            yield {"event": "done", "data": json.dumps({"session_id": session_id})}
        except Exception as e:
            full_reply = f"Error: {str(e)}"
            yield {"event": "error", "data": str(e)}

        # Persist the complete reply
        async with SessionLocal() as persist_db:
            await chat_service.add_message(persist_db, session_id, "assistant", full_reply)
            await event_service.log_event(persist_db, "chat.message", session_id)
            await persist_db.commit()

    return EventSourceResponse(generate())


# ── Sessions ─────────────────────────────────────────────────────

@router.get("/chat/sessions", response_model=list[SessionResponse])
async def list_sessions(db: AsyncSession = Depends(get_db)):
    sessions = await chat_service.list_sessions(db)
    return [SessionResponse.model_validate(s) for s in sessions]


@router.get("/chat/sessions/{session_id}/messages", response_model=list[ChatMessageResponse])
async def get_session_messages(session_id: str, db: AsyncSession = Depends(get_db)):
    session = await chat_service.get_session(db, session_id)
    if not session:
        raise HTTPException(404, "Session not found")
    messages = await chat_service.get_messages(db, session_id)
    return [ChatMessageResponse.model_validate(m) for m in messages]


@router.delete("/chat/sessions/{session_id}", status_code=204)
async def delete_session(session_id: str, db: AsyncSession = Depends(get_db)):
    deleted = await chat_service.delete_session(db, session_id)
    if not deleted:
        raise HTTPException(404, "Session not found")
