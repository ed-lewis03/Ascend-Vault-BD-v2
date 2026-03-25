"""Qdrant vector operations with fastembed."""

import uuid
from typing import Any

from fastembed import TextEmbedding
from qdrant_client import AsyncQdrantClient
from qdrant_client.models import PointStruct, Filter, FieldCondition, MatchValue

from app.config import QDRANT_COLLECTION, EMBEDDING_MODEL

_model: TextEmbedding | None = None


def _get_model() -> TextEmbedding:
    global _model
    if _model is None:
        _model = TextEmbedding(model_name=EMBEDDING_MODEL)
    return _model


def _embed_text(text: str) -> list[float]:
    model = _get_model()
    embeddings = list(model.embed([text]))
    return embeddings[0].tolist()


def _build_embed_text(key: str, tags: list[str], value: str) -> str:
    return f"{key} {' '.join(tags)} {value}"


async def upsert_entry(
    qdrant: AsyncQdrantClient,
    entry_id: str,
    key: str,
    tags: list[str],
    value: str,
) -> str:
    text = _build_embed_text(key, tags, value)
    vector = _embed_text(text)
    point_id = str(uuid.uuid4())
    await qdrant.upsert(
        collection_name=QDRANT_COLLECTION,
        points=[
            PointStruct(
                id=point_id,
                vector=vector,
                payload={"entry_id": entry_id, "key": key, "tags": tags},
            )
        ],
    )
    return point_id


async def delete_entry(qdrant: AsyncQdrantClient, point_id: str) -> None:
    await qdrant.delete(
        collection_name=QDRANT_COLLECTION,
        points_selector=[point_id],
    )


async def search_similar(
    qdrant: AsyncQdrantClient,
    query: str,
    top_k: int = 10,
    score_threshold: float = 0.3,
    exclude_ids: list[str] | None = None,
) -> list[dict[str, Any]]:
    vector = _embed_text(query)

    filter_conditions = None
    if exclude_ids:
        filter_conditions = Filter(
            must_not=[
                FieldCondition(key="entry_id", match=MatchValue(value=eid))
                for eid in exclude_ids
            ]
        )

    results = await qdrant.search(
        collection_name=QDRANT_COLLECTION,
        query_vector=vector,
        limit=top_k,
        score_threshold=score_threshold,
        query_filter=filter_conditions,
    )
    return [
        {
            "entry_id": r.payload["entry_id"],
            "key": r.payload["key"],
            "score": r.score,
        }
        for r in results
    ]
