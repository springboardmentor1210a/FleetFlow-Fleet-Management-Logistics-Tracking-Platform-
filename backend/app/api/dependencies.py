from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session
from app.core.database import get_db
from app.core.security import verify_access_token
from app.models import User
from app.schemas.user import UserRole

READERS = (UserRole.ADMIN, UserRole.FLEET_MANAGER, UserRole.DISPATCHER)
DISPATCH = (UserRole.FLEET_MANAGER, UserRole.DISPATCHER)
SUPERVISORS = (UserRole.ADMIN, UserRole.FLEET_MANAGER)

bearer = HTTPBearer(auto_error=False)

def get_current_user(credentials: HTTPAuthorizationCredentials | None = Depends(bearer), db: Session = Depends(get_db)) -> User:
    failure = HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail='Invalid or missing access token', headers={'WWW-Authenticate': 'Bearer'})
    if not credentials:
        raise failure
    payload = verify_access_token(credentials.credentials)
    if not payload:
        raise failure
    user = db.get(User, payload['sub'])
    if not user or not user.is_active:
        raise failure
    return user

def require_roles(*roles: UserRole):
    def check(user: User = Depends(get_current_user)) -> User:
        if user.role not in [role.value for role in roles]:
            raise HTTPException(status_code=403, detail='Insufficient permissions')
        return user
    return check
