"""Sliding window rate limiter using Redis."""

import time

from fastapi import HTTPException, Request

from app.config import ACE_RATE_LIMIT_PER_MINUTE


async def check_rate_limit(request: Request, limit: int = ACE_RATE_LIMIT_PER_MINUTE):
    redis = request.app.state.redis
    client_ip = request.client.host if request.client else "unknown"
    key = f"vault:ratelimit:{client_ip}:ace"
    now = time.time()
    window = 60

    pipe = redis.pipeline()
    pipe.zremrangebyscore(key, 0, now - window)
    pipe.zadd(key, {str(now): now})
    pipe.zcard(key)
    pipe.expire(key, window)
    results = await pipe.execute()

    count = results[2]
    if count > limit:
        raise HTTPException(429, f"Rate limited: {limit} requests per minute")
