import json
import hashlib
import redis.asyncio as aioredis
from typing import Optional, Any
from .config import settings

# TTL constants
TTL_RECIPES  = 60 * 60 * 24      # 24 години
TTL_IMAGES   = 60 * 60 * 24 * 7  # 7 днів
TTL_PROFILE  = 60 * 5             # 5 хвилин
TTL_INVENTORY= 60 * 2             # 2 хвилини

_redis: Optional[aioredis.Redis] = None

async def get_redis() -> aioredis.Redis:
    global _redis
    if _redis is None:
        _redis = aioredis.from_url(
            settings.REDIS_URL,
            encoding="utf-8",
            decode_responses=True,
            socket_connect_timeout=2,
        )
    return _redis

async def cache_get(key: str) -> Optional[Any]:
    """Returns parsed JSON or None if not cached / Redis unavailable."""
    try:
        r = await get_redis()
        val = await r.get(key)
        return json.loads(val) if val else None
    except Exception:
        return None  # Redis failure → fallback to real computation

async def cache_set(key: str, value: Any, ttl: int) -> None:
    """Stores value as JSON. Silently ignores Redis errors."""
    try:
        r = await get_redis()
        await r.setex(key, ttl, json.dumps(value, ensure_ascii=False))
    except Exception:
        pass

async def cache_delete(key: str) -> None:
    try:
        r = await get_redis()
        await r.delete(key)
    except Exception:
        pass

async def cache_delete_pattern(pattern: str) -> None:
    """Deletes all keys matching a glob pattern (e.g. 'profile:42:*')."""
    try:
        r = await get_redis()
        keys = await r.keys(pattern)
        if keys:
            await r.delete(*keys)
    except Exception:
        pass

# ── Key builders ──────────────────────────────────────

def recipe_cache_key(user_id: int, ingredients: list[str], context: dict) -> str:
    """
    Stable key regardless of ingredient order.
    Context includes everything that affects output: lang, diet, goal, allergies, etc.
    """
    sorted_ingr = sorted(i.lower().strip() for i in ingredients)
    context_str = json.dumps(context, sort_keys=True, ensure_ascii=False)
    raw = f"{sorted_ingr}|{context_str}"
    digest = hashlib.sha256(raw.encode()).hexdigest()[:16]
    return f"recipes:{user_id}:{digest}"

def image_cache_key(dish_name: str, style: str) -> str:
    safe = dish_name.lower().strip().replace(" ", "_")[:60]
    return f"image:{style}:{safe}"

def profile_cache_key(user_id: int) -> str:
    return f"profile:{user_id}"

def inventory_cache_key(user_id: int) -> str:
    return f"inventory:{user_id}"