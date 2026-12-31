#!/bin/sh
set -eu
if [ "${DEMO_MODE:-false}" != true ] && [ -z "${JWT_SECRET_KEY:-}" ]; then
  printf '%s\n' 'Set JWT_SECRET_KEY before starting a non-demo installation.' >&2
  exit 1
fi
export JWT_SECRET_KEY="${JWT_SECRET_KEY:-$(python -c 'import secrets; print(secrets.token_urlsafe(48))')}"
alembic upgrade head
python seed_demo.py
exec uvicorn app.main:app --host 0.0.0.0 --port 8000
