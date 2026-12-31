import hashlib
import re
import time
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, ConfigDict, EmailStr, Field, SecretStr, field_validator
from sqlalchemy import case
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.dialects.sqlite import insert as sqlite_insert
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies import require_roles
from app.identities import check_identity
from app.models import DispatcherRateLimit, DispatcherRequest, NotificationPreference, User, UserRole
from app.security import hash_password

router = APIRouter(tags=["Dispatchers"])
manager = require_roles(UserRole.administrator, UserRole.fleet_manager)


class Details(BaseModel):
    model_config = ConfigDict(extra="forbid")
    full_name: str = Field(min_length=2, max_length=120)
    username: str = Field(min_length=2, max_length=50, pattern=r"^[a-zA-Z0-9_.-]+$")
    email: EmailStr = Field(max_length=255)
    phone_number: str = Field(min_length=8, max_length=30, pattern=r"^\+?[0-9 ()-]+$")

    @field_validator("full_name", "username", "email", "phone_number", mode="before")
    @classmethod
    def strip_spaces(cls, value):
        return value.strip() if isinstance(value, str) else value

    @field_validator("full_name")
    @classmethod
    def valid_name(cls, value):
        if not value.isprintable() or not any(c.isalpha() for c in value):
            raise ValueError("Enter your full name")
        return value

    @field_validator("phone_number")
    @classmethod
    def valid_phone(cls, value):
        if not 8 <= len(re.sub(r"\D", "", value)) <= 15:
            raise ValueError("Enter a phone number with 8 to 15 digits")
        return value

    @field_validator("email")
    @classmethod
    def normalize_email(cls, value):
        return value.lower()


class Application(Details):
    password: SecretStr
    confirm_password: SecretStr


class DirectAccount(Details):
    password: SecretStr
    is_active: bool = Field(strict=True)


class AccountStatus(BaseModel):
    model_config = ConfigDict(extra="forbid")
    is_active: bool = Field(strict=True)


class Rejection(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    reason: str = Field(min_length=1, max_length=300)


def password_hash(secret):
    password = secret.get_secret_value()
    if len(password.strip()) < 8 or len(password.encode()) > 72 or "\x00" in password:
        raise HTTPException(422, "Use at least 8 characters and at most 72 UTF-8 bytes")
    return hash_password(password)


def details(obj):
    return {key: getattr(obj, key) for key in Details.model_fields}


def account(user):
    return dict(details(user), id=user.id, is_active=user.is_active)


def history(row):
    return dict(details(row), id=row.id, status=row.status, requested_at=row.requested_at,
                reviewed_at=row.reviewed_at, reviewed_by_user_id=row.reviewed_by_user_id,
                rejection_reason=row.rejection_reason, user_id=row.user_id)


def limit_registration(request: Request, db: Session = Depends(get_db)):
    # Count invalid submissions too. Never rely on a client-provided forwarding header.
    key = hashlib.sha256((request.client.host if request.client else "unknown").encode()).hexdigest()
    window = int(time.time()) // 900
    table = DispatcherRateLimit.__table__
    insert = pg_insert if db.get_bind().dialect.name == "postgresql" else sqlite_insert
    stmt = insert(table).values(client_key=key, window=window, attempts=1)
    stmt = stmt.on_conflict_do_update(index_elements=[table.c.client_key], set_={
        "window": window, "attempts": case((table.c.window == window, table.c.attempts + 1), else_=1)
    })
    attempts = db.scalar(stmt.returning(table.c.attempts))
    db.query(DispatcherRateLimit).filter(DispatcherRateLimit.window < window - 1).delete()
    db.commit()
    if attempts > 10:
        raise HTTPException(429, "Too many requests. Try again in 15 minutes.")


def commit(db):
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "Username or email already registered or pending review") from None


@router.post("/api/auth/register/dispatcher", status_code=201, dependencies=[Depends(limit_registration)])
def register(payload: Application, db: Session = Depends(get_db)):
    if payload.password != payload.confirm_password:
        raise HTTPException(422, "Passwords do not match")
    hashed = password_hash(payload.password)
    check_identity(db, payload.username, payload.email)
    db.add(DispatcherRequest(**details(payload), hashed_password=hashed))
    commit(db)
    return {"status": "Pending", "message": "Registration request submitted successfully. Please wait for manager approval."}


@router.get("/api/dispatchers")
def overview(db: Session = Depends(get_db), actor: User = Depends(manager)):
    users = db.query(User).filter_by(role=UserRole.dispatcher).order_by(User.full_name)
    requests = db.query(DispatcherRequest).order_by(DispatcherRequest.requested_at.desc())
    return {"accounts": [account(user) for user in users], "requests": [history(row) for row in requests]}


def add_user(db, source, hashed, active=True, temporary=False):
    user = User(**details(source), role=UserRole.dispatcher, hashed_password=hashed,
                is_active=active, must_change_password=temporary)
    db.add(user)
    try:
        db.flush()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "Username or email already registered") from None
    db.add(NotificationPreference(user_id=user.id))
    return user


@router.post("/api/dispatchers", status_code=201)
def create(payload: DirectAccount, db: Session = Depends(get_db), actor: User = Depends(manager)):
    hashed = password_hash(payload.password)
    check_identity(db, payload.username, payload.email)
    user = add_user(db, payload, hashed, payload.is_active, temporary=True)
    commit(db)
    return account(user)


def dispatcher(db, user_id):
    user = db.query(User).filter_by(id=user_id, role=UserRole.dispatcher).with_for_update().first()
    if not user:
        raise HTTPException(404, "Dispatcher not found")
    return user


@router.put("/api/dispatchers/{user_id}")
def edit(user_id: int, payload: Details, db: Session = Depends(get_db), actor: User = Depends(manager)):
    user = dispatcher(db, user_id)
    check_identity(db, payload.username, payload.email, user_id=user.id)
    if user.username != payload.username:
        user.session_version += 1
    for key, value in details(payload).items():
        setattr(user, key, value)
    commit(db)
    return account(user)


@router.patch("/api/dispatchers/{user_id}/status")
def change_status(user_id: int, payload: AccountStatus, db: Session = Depends(get_db), actor: User = Depends(manager)):
    user = dispatcher(db, user_id)
    if user.is_active != payload.is_active:
        user.session_version += 1
        user.is_active = payload.is_active
    commit(db)
    return account(user)


def pending(db, request_id):
    row = db.query(DispatcherRequest).filter_by(id=request_id).with_for_update().first()
    if not row:
        raise HTTPException(404, "Registration request not found")
    if row.status != "Pending":
        raise HTTPException(409, "Request has already been reviewed")
    return row


def finish(db, row, actor, reason=None):
    row.status = "Rejected" if reason else "Approved"
    row.rejection_reason = reason
    row.reviewed_at = datetime.now(timezone.utc)
    row.reviewed_by_user_id = actor.id
    row.hashed_password = None
    commit(db)
    return history(row)


@router.post("/api/dispatchers/requests/{request_id}/approve")
def approve(request_id: int, db: Session = Depends(get_db), actor: User = Depends(manager)):
    row = pending(db, request_id)
    check_identity(db, row.username, row.email, request_id=row.id)
    row.user_id = add_user(db, row, row.hashed_password).id
    return finish(db, row, actor)


@router.post("/api/dispatchers/requests/{request_id}/reject")
def reject(request_id: int, payload: Rejection, db: Session = Depends(get_db), actor: User = Depends(manager)):
    return finish(db, pending(db, request_id), actor, payload.reason)
