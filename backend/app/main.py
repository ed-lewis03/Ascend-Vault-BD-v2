"""Ascend Vault API — FastAPI application."""

from contextlib import asynccontextmanager

import redis.asyncio as aioredis
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from qdrant_client import AsyncQdrantClient
from qdrant_client.models import Distance, VectorParams
from sqlalchemy import text

from app import config
from app.database.models import Base
from app.database.session import engine
from app.routers import entries, ace, github, events, auth


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Create tables
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
        await conn.execute(text("SELECT 1"))

    # Init Qdrant collection
    qdrant = AsyncQdrantClient(host=config.QDRANT_HOST, port=config.QDRANT_PORT)
    collections = await qdrant.get_collections()
    names = [c.name for c in collections.collections]
    if config.QDRANT_COLLECTION not in names:
        await qdrant.create_collection(
            collection_name=config.QDRANT_COLLECTION,
            vectors_config=VectorParams(size=config.VECTOR_DIM, distance=Distance.COSINE),
        )
    app.state.qdrant = qdrant

    # Init Redis
    app.state.redis = aioredis.from_url(config.REDIS_URL, decode_responses=True)

    yield

    # Cleanup
    await app.state.redis.aclose()
    await qdrant.close()
    await engine.dispose()


app = FastAPI(title="Ascend Vault", version="0.1.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/api/vault/health")
async def health():
    checks = {"postgres": False, "redis": False, "qdrant": False}

    # Postgres
    try:
        async with engine.begin() as conn:
            await conn.execute(text("SELECT 1"))
        checks["postgres"] = True
    except Exception:
        pass

    # Redis
    try:
        await app.state.redis.ping()
        checks["redis"] = True
    except Exception:
        pass

    # Qdrant
    try:
        await app.state.qdrant.get_collections()
        checks["qdrant"] = True
    except Exception:
        pass

    healthy = all(checks.values())
    return {"status": "ok" if healthy else "degraded", "checks": checks}


app.include_router(auth.router)
app.include_router(entries.router)
app.include_router(ace.router)
app.include_router(github.router)
app.include_router(events.router)
