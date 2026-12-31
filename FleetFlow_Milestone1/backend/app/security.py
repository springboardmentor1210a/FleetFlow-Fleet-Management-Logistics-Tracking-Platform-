from datetime import datetime, timedelta, timezone
from jose import jwt, JWTError
from passlib.context import CryptContext
from app.config import settings

ALGORITHM = "HS256"
pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")

def hash_password(password: str) -> str:
    return pwd_context.hash(password)

def verify_password(plain_password: str, hashed_password: str) -> bool:
    return pwd_context.verify(plain_password, hashed_password)

def create_access_token(subject: str, user_id: int, version: int) -> str:
    expires = datetime.now(timezone.utc) + timedelta(minutes=settings.access_token_expire_minutes)
    return jwt.encode({"sub": subject, "exp": expires, "uid": user_id, "ver": version}, settings.secret_key, algorithm=ALGORITHM)

def token_user(db, token: str):
    from app.models import User
    try:
        payload = jwt.decode(token, settings.secret_key, algorithms=[ALGORITHM])
        username = payload.get("sub")
        if not isinstance(username, str):
            return None
        query = db.query(User).filter_by(username=username, is_active=True, must_change_password=False)
        # A former username can be reassigned. A username alone cannot authenticate its new owner.
        if "uid" not in payload:
            return None
        return query.filter_by(id=payload["uid"], session_version=payload.get("ver")).first()
    except JWTError:
        return None
