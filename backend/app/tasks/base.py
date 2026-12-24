"""Base Celery Task with automatic retries, exponential backoff, DB session management, and error logging."""

from contextlib import contextmanager
from celery import Task
from sqlalchemy.exc import OperationalError, SQLAlchemyError

from app.core.database import SessionLocal
from app.core.logging_config import celery_logger


class FleetFlowBaseTask(Task):
    """Shared base task providing reliable retries, DB session scoping, and structured logging."""

    abstract = True
    autoretry_for = (OperationalError, ConnectionError, TimeoutError, OSError)
    retry_kwargs = {"max_retries": 3}
    retry_backoff = True
    retry_backoff_max = 120
    retry_jitter = True
    acks_late = True

    @contextmanager
    def db_session(self):
        db = SessionLocal()
        try:
            yield db
        except SQLAlchemyError as exc:
            db.rollback()
            celery_logger.error(
                "Database error in task %s [%s]: %s",
                self.name,
                getattr(self.request, "id", "sync"),
                exc,
                exc_info=True,
            )
            raise
        finally:
            db.close()

    def on_retry(self, exc, task_id, args, kwargs, einfo):
        celery_logger.warning(
            "Task RETRY %s [id=%s retry=%s/%s]: %s",
            self.name,
            task_id,
            self.request.retries,
            self.max_retries,
            exc,
        )
        super().on_retry(exc, task_id, args, kwargs, einfo)

    def on_failure(self, exc, task_id, args, kwargs, einfo):
        celery_logger.error(
            "Task FAILED %s [id=%s args=%s kwargs=%s]: %s\n%s",
            self.name,
            task_id,
            args,
            kwargs,
            exc,
            einfo,
        )
        super().on_failure(exc, task_id, args, kwargs, einfo)

    def on_success(self, retval, task_id, args, kwargs):
        celery_logger.info(
            "Task SUCCEEDED %s [id=%s] -> %s",
            self.name,
            task_id,
            retval,
        )
        super().on_success(retval, task_id, args, kwargs)
