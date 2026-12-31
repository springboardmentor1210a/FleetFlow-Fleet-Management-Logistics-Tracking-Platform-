"""Run manually to create first admin. Requires ADMIN_EMAIL and ADMIN_PASSWORD env vars."""
import os
from getpass import getpass
from sqlalchemy import select
from app.core.database import SessionLocal
from app.core.security import hash_password
from app.models import User

email = (os.getenv('ADMIN_EMAIL') or input('Admin email: ')).strip().lower()
password = os.getenv('ADMIN_PASSWORD') or getpass('Admin password (12+ chars): ')
name = (os.getenv('ADMIN_NAME') or 'FleetFlow Administrator').strip()
if len(password) < 12:
    raise SystemExit('Password must contain at least 12 characters')
with SessionLocal() as db:
    if db.scalar(select(User).where(User.email == email)):
        raise SystemExit('Account already exists. Bootstrap does not elevate existing accounts.')
    db.add(User(email=email, full_name=name, hashed_password=hash_password(password), role='admin', is_active=True))
    db.commit()
print('Administrator created. Remove ADMIN_PASSWORD from your environment if set.')
