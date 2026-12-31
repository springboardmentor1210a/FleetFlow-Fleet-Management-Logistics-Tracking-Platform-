import hashlib
import hmac
import secrets
from datetime import date, datetime, timezone

from fastapi import APIRouter, Depends, Header, HTTPException, status
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session
import re
from app.database import get_db
from app.identities import check_identity
from app.dependencies import get_current_user, require_roles
from app.models import AccountRegistration, NotificationPreference, User, UserRole
from app.schemas import (
    ChangePasswordRequest,
    DriverRegistrationCreate,
    FleetManagerRegistrationCreate,
    LoginRequest,
    RegistrationDecision,
    TokenResponse,
    UserOut,
)
from app.security import create_access_token, hash_password, verify_password

router = APIRouter(prefix="/api/auth", tags=["Authentication"])


def _registration_data(registration: AccountRegistration) -> dict:
    return {
        "id": registration.id,
        "username": registration.username,
        "full_name": registration.full_name,
        "email": registration.email,
        "phone_number": registration.phone_number,
        "license_number": registration.license_number,
        "license_category": registration.license_category,
        "license_expiry": registration.license_expiry,
        "status": registration.status,
        "review_note": registration.review_note,
        "user_id": registration.user_id,
        "created_at": registration.created_at,
        "reviewed_at": registration.reviewed_at,
    }


@router.post("/login", response_model=TokenResponse)
def login(payload: LoginRequest, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.username == payload.username).first()
    if not user or not user.is_active or not verify_password(payload.password, user.hashed_password):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Incorrect username or password")
    if payload.expected_role is not None and user.role != payload.expected_role:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="This account does not belong to the selected sign-in portal")
    if user.must_change_password:
        if not payload.new_password:
            raise HTTPException(403, "Initial password change required")
        new = payload.new_password
        if len(new.strip()) < 8 or len(new.encode()) > 72 or "\x00" in new or new == payload.password:
            raise HTTPException(422, "Choose a different password of at least 8 characters and at most 72 bytes")
        changed = db.query(User).filter_by(
            id=user.id, username=user.username, is_active=True, must_change_password=True,
            hashed_password=user.hashed_password, session_version=user.session_version,
        ).update({User.hashed_password: hash_password(new), User.must_change_password: False,
                  User.session_version: User.session_version + 1}, synchronize_session=False)
        if not changed:
            db.rollback()
            raise HTTPException(409, "Account changed. Sign in again.")
        db.commit()
        db.refresh(user)
    return {"access_token": create_access_token(user.username, user.id, user.session_version), "token_type": "bearer", "user": user}

@router.get("/me", response_model=UserOut)
def me(user: User = Depends(get_current_user)):
    return user


def check_license(db, number, expiry):
    if expiry < date.today():
        raise HTTPException(422, "Driving license has expired")
    if db.query(User).filter(User.license_number == number).first():
        raise HTTPException(409, "Driving license already registered")


@router.post("/register/driver", status_code=201)
def request_driver_registration(payload: DriverRegistrationCreate, db: Session = Depends(get_db)):
    return _submit_registration(payload, db)


@router.post("/register", status_code=status.HTTP_201_CREATED)
def request_fleet_manager_registration(
    payload: FleetManagerRegistrationCreate,
    db: Session = Depends(get_db),
):
    return _submit_registration(payload, db)


def _submit_registration(payload: FleetManagerRegistrationCreate | DriverRegistrationCreate, db: Session):
    username = payload.username.strip()
    full_name = payload.full_name.strip()
    email = str(payload.email).strip().lower()
    if len(username) < 2 or len(full_name) < 2:
        raise HTTPException(status_code=422, detail="Username and full name must contain at least two characters")
    if db.query(User).filter(
        (User.username == username) | (User.email.ilike(email))
    ).first():
        raise HTTPException(status_code=409, detail="Username or email is already registered")
    pending = db.query(AccountRegistration).filter(
        AccountRegistration.status == "Pending",
        ((AccountRegistration.username == username) | (AccountRegistration.email.ilike(email))),
    ).first()
    if pending:
        raise HTTPException(status_code=409, detail="A registration request with this username or email is already pending")

    check_identity(db, username, email, legacy=True)
    details = {}
    if isinstance(payload, DriverRegistrationCreate):
        number = payload.license_number.strip().upper()
        category = payload.license_category.strip().upper()
        if not number or not category or not re.fullmatch(r"\+?[0-9]{8,15}", re.sub(r"[ ()-]", "", payload.phone_number)):
            raise HTTPException(422, "Enter license details and a phone number with 8 to 15 digits")
        check_license(db, number, payload.license_expiry)
        if db.query(AccountRegistration).filter_by(status="Pending", license_number=number).first():
            raise HTTPException(409, "Driving license already pending review")
        details = dict(requested_role=UserRole.driver.value, license_number=number,
                       license_category=category, license_expiry=payload.license_expiry)

    registration_token = secrets.token_urlsafe(32)
    registration = AccountRegistration(
        **details,
        username=username,
        full_name=full_name,
        email=email,
        phone_number=payload.phone_number.strip(),
        hashed_password=hash_password(payload.password),
        registration_token_hash=hashlib.sha256(registration_token.encode("utf-8")).hexdigest(),
        status="Pending",
    )
    db.add(registration)
    db.commit()
    db.refresh(registration)
    return {
        "registration_id": registration.id,
        "registration_token": registration_token,
        "status": registration.status,
    }


