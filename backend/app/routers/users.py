from fastapi import APIRouter, Depends
from fastapi import HTTPException, status
from sqlalchemy.orm import Session
from app.core.database import get_db
from app.schemas.user import UserRoleUpdate
from app.dependencies.auth import require_roles
from app.models.user import User
from app.core.roles import UserRole


router = APIRouter(
    prefix="/users",
    tags=["User Roles"]
)


@router.get("/driver-area")
def driver_area(
    current_user: User = Depends(
        require_roles(UserRole.DRIVER.value)
    )
):
    return {
        "message": "Welcome to the Driver area",
        "user": current_user.full_name,
        "role": current_user.role
    }


@router.get("/fleet-manager-area")
def fleet_manager_area(
    current_user: User = Depends(
        require_roles(UserRole.FLEET_MANAGER.value)
    )
):
    return {
        "message": "Welcome to the Fleet Manager area",
        "user": current_user.full_name,
        "role": current_user.role
    }


@router.get("/admin-area")
def admin_area(
    current_user: User = Depends(
        require_roles(UserRole.ADMINISTRATOR.value)
    )
):
    return {
        "message": "Welcome to the Administrator area",
        "user": current_user.full_name,
        "role": current_user.role
    }


@router.get("/dispatcher-area")
def dispatcher_area(
    current_user: User = Depends(
        require_roles(UserRole.DISPATCHER.value)
    )
):
    return {
        "message": "Welcome to the Dispatcher area",
        "user": current_user.full_name,
        "role": current_user.role
    }
@router.put("/assign-role/{user_id}")
def assign_user_role(
    user_id: int,
    role_data: UserRoleUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(
        require_roles(UserRole.ADMINISTRATOR.value)
    )
):
    user = db.query(User).filter(
        User.id == user_id
    ).first()

    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User not found"
        )

    user.role = role_data.role.value

    db.commit()
    db.refresh(user)

    return {
        "message": "User role updated successfully",
        "user_id": user.id,
        "full_name": user.full_name,
        "role": user.role
    }
@router.get("/all-members")
def get_all_members(
    db: Session = Depends(get_db),
    current_user: User = Depends(
        require_roles(UserRole.ADMINISTRATOR.value)
    )
):
    users = db.query(User).all()

    return {
        "total_members": len(users),
        "members": [
            {
                "id": user.id,
                "username": user.username,
                "full_name": user.full_name,
                "email": user.email,
                "role": user.role,
                "is_active": user.is_active
            }
            for user in users
        ]
    }