"""Redis caching for entry list queries."""

import json

from app.config import CACHE_TTL_SECONDS

ENTRIES_LIST_KEY = "vault:entries:list"
ENTRIES_SEARCH_PREFIX = "vault:entries:search:"


async def get_cached_entries(redis, search: str | None = None) -> list | None:
    key = ENTRIES_SEARCH_PREFIX + (search or "") if search else ENTRIES_LIST_KEY
    data = await redis.get(key)
    if data:
        return json.loads(data)
    return None


async def set_cached_entries(redis, entries: list, search: str | None = None):
    key = ENTRIES_SEARCH_PREFIX + (search or "") if search else ENTRIES_LIST_KEY
    await redis.set(key, json.dumps(entries, default=str), ex=CACHE_TTL_SECONDS)


async def invalidate_entries_cache(redis):
    keys = await redis.keys("vault:entries:*")
    if keys:
        await redis.delete(*keys)