@router.get("/register/{registration_id}/status")
def fleet_manager_registration_status(
    registration_id: int,
    registration_token: str = Header(alias="X-Registration-Token", min_length=20, max_length=128),
    db: Session = Depends(get_db),
):
    registration = db.query(AccountRegistration).filter(AccountRegistration.id == registration_id).first()
    token_hash = hashlib.sha256(registration_token.encode("utf-8")).hexdigest()
    if not registration or not hmac.compare_digest(registration.registration_token_hash, token_hash):
        raise HTTPException(status_code=404, detail="Registration request not found")
    result = {
        "status": registration.status,
        "review_note": registration.review_note,
    }
    if registration.status == "Approved" and registration.user_id:
        user = db.query(User).filter(User.id == registration.user_id, User.is_active.is_(True)).first()
        if user:
            result.update({
                "access_token": create_access_token(user.username, user.id, user.session_version),
                "user": UserOut.model_validate(user).model_dump(mode="json"),
            })
        else:
            result["account_active"] = False
    return result


def review_role(reviewer: User):
    return UserRole.driver.value if reviewer.role == UserRole.fleet_manager else UserRole.fleet_manager.value


@router.get("/registrations")
def list_fleet_manager_registrations(
    status_filter: str = "Pending",
    db: Session = Depends(get_db),
    admin: User = Depends(require_roles(UserRole.administrator, UserRole.fleet_manager)),
):
    if status_filter not in {"Pending", "Approved", "Rejected", "All"}:
        raise HTTPException(status_code=422, detail="Status must be Pending, Approved, Rejected, or All")
    query = db.query(AccountRegistration).filter_by(requested_role=review_role(admin))
    if status_filter != "All":
        query = query.filter(AccountRegistration.status == status_filter)
    return [
        _registration_data(registration)
        for registration in query.order_by(AccountRegistration.created_at.desc()).limit(200).all()
    ]


@router.post("/registrations/{registration_id}/approve")
def approve_fleet_manager_registration(
    registration_id: int,
    db: Session = Depends(get_db),
    admin: User = Depends(require_roles(UserRole.administrator, UserRole.fleet_manager)),
):
    registration = db.query(AccountRegistration).filter(
        AccountRegistration.id == registration_id, AccountRegistration.requested_role == review_role(admin)
    ).with_for_update().first()
    if not registration:
        raise HTTPException(status_code=404, detail="Registration request not found")
    if registration.status != "Pending":
        raise HTTPException(status_code=409, detail=f"Registration is already {registration.status.lower()}")
    if db.query(User).filter(
        (User.username == registration.username) | (User.email.ilike(registration.email))
    ).first():
        raise HTTPException(status_code=409, detail="Username or email is already in use; reject this request and ask the applicant to register again")
    if registration.requested_role == UserRole.driver.value:
        check_license(db, registration.license_number, registration.license_expiry)
    check_identity(db, registration.username, registration.email, legacy=True)
    account = User(
        username=registration.username,
        full_name=registration.full_name,
        email=registration.email,
        phone_number=registration.phone_number,
        hashed_password=registration.hashed_password,
        role=UserRole(registration.requested_role),
        license_number=registration.license_number,
        license_category=registration.license_category,
        license_expiry=registration.license_expiry,
        is_active=True,
    )
    try:
        db.add(account)
        db.flush()
        db.add(NotificationPreference(user_id=account.id))
        registration.status = "Approved"
        registration.user_id = account.id
        registration.reviewed_by_user_id = admin.id
        registration.reviewed_at = datetime.now(timezone.utc)
        registration.hashed_password = ""
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(status_code=409, detail="Username or email is already in use; reject this request and ask the applicant to register again") from exc
    return _registration_data(registration)


@router.post("/registrations/{registration_id}/reject")
def reject_fleet_manager_registration(
    registration_id: int,
    payload: RegistrationDecision,
    db: Session = Depends(get_db),
    admin: User = Depends(require_roles(UserRole.administrator, UserRole.fleet_manager)),
):
    registration = db.query(AccountRegistration).filter(
        AccountRegistration.id == registration_id, AccountRegistration.requested_role == review_role(admin)
    ).with_for_update().first()
    if not registration:
        raise HTTPException(status_code=404, detail="Registration request not found")
    if registration.status != "Pending":
        raise HTTPException(status_code=409, detail=f"Registration is already {registration.status.lower()}")
    registration.status = "Rejected"
    registration.review_note = payload.review_note.strip() if payload.review_note else None
    registration.reviewed_by_user_id = admin.id
    registration.reviewed_at = datetime.now(timezone.utc)
    registration.hashed_password = ""
    db.commit()
    return _registration_data(registration)


@router.post("/change-password", status_code=status.HTTP_204_NO_CONTENT)
def change_password(
    payload: ChangePasswordRequest,
    db: Session = Depends(get_db),
    user: User = Depends(require_roles(UserRole.driver)),
):
    if not verify_password(payload.current_password, user.hashed_password):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Current password is incorrect")
    if verify_password(payload.new_password, user.hashed_password):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="New password must be different from the current password")
    user.hashed_password = hash_password(payload.new_password)
    db.commit()
