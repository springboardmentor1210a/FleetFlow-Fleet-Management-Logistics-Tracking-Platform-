import asyncio
import unittest
from types import SimpleNamespace
from unittest.mock import patch

from fastapi import BackgroundTasks, HTTPException
from redis.exceptions import ConnectionError

from app.routers import jobs


class FakeQuery:
    def __init__(self, run):
        self.run = run

    def filter(self, _condition):
        return self

    def first(self):
        return self.run


class FakeSession:
    def __init__(self, run=None):
        self.run = run
        self.closed = False

    def add(self, run):
        self.run = run

    def commit(self):
        pass

    def refresh(self, _run):
        pass

    def query(self, _model):
        return FakeQuery(self.run)

    def close(self):
        self.closed = True


class OfflineBroker:
    def ping(self):
        raise ConnectionError("Redis is unavailable")

    def close(self):
        pass


class OnlineBroker:
    def ping(self):
        pass

    def close(self):
        pass


class CompletedResult:
    status = "SUCCESS"
    state = "SUCCESS"

    def __init__(self, value):
        self.result = value

    def successful(self):
        return True

    def failed(self):
        return False

    def ready(self):
        return True


class LocalFallbackTests(unittest.TestCase):
    def dispatch_and_run(self, task):
        dispatch_session = FakeSession()
        background_session = FakeSession()
        background_tasks = BackgroundTasks()
        with (
            patch.object(jobs, "_broker_client", return_value=OfflineBroker()),
            patch.object(jobs, "SessionLocal", return_value=background_session),
            patch.object(jobs.settings, "celery_local_fallback", True),
        ):
            run = jobs._dispatch(
                task,
                dispatch_session,
                SimpleNamespace(id=1),
                background_tasks,
            )
            background_session.run = run
            asyncio.run(background_tasks())
        return run, background_session

    def test_runs_task_and_persists_result_without_redis(self):
        task = SimpleNamespace(
            name="app.tasks.test",
            run=lambda: {"processed": 3},
            apply_async=lambda **_kwargs: self.fail("Celery should not be called"),
        )

        run, session = self.dispatch_and_run(task)

        self.assertEqual(run.status, "LOCAL_SUCCESS")
        self.assertEqual(run.result_data, {"processed": 3})
        self.assertIsNone(run.error)
        self.assertTrue(session.closed)

    def test_persists_local_task_failure(self):
        def fail_task():
            raise RuntimeError("task failed")

        task = SimpleNamespace(
            name="app.tasks.test",
            run=fail_task,
            apply_async=lambda **_kwargs: self.fail("Celery should not be called"),
        )

        run, session = self.dispatch_and_run(task)

        self.assertEqual(run.status, "LOCAL_FAILURE")
        self.assertEqual(run.error, "task failed")
        self.assertTrue(session.closed)

    def test_returns_service_unavailable_when_fallback_is_disabled(self):
        session = FakeSession()
        task = SimpleNamespace(name="app.tasks.test")
        with (
            patch.object(jobs, "_broker_client", return_value=OfflineBroker()),
            patch.object(jobs.settings, "celery_local_fallback", False),
        ):
            with self.assertRaises(HTTPException) as error:
                jobs._dispatch(task, session, SimpleNamespace(id=1), BackgroundTasks())

        self.assertEqual(error.exception.status_code, 503)
        self.assertEqual(session.run.status, "UNAVAILABLE")

    def test_persists_result_when_task_finishes_before_dispatch_returns(self):
        expected = {"total_shipments": 3}
        task = SimpleNamespace(
            name="app.tasks.test",
            apply_async=lambda **_kwargs: CompletedResult(expected),
        )
        session = FakeSession()
        with patch.object(jobs, "_broker_client", return_value=OnlineBroker()):
            run = jobs._dispatch(task, session, SimpleNamespace(id=1), BackgroundTasks())

        self.assertEqual(run.status, "SUCCESS")
        self.assertEqual(run.result_data, expected)

    def test_recovers_success_result_missing_from_history(self):
        expected = {"total_shipments": 3}
        run = SimpleNamespace(task_id="task-id", status="SUCCESS", result_data=None, error=None)
        session = FakeSession(run)
        with patch.object(jobs, "AsyncResult", return_value=CompletedResult(expected)):
            jobs._refresh_run_from_backend(run, session)

        self.assertEqual(run.result_data, expected)


if __name__ == "__main__":
    unittest.main()
