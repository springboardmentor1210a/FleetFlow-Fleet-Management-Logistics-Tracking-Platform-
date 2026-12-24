"""Authentication, OAuth2, Profile, and Password Management API endpoints."""

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.database import get_db
from app.core.mongo_store import mongo_store
from app.core.security import (
    ROLES,
    create_access_token,
    create_refresh_token,
    get_current_user,
    hash_password,
    verify_password,
)
from app.models.user import User
from app.schemas.auth import (
    OAuth2DemoRequest,
    PasswordChangeRequest,
    TokenResponse,
    UserLogin,
    UserOut,
    UserRegister,
    UserUpdateProfile,
)

router = APIRouter(prefix="/auth", tags=["Authentication"])


def _build_token_response(user: User) -> TokenResponse:
    token_data = {"sub": str(user.id), "email": user.email, "role": user.role}
    return TokenResponse(
        access_token=create_access_token(token_data),
        refresh_token=create_refresh_token(token_data),
        user=UserOut.model_validate(user),
    )


@router.post("/register", response_model=TokenResponse, status_code=status.HTTP_201_CREATED)
def register(payload: UserRegister, db: Session = Depends(get_db)):
    if payload.role not in ROLES:
        raise HTTPException(
            status_code=400,
            detail=f"Invalid role '{payload.role}'. Choose from: {', '.join(ROLES)}",
        )
    existing = db.query(User).filter(User.email == payload.email.lower()).first()
    if existing:
        raise HTTPException(status_code=409, detail="An account with this email already exists.")

    role_colors = {
        "Administrator": "#6D28D9",
        "Fleet Manager": "#7C3AED",
        "Dispatcher": "#8B5CF6",
        "Driver": "#4F46E5",
    }
    user = User(
        full_name=payload.full_name.strip(),
        email=payload.email.lower(),
        hashed_password=hash_password(payload.password),
        role=payload.role,
        phone=payload.phone,
        department=payload.department,
        avatar_color=role_colors.get(payload.role, "#7C3AED"),
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    mongo_store.log_audit_event(user.email, "USER_REGISTER", {"role": user.role})
    return _build_token_response(user)


@router.post("/login", response_model=TokenResponse)
def login(payload: UserLogin, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.email == payload.email.lower()).first()
    if not user or not verify_password(payload.password, user.hashed_password):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password.",
        )
    if not user.is_active:
        raise HTTPException(status_code=403, detail="Account is deactivated. Contact Administrator.")
    mongo_store.log_audit_event(user.email, "USER_LOGIN", {"role": user.role})
    return _build_token_response(user)


@router.post("/token", response_model=TokenResponse)
def oauth2_password_token(
    form_data: OAuth2PasswordRequestForm = Depends(),
    db: Session = Depends(get_db),
):
    """Standard OAuth2 Password Flow endpoint compatible with OpenAPI Swagger Authorize."""
    user = db.query(User).filter(User.email == form_data.username.lower()).first()
    if not user or not verify_password(form_data.password, user.hashed_password):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect username or password.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    return _build_token_response(user)


@router.get("/oauth2/providers")
def oauth2_providers():
    """Return configured OAuth2 SSO providers without exposing client secrets."""
    return {
        "oauth2_bearer_enabled": True,
        "google_sso_configured": bool(settings.OAUTH_GOOGLE_CLIENT_ID and settings.OAUTH_GOOGLE_CLIENT_SECRET),
        "google_client_id": settings.OAUTH_GOOGLE_CLIENT_ID or None,
        "supported_roles": list(ROLES),
    }


@router.post("/oauth2/sso-callback", response_model=TokenResponse)
def oauth2_sso_exchange(payload: OAuth2DemoRequest, db: Session = Depends(get_db)):
    """OAuth2 SSO user resolution endpoint (works with external SSO or sandboxed OAuth2 test)."""
    user = db.query(User).filter(User.email == payload.email.lower()).first()
    if not user:
        role = payload.role if payload.role in ROLES else "Dispatcher"
        user = User(
            full_name=payload.full_name,
            email=payload.email.lower(),
            hashed_password=hash_password("OAuth2Managed!2026"),
            role=role,
            oauth_provider=payload.provider,
            department="Operations",
        )
        db.add(user)
        db.commit()
        db.refresh(user)
    return _build_token_response(user)


@router.get("/me", response_model=UserOut)
def get_me(current_user: User = Depends(get_current_user)):
    return current_user


@router.put("/profile", response_model=UserOut)
def update_profile(
    payload: UserUpdateProfile,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if payload.full_name is not None:
        current_user.full_name = payload.full_name.strip()
    if payload.phone is not None:
        current_user.phone = payload.phone.strip()
    if payload.department is not None:
        current_user.department = payload.department.strip()
    if payload.notification_prefs is not None:
        current_user.notification_prefs = payload.notification_prefs
    db.commit()
    db.refresh(current_user)
    return current_user


@router.post("/change-password")
def change_password(
    payload: PasswordChangeRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if not verify_password(payload.current_password, current_user.hashed_password):
        raise HTTPException(status_code=400, detail="Current password is incorrect.")
    current_user.hashed_password = hash_password(payload.new_password)
    db.commit()
    mongo_store.log_audit_event(current_user.email, "PASSWORD_CHANGED", {})
    return {"message": "Password updated successfully."}


@router.post("/logout")
def logout(current_user: User = Depends(get_current_user)):
    mongo_store.log_audit_event(current_user.email, "USER_LOGOUT", {})
    return {"message": "Logged out cleanly."}
