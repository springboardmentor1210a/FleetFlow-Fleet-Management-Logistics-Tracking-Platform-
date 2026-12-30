import secrets
import hashlib

from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy.orm import Session

from app.dependencies.auth import get_current_user
from app.core.database import get_db
from app.core.security import (
    hash_password,
    verify_password,
    create_access_token
)

from app.core.notification_service import create_notifications_for_users

from app.models.user import User
from app.models.password_reset_token import PasswordResetToken

from app.schemas.user import (
    UserCreate,
    UserResponse,
    UserUpdate,
    Token,
    PasswordChange
)

from app.schemas.password_reset import (
    ForgotPasswordRequest,
    ResetPasswordRequest
)


router = APIRouter(
    prefix="/auth",
    tags=["Authentication"]
)


# User Registration
@router.post("/register", response_model=UserResponse)
def register_user(
    user_data: UserCreate,
    db: Session = Depends(get_db)
):
    requested_role = user_data.role

    if hasattr(requested_role, "value"):
        requested_role = requested_role.value

    allowed_roles = [
        "Driver",
        "Fleet Manager",
        "Dispatcher"
    ]

    if requested_role not in allowed_roles:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Please select Driver, Fleet Manager or Dispatcher."
        )

    existing_user = db.query(User).filter(
        User.email == user_data.email
    ).first()

    if existing_user:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Email already registered"
        )

    username = "".join(
        character.lower()
        for character in user_data.full_name
        if character.isalpha()
    )

    if not username:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Full name must contain alphabetic characters"
        )

    base_username = username
    suffix = 1

    while db.query(User).filter(User.username == username).first():
        n = suffix
        letters = ""

        while n > 0:
            n -= 1
            letters = chr(97 + n % 26) + letters
            n //= 26

        username = base_username + letters
        suffix += 1

    new_user = User(
        username=username,
        full_name=user_data.full_name.strip(),
        email=user_data.email,
        hashed_password=hash_password(user_data.password),
        role=requested_role
    )

    try:
        db.add(new_user)
        db.flush()

        # Decide who receives the registration notification.
        if requested_role == "Driver":
            recipient_roles = [
                "Administrator",
                "Fleet Manager",
                "Dispatcher"
            ]

        elif requested_role == "Dispatcher":
            recipient_roles = [
                "Administrator",
                "Fleet Manager"
            ]

        else:  # Fleet Manager
            recipient_roles = [
                "Administrator"
            ]

        recipients = db.query(User).filter(
            User.role.in_(recipient_roles),
            User.is_active.is_(True)
        ).all()

        recipient_ids = [
            recipient.id for recipient in recipients
        ]

        notification_title = "New User Registration"

        notification_message = (
            f"{new_user.full_name} ({new_user.email}) "
            f"has registered as a {requested_role} in FleetFlow."
        )

        if recipient_ids:
            create_notifications_for_users(
                db=db,
                user_ids=recipient_ids,
                title=notification_title,
                message=notification_message,
                notification_type="registration"
            )

        db.commit()
        db.refresh(new_user)

    except Exception:
        db.rollback()
        raise

    return new_user


# User Login
@router.post("/login", response_model=Token)
def login_user(
    user_data: OAuth2PasswordRequestForm = Depends(),
    db: Session = Depends(get_db)
):
    user = db.query(User).filter(
        User.email == user_data.username
    ).first()

    if not user or not verify_password(
        user_data.password,
        user.hashed_password
    ):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password"
        )

    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Account is inactive"
        )

    access_token = create_access_token(
        data={"sub": user.email, "role": user.role}
    )

    return {
        "access_token": access_token,
        "token_type": "bearer"
    }


# Forgot Password
@router.post("/forgot-password")
def forgot_password(
    request: ForgotPasswordRequest,
    db: Session = Depends(get_db)
):
    user = db.query(User).filter(
        User.email == request.email
    ).first()

    response_message = (
        "If an account exists with this email, "
        "a password reset link has been generated."
    )

    if not user:
        return {"message": response_message}

    old_tokens = db.query(PasswordResetToken).filter(
        PasswordResetToken.user_id == user.id,
        PasswordResetToken.used_at.is_(None)
    ).all()

    for old_token in old_tokens:
        old_token.used_at = datetime.now(timezone.utc)

    reset_token = secrets.token_urlsafe(32)

    token_hash = hashlib.sha256(
        reset_token.encode("utf-8")
    ).hexdigest()

    new_reset_token = PasswordResetToken(
        user_id=user.id,
        token_hash=token_hash,
        expires_at=datetime.now(timezone.utc) + timedelta(minutes=15)
    )

    db.add(new_reset_token)
    db.commit()

    reset_link = (
        "http://localhost:5173/reset-password"
        f"?token={reset_token}"
    )

    print("\n======================================")
    print("FLEETFLOW PASSWORD RESET LINK")
    print("======================================")
    print(reset_link)
    print("This link expires in 15 minutes.")
    print("======================================\n")

    return {"message": response_message}


