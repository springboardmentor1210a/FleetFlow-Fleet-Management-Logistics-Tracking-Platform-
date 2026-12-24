"""MongoDB telemetry & audit store with graceful fallback when MongoDB is unconfigured."""

from datetime import datetime, timezone
from typing import Optional
from app.core.config import settings

try:
    from pymongo import MongoClient
except ImportError:
    MongoClient = None


class TelemetryDocumentStore:
    def __init__(self):
        self._db = None
        self.mode = "relational-fallback"
        if settings.MONGODB_URL and MongoClient is not None:
            try:
                client = MongoClient(settings.MONGODB_URL, serverSelectionTimeoutMS=1500)
                client.admin.command("ping")
                self._db = client[settings.MONGODB_DB_NAME]
                self.mode = "mongodb"
            except Exception:
                self._db = None
                self.mode = "relational-fallback"

    def log_telemetry_event(self, payload: dict) -> Optional[str]:
        if self._db is None:
            return None
        try:
            doc = {**payload, "ingested_at": datetime.now(timezone.utc)}
            result = self._db["telemetry_events"].insert_one(doc)
            return str(result.inserted_id)
        except Exception:
            return None

    def log_audit_event(self, actor_email: str, action: str, details: dict) -> None:
        if self._db is None:
            return
        try:
            self._db["activity_audit"].insert_one({
                "actor": actor_email,
                "action": action,
                "details": details,
                "timestamp": datetime.now(timezone.utc),
            })
        except Exception:
            pass

    def health(self) -> dict:
        if self._db is not None:
            try:
                self._db.client.admin.command("ping")
                return {"status": "connected", "mode": "mongodb"}
            except Exception as exc:
                return {"status": "degraded", "mode": "relational-fallback", "error": str(exc)}
        return {"status": "standby", "mode": "relational-fallback"}


mongo_store = TelemetryDocumentStore()
