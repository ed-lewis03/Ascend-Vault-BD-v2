"""Chat session and message persistence."""

import uuid

from sqlalchemy import select, delete as sa_delete
from sqlalchemy.ext.asyncio import AsyncSession

from app.database.models import ChatSession, ChatMessage
from app.services import event_service


async def list_sessions(db: AsyncSession) -> list[ChatSession]:
    result = await db.execute(
        select(ChatSession).order_by(ChatSession.updated_at.desc())
    )
    return list(result.scalars().all())


async def get_session(db: AsyncSession, session_id: str) -> ChatSession | None:
    result = await db.execute(
        select(ChatSession).where(ChatSession.id == session_id)
    )
    return result.scalar_one_or_none()


async def create_session(db: AsyncSession, title: str | None = None) -> ChatSession:
    session = ChatSession(id=str(uuid.uuid4()), title=title)
    db.add(session)
    await db.flush()
    return session


async def get_messages(db: AsyncSession, session_id: str) -> list[ChatMessage]:
    result = await db.execute(
        select(ChatMessage)
        .where(ChatMessage.session_id == session_id)
        .order_by(ChatMessage.created_at.asc())
    )
    return list(result.scalars().all())


async def add_message(
    db: AsyncSession, session_id: str, role: str, text: str
) -> ChatMessage:
    msg = ChatMessage(session_id=session_id, role=role, text=text)
    db.add(msg)
    await db.flush()
    return msg


async def delete_session(db: AsyncSession, session_id: str) -> bool:
    session = await get_session(db, session_id)
    if not session:
        return False
    await db.execute(
        sa_delete(ChatMessage).where(ChatMessage.session_id == session_id)
    )
    await db.delete(session)
    await event_service.log_event(db, "chat.session_deleted", session_id)
    await db.commit()
    return True