# Reset Password
@router.post("/reset-password")
def reset_password(
    request: ResetPasswordRequest,
    db: Session = Depends(get_db)
):
    token_hash = hashlib.sha256(
        request.token.encode("utf-8")
    ).hexdigest()

    reset_record = db.query(PasswordResetToken).filter(
        PasswordResetToken.token_hash == token_hash
    ).first()

    if not reset_record:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid password reset link"
        )

    if reset_record.used_at is not None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="This password reset link has already been used"
        )

    expires_at = reset_record.expires_at

    if expires_at.tzinfo is None:
        expires_at = expires_at.replace(tzinfo=timezone.utc)

    if expires_at < datetime.now(timezone.utc):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Password reset link has expired"
        )

    user = db.query(User).filter(
        User.id == reset_record.user_id
    ).first()

    if not user:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="User account not found"
        )

    user.hashed_password = hash_password(
        request.new_password
    )

    reset_record.used_at = datetime.now(timezone.utc)

    other_tokens = db.query(PasswordResetToken).filter(
        PasswordResetToken.user_id == user.id,
        PasswordResetToken.id != reset_record.id,
        PasswordResetToken.used_at.is_(None)
    ).all()

    for token in other_tokens:
        token.used_at = datetime.now(timezone.utc)

    db.commit()

    return {
        "message": "Password reset successfully. You can now log in."
    }


# Get Logged-in User Profile
@router.get("/me", response_model=UserResponse)
def get_user_profile(
    current_user: User = Depends(get_current_user)
):
    return current_user


# Update Logged-in User Profile
@router.patch("/me", response_model=UserResponse)
def update_user_profile(
    user_data: UserUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    updates = user_data.model_dump(exclude_unset=True)

    if not updates:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="No profile changes were provided"
        )

    new_full_name = updates.get("full_name")
    new_username = updates.get("username")
    new_email = updates.get("email")
    new_license_number = updates.get("license_number")
    new_license_expiry_date = updates.get("license_expiry_date")

    if new_full_name is not None:
        new_full_name = new_full_name.strip()

        if len(new_full_name) < 2:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Full name must contain at least 2 characters"
            )

        current_user.full_name = new_full_name

    if new_username is not None:
        new_username = new_username.strip().lower()

        if len(new_username) < 2:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Username must contain at least 2 characters"
            )

        existing_username = db.query(User).filter(
            User.username == new_username,
            User.id != current_user.id
        ).first()

        if existing_username:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Username is already taken"
            )

        current_user.username = new_username

    if new_email is not None:
        existing_email = db.query(User).filter(
            User.email == new_email,
            User.id != current_user.id
        ).first()

        if existing_email:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Email is already registered"
            )

        current_user.email = new_email

    if new_license_number is not None:
        new_license_number = new_license_number.strip()

        if not new_license_number:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="License number cannot be empty"
            )

        existing_license = db.query(User).filter(
            User.license_number == new_license_number,
            User.id != current_user.id
        ).first()

        if existing_license:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="License number is already registered"
            )

        current_user.license_number = new_license_number

    if new_license_expiry_date is not None:
        current_user.license_expiry_date = new_license_expiry_date

    db.commit()
    db.refresh(current_user)

    return current_user


# Change Logged-in User Password
@router.patch("/change-password")
def change_password(
    password_data: PasswordChange,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    if not verify_password(
        password_data.current_password,
        current_user.hashed_password
    ):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Current password is incorrect"
        )

    if verify_password(
        password_data.new_password,
        current_user.hashed_password
    ):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="New password must be different from the current password"
        )

    current_user.hashed_password = hash_password(
        password_data.new_password
    )

    db.commit()
    db.refresh(current_user)

    return {
        "message": "Password changed successfully."
    }