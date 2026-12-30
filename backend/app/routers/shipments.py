from datetime import datetime, timezone
from uuid import uuid4

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.roles import UserRole

from app.dependencies.auth import (
    get_current_user,
    require_roles
)

from app.models.shipment import Shipment
from app.models.shipment_status_history import ShipmentStatusHistory
from app.models.assignment import Assignment
from app.models.user import User

from app.schemas.shipment import (
    ShipmentCreate,
    ShipmentUpdate,
    ShipmentResponse
)


router = APIRouter(
    prefix="/shipments",
    tags=["Shipments"]
)


MANAGER_ROLES = [
    UserRole.ADMINISTRATOR,
    UserRole.FLEET_MANAGER,
    UserRole.DISPATCHER
]


VALID_STATUSES = [
    "Created",
    "Assigned",
    "In Transit",
    "Delayed",
    "Delivered",
    "Cancelled"
]


def get_role(user):
    role = user.role

    if hasattr(role, "value"):
        role = role.value

    return str(role).strip().casefold()


def get_accessible_shipment(
    db: Session,
    shipment_id: int,
    current_user: User
):

    shipment = db.query(Shipment).filter(
        Shipment.id == shipment_id
    ).first()

    if not shipment:
        raise HTTPException(
            status_code=404,
            detail="Shipment not found"
        )

    role = get_role(current_user)

    if role == UserRole.DRIVER.value.casefold():

        assignment = db.query(Assignment).filter(
            Assignment.id == shipment.assignment_id
        ).first()

        if not assignment or assignment.driver_id != current_user.id:
            raise HTTPException(
                status_code=403,
                detail="You can only access your assigned shipments"
            )

    elif role in [
        UserRole.ADMINISTRATOR.value.casefold(),
        UserRole.FLEET_MANAGER.value.casefold(),
        UserRole.DISPATCHER.value.casefold()
    ]:
        pass

    else:
        raise HTTPException(
            status_code=403,
            detail="Access denied"
        )

    return shipment


@router.post(
    "/",
    status_code=status.HTTP_201_CREATED
)
def create_shipment(
    data: ShipmentCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(
        require_roles(*MANAGER_ROLES)
    )
):

    if data.assignment_id is not None:

        assignment = db.query(Assignment).filter(
            Assignment.id == data.assignment_id
        ).first()

        if not assignment:
            raise HTTPException(
                status_code=404,
                detail="Assignment not found"
            )

        if assignment.status not in ["Active", "In Progress"]:
            raise HTTPException(
                status_code=400,
                detail="Cannot link shipment to an inactive assignment"
            )

    shipment = Shipment(
        tracking_number=f"FF-{uuid4().hex[:10].upper()}",
        shipment_name=data.shipment_name,
        description=data.description,
        pickup_location=data.pickup_location,
        delivery_location=data.delivery_location,
        assignment_id=data.assignment_id,
        status=(
            "Assigned"
            if data.assignment_id is not None
            else "Created"
        ),
        created_by=current_user.id
    )

    db.add(shipment)
    db.commit()
    db.refresh(shipment)

    return {
        "message": "Shipment created successfully",
        "shipment": ShipmentResponse.model_validate(shipment)
    }


@router.get("/")
def get_shipments(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):

    query = db.query(Shipment)

    role = get_role(current_user)

    if role == UserRole.DRIVER.value.casefold():

        assignment_ids = db.query(
            Assignment.id
        ).filter(
            Assignment.driver_id == current_user.id
        )

        query = query.filter(
            Shipment.assignment_id.in_(assignment_ids)
        )

    elif role in [
        UserRole.ADMINISTRATOR.value.casefold(),
        UserRole.FLEET_MANAGER.value.casefold(),
        UserRole.DISPATCHER.value.casefold()
    ]:
        pass

    else:
        raise HTTPException(
            status_code=403,
            detail="Access denied"
        )

    shipments = query.order_by(
        Shipment.id.desc()
    ).all()

    return {
        "shipments": [
            ShipmentResponse.model_validate(shipment)
            for shipment in shipments
        ]
    }


@router.get("/{shipment_id}")
def get_shipment(
    shipment_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):

    shipment = get_accessible_shipment(
        db,
        shipment_id,
        current_user
    )

    return ShipmentResponse.model_validate(shipment)


