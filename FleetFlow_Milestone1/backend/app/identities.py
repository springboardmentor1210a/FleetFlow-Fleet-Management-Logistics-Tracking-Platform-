"""Coordinate account writes across public registrations and staff tools."""
from sqlalchemy import func, text
from fastapi import HTTPException

from app.models import AccountRegistration, DispatcherRequest, User, UserRole


def check_identity(db, username, email, *, user_id=None, request_id=None, legacy=False):
    # Acquire in a stable order, even when two requests overlap on only one field.
    if db.get_bind().dialect.name == "postgresql":
        for key in sorted(("username:" + username.lower(), "email:" + email.lower())):
            db.execute(text("SELECT pg_advisory_xact_lock(hashtextextended(:key, 0))"), {"key": key})

    def matches(model):
        return (func.lower(model.username) == username.lower()) | (func.lower(model.email) == email.lower())

    conflict = db.query(DispatcherRequest.id).filter(
        DispatcherRequest.status == "Pending", DispatcherRequest.id != request_id, matches(DispatcherRequest)
    ).first()
    if legacy:
        conflict = conflict or db.query(User.id).filter(User.role == UserRole.dispatcher, matches(User)).first()
    else:
        conflict = conflict or db.query(User.id).filter(User.id != user_id, matches(User)).first()
        conflict = conflict or db.query(AccountRegistration.id).filter(
            AccountRegistration.status == "Pending", matches(AccountRegistration)
        ).first()
    if conflict:
        raise HTTPException(409, "Username or email already registered or pending review")
