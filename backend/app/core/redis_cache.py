"""Redis cache abstraction with automatic in-memory TTL fallback for local development."""

import json
import time
from typing import Any, Optional
from app.core.config import settings

try:
    import redis as redis_lib
except ImportError:
    redis_lib = None


class CacheManager:
    def __init__(self):
        self._memory_store: dict[str, tuple[float, str]] = {}
        self._client = None
        self.mode = "in-memory-fallback"

        if settings.REDIS_URL and redis_lib is not None:
            try:
                client = redis_lib.from_url(settings.REDIS_URL, decode_responses=True, socket_connect_timeout=1.5)
                client.ping()
                self._client = client
                self.mode = "redis"
            except Exception:
                self._client = None
                self.mode = "in-memory-fallback"

    def get(self, key: str) -> Optional[Any]:
        if self._client:
            try:
                val = self._client.get(key)
                return json.loads(val) if val else None
            except Exception:
                pass
        entry = self._memory_store.get(key)
        if not entry:
            return None
        expires_at, raw = entry
        if expires_at < time.time():
            self._memory_store.pop(key, None)
            return None
        return json.loads(raw)

    def set(self, key: str, value: Any, ttl_seconds: int = 60) -> None:
        raw = json.dumps(value, default=str)
        if self._client:
            try:
                self._client.setex(key, ttl_seconds, raw)
                return
            except Exception:
                pass
        self._memory_store[key] = (time.time() + ttl_seconds, raw)

    def delete(self, key: str) -> None:
        if self._client:
            try:
                self._client.delete(key)
            except Exception:
                pass
        self._memory_store.pop(key, None)

    def health(self) -> dict:
        if self._client:
            try:
                self._client.ping()
                return {"status": "connected", "mode": "redis"}
            except Exception as exc:
                return {"status": "degraded", "mode": "in-memory-fallback", "error": str(exc)}
        return {"status": "connected", "mode": "in-memory-fallback", "cached_keys": len(self._memory_store)}


cache_manager = CacheManager()