@router.put("/{shipment_id}")
def update_shipment(
    shipment_id: int,
    data: ShipmentUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(
        require_roles(*MANAGER_ROLES)
    )
):

    shipment = get_accessible_shipment(
        db,
        shipment_id,
        current_user
    )

    if shipment.status in ["Delivered", "Cancelled"]:
        raise HTTPException(
            status_code=400,
            detail="Completed or cancelled shipments cannot be updated"
        )

    update_data = data.model_dump(
        exclude_unset=True
    )

    if "status" in update_data:
        raise HTTPException(
            status_code=400,
            detail="Use the shipment status endpoint to update status"
        )

    if "assignment_id" in update_data:

        assignment_id = update_data["assignment_id"]

        if assignment_id is not None:

            assignment = db.query(Assignment).filter(
                Assignment.id == assignment_id
            ).first()

            if not assignment:
                raise HTTPException(
                    status_code=404,
                    detail="Assignment not found"
                )

            if assignment.status not in ["Active", "In Progress"]:
                raise HTTPException(
                    status_code=400,
                    detail="Cannot link shipment to an inactive assignment"
                )

            if shipment.status == "Created":
                shipment.status = "Assigned"

    for key, value in update_data.items():
        setattr(shipment, key, value)

    db.commit()
    db.refresh(shipment)

    return {
        "message": "Shipment updated successfully"
    }


@router.patch("/{shipment_id}/status")
def update_shipment_status(
    shipment_id: int,
    new_status: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):

    shipment = get_accessible_shipment(
        db,
        shipment_id,
        current_user
    )

    if new_status not in VALID_STATUSES:
        raise HTTPException(
            status_code=400,
            detail="Invalid shipment status"
        )

    role = get_role(current_user)

    if new_status in ["Assigned", "Cancelled"]:
        if role not in [
            UserRole.ADMINISTRATOR.value.casefold(),
            UserRole.FLEET_MANAGER.value.casefold(),
            UserRole.DISPATCHER.value.casefold()
        ]:
            raise HTTPException(
                status_code=403,
                detail="You cannot set this shipment status"
            )

    if new_status in ["In Transit", "Delivered", "Delayed"]:
        if role not in [
            UserRole.ADMINISTRATOR.value.casefold(),
            UserRole.FLEET_MANAGER.value.casefold(),
            UserRole.DISPATCHER.value.casefold(),
            UserRole.DRIVER.value.casefold()
        ]:
            raise HTTPException(
                status_code=403,
                detail="Access denied"
            )

    if new_status == "Assigned" and shipment.assignment_id is None:
        raise HTTPException(
            status_code=400,
            detail="Assign a vehicle and driver before assigning shipment"
        )

    if shipment.status in ["Delivered", "Cancelled"]:
        raise HTTPException(
            status_code=400,
            detail="Shipment is already completed or cancelled"
        )

    previous_status = shipment.status

    if previous_status == new_status:
        raise HTTPException(
            status_code=400,
            detail="Shipment already has this status"
        )

    if new_status == "Delivered":
        shipment.delivered_at = datetime.now(timezone.utc)

    shipment.status = new_status

    history = ShipmentStatusHistory(
        shipment_id=shipment.id,
        previous_status=previous_status,
        new_status=new_status,
        updated_by=current_user.id
    )

    db.add(history)
    db.commit()
    db.refresh(shipment)

    return {
        "message": "Shipment status updated successfully",
        "previous_status": previous_status,
        "current_status": shipment.status,
        "updated_at": history.updated_at
    }


@router.delete("/{shipment_id}")
def delete_shipment(
    shipment_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(
        require_roles(*MANAGER_ROLES)
    )
):

    shipment = db.query(Shipment).filter(
        Shipment.id == shipment_id
    ).first()

    if not shipment:
        raise HTTPException(
            status_code=404,
            detail="Shipment not found"
        )

    if shipment.status not in ["Created", "Cancelled"]:
        raise HTTPException(
            status_code=400,
            detail="Only Created or Cancelled shipments can be deleted"
        )

    db.delete(shipment)
    db.commit()

    return {
        "message": "Shipment deleted successfully"
    }


@router.get("/{shipment_id}/history")
def get_shipment_history(
    shipment_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):

    shipment = get_accessible_shipment(
        db,
        shipment_id,
        current_user
    )

    history_records = db.query(
        ShipmentStatusHistory
    ).filter(
        ShipmentStatusHistory.shipment_id == shipment.id
    ).order_by(
        ShipmentStatusHistory.updated_at.asc()
    ).all()

    return {
        "tracking_number": shipment.tracking_number,
        "current_status": shipment.status,
        "total_updates": len(history_records),
        "history": [
            {
                "id": record.id,
                "previous_status": record.previous_status,
                "new_status": record.new_status,
                "remarks": record.remarks,
                "updated_by": record.updated_by,
                "updated_at": record.updated_at
            }
            for record in history_records
        ]
    }