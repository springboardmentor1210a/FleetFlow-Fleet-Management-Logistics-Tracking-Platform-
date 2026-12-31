from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session
from app.api.dependencies import get_current_user, require_roles, SUPERVISORS
from app.core.database import get_db
from app.core.security import create_access_token, hash_password, verify_password
from app.models import User
from app.models.operations import Event
from app.schemas.user import UserRegister, UserResponse, TokenResponse

router = APIRouter(prefix='/api/auth', tags=['Authentication'])

@router.post('/register', response_model=UserResponse, status_code=201)
def register(data: UserRegister, db: Session = Depends(get_db),
             actor: User = Depends(require_roles(*SUPERVISORS))):
    email = str(data.email).lower()
    if db.scalar(select(User).where(User.email == email)):
        raise HTTPException(409, 'Email already registered')
    user = User(full_name=data.full_name, email=email, hashed_password=hash_password(data.password), role=data.role.value)
    db.add(user)
    db.add(Event(kind="User management", subject=email[:80], message=f"{actor.full_name} added {data.role.value}"))
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, 'Email already registered')
    db.refresh(user)
    return user

@router.post('/login', response_model=TokenResponse)
def login(form: OAuth2PasswordRequestForm = Depends(), db: Session = Depends(get_db)):
    user = db.scalar(select(User).where(User.email == form.username.lower()))
    if not user or not verify_password(form.password, user.hashed_password):
        raise HTTPException(status_code=401, detail='Invalid email or password')
    if not user.is_active:
        raise HTTPException(status_code=403, detail='Account inactive')
    return TokenResponse(access_token=create_access_token(user.id))

@router.get('/me', response_model=UserResponse)
def me(user: User = Depends(get_current_user)):
    return user
