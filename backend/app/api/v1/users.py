"""Admin User Management & RBAC Directory endpoints."""

from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import ROLES, require_roles
from app.models.user import User
from app.schemas.auth import AdminUserUpdate, UserOut

router = APIRouter(prefix="/users", tags=["User Management"])


@router.get("")
def list_users(
    role: Optional[str] = None,
    search: Optional[str] = None,
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    current_user: User = Depends(require_roles("Administrator", "Fleet Manager")),
    db: Session = Depends(get_db),
):
    query = db.query(User)
    if role:
        query = query.filter(User.role == role)
    if search:
        like = f"%{search.strip()}%"
        query = query.filter((User.full_name.ilike(like)) | (User.email.ilike(like)))

    total = query.count()
    items = query.order_by(User.id.asc()).offset((page - 1) * page_size).limit(page_size).all()
    return {
        "total": total,
        "page": page,
        "page_size": page_size,
        "items": [UserOut.model_validate(u) for u in items],
    }


@router.patch("/{user_id}", response_model=UserOut)
def update_user_role_or_status(
    user_id: int,
    payload: AdminUserUpdate,
    current_user: User = Depends(require_roles("Administrator")),
    db: Session = Depends(get_db),
):
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found.")
    if payload.role is not None:
        if payload.role not in ROLES:
            raise HTTPException(status_code=400, detail=f"Invalid role. Allowed: {', '.join(ROLES)}")
        user.role = payload.role
    if payload.is_active is not None:
        if user.id == current_user.id and not payload.is_active:
            raise HTTPException(status_code=400, detail="Administrators cannot deactivate their own account.")
        user.is_active = payload.is_active
    if payload.department is not None:
        user.department = payload.department
    db.commit()
    db.refresh(user)
    return user
