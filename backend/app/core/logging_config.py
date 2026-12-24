"""Structured application and Celery background worker logging configuration."""

import logging
import os
import sys
from logging.handlers import RotatingFileHandler


LOG_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "logs"))


def _build_formatter() -> logging.Formatter:
    return logging.Formatter(
        fmt="%(asctime)s | %(levelname)-8s | %(name)s | %(message)s",
        datefmt="%Y-%m-%d %H:%M:%S",
    )


def configure_logging(debug: bool = True) -> logging.Logger:
    level = logging.DEBUG if debug else logging.INFO
    formatter = _build_formatter()

    root_logger = logging.getLogger("fleetflow")
    root_logger.setLevel(level)
    if not root_logger.handlers:
        handler = logging.StreamHandler(sys.stdout)
        handler.setFormatter(formatter)
        root_logger.addHandler(handler)

    return root_logger


def configure_celery_logger(debug: bool = True) -> logging.Logger:
    """Dedicated logger for Celery worker & Beat tasks with rotating file + console output."""
    level = logging.DEBUG if debug else logging.INFO
    formatter = _build_formatter()

    celery_logger = logging.getLogger("fleetflow.celery")
    celery_logger.setLevel(level)
    celery_logger.propagate = False

    if not celery_logger.handlers:
        stream_handler = logging.StreamHandler(sys.stdout)
        stream_handler.setFormatter(formatter)
        celery_logger.addHandler(stream_handler)

        try:
            os.makedirs(LOG_DIR, exist_ok=True)
            file_handler = RotatingFileHandler(
                os.path.join(LOG_DIR, "celery_tasks.log"),
                maxBytes=5 * 1024 * 1024,
                backupCount=3,
                encoding="utf-8",
            )
            file_handler.setFormatter(formatter)
            celery_logger.addHandler(file_handler)
        except OSError:
            pass

    return celery_logger


logger = configure_logging()
celery_logger = configure_celery_logger()
