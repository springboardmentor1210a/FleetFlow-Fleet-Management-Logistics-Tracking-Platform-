from fastapi import Depends, HTTPException, status
from fastapi.security import OAuth2PasswordBearer
from sqlalchemy.orm import Session
from jose import JWTError

from app.core.database import get_db
from app.core.security import decode_access_token
from app.models.user import User


# Extract JWT token from request
oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/auth/login")


# Verify JWT token and identify the logged-in user
def get_current_user(
    token: str = Depends(oauth2_scheme),
    db: Session = Depends(get_db)
):
    credentials_exception = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Invalid or expired authentication token",
        headers={"WWW-Authenticate": "Bearer"}
    )

    try:
        payload = decode_access_token(token)
        email = payload.get("sub")

        if not email:
            raise credentials_exception

    except JWTError:
        raise credentials_exception

    user = db.query(User).filter(User.email == email).first()

    if user is None:
        raise credentials_exception

    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Account is inactive"
        )

    return user


# Normalize role values for consistent comparison
# Normalize role values
def normalize_role(role):
    if hasattr(role, "value"):
        role = role.value

    return str(role).strip().casefold()


# Check user role and permissions
def require_roles(*allowed_roles):

    normalized_allowed_roles = {
        normalize_role(role)
        for role in allowed_roles
    }

    def role_checker(
        current_user: User = Depends(get_current_user)
    ):

        current_role = normalize_role(current_user.role)

        # Administrator has access to every protected area
        if current_role == normalize_role("Administrator"):
            return current_user

        # Check permissions for all other roles
        if current_role not in normalized_allowed_roles:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You do not have permission to access this resource"
            )

        return current_user

    return role_checker