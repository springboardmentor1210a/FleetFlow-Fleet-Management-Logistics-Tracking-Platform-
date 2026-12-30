from collections import defaultdict

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.roles import UserRole
from app.dependencies.auth import get_current_user

from app.models.user import User
from app.models.vehicle import Vehicle
from app.models.assignment import Assignment
from app.models.maintenance import Maintenance
from app.models.fuel import FuelRecord


router = APIRouter(
    prefix="/reports",
    tags=["Reports"]
)


def get_role(user):
    return str(user.role)


def get_trip_status(assignment):
    if assignment.trip_status:
        return assignment.trip_status

    if assignment.status == "Completed":
        return "Delivered"

    if assignment.status == "In Progress":
        return "In Transit"

    if assignment.status == "Cancelled":
        return "Cancelled"

    return "Assigned"


@router.get("/")
def get_reports(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    role = get_role(current_user)

    manager_roles = [
        UserRole.ADMINISTRATOR.value,
        UserRole.FLEET_MANAGER.value
    ]

    assignment_query = db.query(Assignment)

    if role == UserRole.DRIVER.value:
        assignment_query = assignment_query.filter(
            Assignment.driver_id == current_user.id
        )

    elif role == UserRole.DISPATCHER.value:
        assignment_query = assignment_query.filter(
            Assignment.created_by == current_user.id
        )

    elif role not in manager_roles:
        return {
            "role": role,
            "summary": [],
            "assignments": [],
            "vehicles": [],
            "maintenance": [],
            "driver_performance": [],
            "fuel_summary": {
                "total_records": 0,
                "total_quantity": 0,
                "total_cost": 0,
                "average_cost_per_litre": 0
            },
            "fuel_by_vehicle": [],
            "fuel_by_type": [],
            "fuel_records": []
        }

    # --------------------------------------------------
    # ASSIGNMENTS
    # --------------------------------------------------

    assignments = assignment_query.order_by(
        Assignment.id.desc()
    ).all()

    related_vehicle_ids = list({
        assignment.vehicle_id
        for assignment in assignments
    })

    # --------------------------------------------------
    # VEHICLES
    # --------------------------------------------------

    if role in manager_roles:
        vehicles = db.query(Vehicle).all()
    else:
        vehicles = (
            db.query(Vehicle).filter(
                Vehicle.id.in_(related_vehicle_ids)
            ).all()
            if related_vehicle_ids else []
        )

    vehicle_lookup = {
        vehicle.id: vehicle
        for vehicle in vehicles
    }

    # --------------------------------------------------
    # MAINTENANCE
    # --------------------------------------------------

    if role in manager_roles:
        maintenance = db.query(Maintenance).all()
    else:
        maintenance = []

    # --------------------------------------------------
    # ASSIGNMENT REPORT DATA
    # --------------------------------------------------

    assignment_data = []

    driver_ids = list({
        assignment.driver_id
        for assignment in assignments
    })

    driver_users = db.query(User).filter(
        User.id.in_(driver_ids)
    ).all() if driver_ids else []

    driver_lookup = {
        driver.id: driver
        for driver in driver_users
    }

    creator_ids = list({
        assignment.created_by
        for assignment in assignments
        if assignment.created_by
    })

    creators = db.query(User).filter(
        User.id.in_(creator_ids)
    ).all() if creator_ids else []

    creator_lookup = {
        creator.id: creator
        for creator in creators
    }

    for assignment in assignments:
        vehicle = vehicle_lookup.get(
            assignment.vehicle_id
        )

        driver = driver_lookup.get(
            assignment.driver_id
        )

        creator = creator_lookup.get(
            assignment.created_by
        ) if assignment.created_by else None

        assignment_data.append({
            "id": assignment.id,
            "vehicle_id": assignment.vehicle_id,
            "vehicle_number": (
                vehicle.registration_number
                if vehicle else "Unknown"
            ),
            "driver_id": assignment.driver_id,
            "driver_name": (
                driver.full_name
                if driver else "Unknown"
            ),
            "created_by": assignment.created_by,
            "dispatcher_name": (
                creator.full_name
                if creator else "Unknown"
            ),
            "assignment_date": str(
                assignment.assignment_date
            ),
            "starting_location": assignment.starting_location,
            "destination": assignment.destination,
            "status": assignment.status,
            "trip_status": get_trip_status(assignment),
            "completed_at": (
                str(assignment.completed_at)
                if assignment.completed_at else None
            )
        })

    # --------------------------------------------------
    # DELIVERY PERFORMANCE
    # --------------------------------------------------

    total_trips = len(assignments)

    delivered = sum(
        1 for assignment in assignments
        if get_trip_status(assignment) == "Delivered"
    )

    in_transit = sum(
        1 for assignment in assignments
        if get_trip_status(assignment) == "In Transit"
    )

    assigned = sum(
        1 for assignment in assignments
        if get_trip_status(assignment) == "Assigned"
    )

    cancelled = sum(
        1 for assignment in assignments
        if get_trip_status(assignment) == "Cancelled"
    )

    delivery_performance = {
        "total_trips": total_trips,
        "delivered": delivered,
        "in_transit": in_transit,
        "assigned": assigned,
        "cancelled": cancelled,
        "completion_rate": (
            round(delivered / total_trips * 100, 2)
            if total_trips else 0
        )
    }

    # --------------------------------------------------
    # FLEET UTILIZATION
    # --------------------------------------------------

    total_vehicles = len(vehicles)

    available_vehicles = sum(
        1 for vehicle in vehicles
        if vehicle.status == "Available"
    )

    assigned_vehicles = sum(
        1 for vehicle in vehicles
        if vehicle.status == "Assigned"
    )

    maintenance_vehicles = sum(
        1 for vehicle in vehicles
        if vehicle.status == "Under Maintenance"
    )

    fleet_utilization = {
        "total_vehicles": total_vehicles,
        "available_vehicles": available_vehicles,
        "assigned_vehicles": assigned_vehicles,
        "maintenance_vehicles": maintenance_vehicles,
        "utilization_percentage": (
            round(
                assigned_vehicles / total_vehicles * 100,
                2
            )
            if total_vehicles else 0
        )
    }

    # --------------------------------------------------
    # DRIVER PERFORMANCE
    # --------------------------------------------------

    if role in manager_roles:
        drivers = db.query(User).filter(
            User.role == UserRole.DRIVER.value
        ).all()
    else:
        drivers = driver_users

    total_drivers = len(drivers)

    driver_performance = []

    if role in manager_roles:
        performance = defaultdict(
            lambda: {
                "driver_id": None,
                "driver_name": "",
                "total_trips": 0,
                "delivered": 0,
                "in_transit": 0,
                "assigned": 0,
                "cancelled": 0
            }
        )

        for assignment in assignments:
            driver_id = assignment.driver_id
            driver = performance[driver_id]

            driver["driver_id"] = driver_id

            driver_user = next(
                (
                    item for item in drivers
                    if item.id == driver_id
                ),
                None
            )

            driver["driver_name"] = (
                driver_user.full_name
                if driver_user else "Unknown"
            )

            driver["total_trips"] += 1

            trip_status = get_trip_status(assignment)

            if trip_status == "Delivered":
                driver["delivered"] += 1

            elif trip_status == "In Transit":
                driver["in_transit"] += 1

            elif trip_status == "Assigned":
                driver["assigned"] += 1

            elif trip_status == "Cancelled":
                driver["cancelled"] += 1

        for driver in performance.values():
            total = driver["total_trips"]

            driver["completion_rate"] = (
                round(
                    driver["delivered"] / total * 100,
                    2
                )
                if total else 0
            )

            driver_performance.append(driver)

    # --------------------------------------------------
    # MAINTENANCE REPORT
    # --------------------------------------------------

    total_maintenance = len(maintenance)

    maintenance_cost = sum(
        float(item.cost or 0)
        for item in maintenance
        if item.status != "Cancelled"
    )

    maintenance_data = []

    for item in maintenance:
        vehicle = vehicle_lookup.get(item.vehicle_id)

        maintenance_data.append({
            "id": item.id,
            "maintenance_number": item.maintenance_number,
            "vehicle_id": item.vehicle_id,
            "vehicle_number": (
                vehicle.registration_number
                if vehicle else "Unknown"
            ),
            "status": item.status,
            "cost": float(item.cost or 0),
            "service_date": str(item.service_date)
        })

    # --------------------------------------------------
    # FUEL CONSUMPTION REPORT
    # Only Administrators and Fleet Managers can access.
    # --------------------------------------------------

    fuel_records = []

    fuel_summary = {
        "total_records": 0,
        "total_quantity": 0,
        "total_cost": 0,
        "average_cost_per_litre": 0
    }

    fuel_by_vehicle = []
    fuel_by_type = []

    if role in manager_roles:

        records = db.query(FuelRecord).order_by(
            FuelRecord.fuel_date.desc(),
            FuelRecord.id.desc()
        ).all()

        vehicle_fuel = defaultdict(
            lambda: {
                "vehicle_id": None,
                "vehicle_number": "Unknown",
                "total_records": 0,
                "total_quantity": 0,
                "total_cost": 0
            }
        )

        type_fuel = defaultdict(
            lambda: {
                "fuel_type": "",
                "total_records": 0,
                "total_quantity": 0,
                "total_cost": 0
            }
        )

        total_quantity = 0
        total_cost = 0

        for record in records:
            vehicle = db.query(Vehicle).filter(
                Vehicle.id == record.vehicle_id
            ).first()

            quantity = float(record.quantity or 0)
            cost = float(record.cost or 0)

            total_quantity += quantity
            total_cost += cost

            fuel_records.append({
                "id": record.id,
                "vehicle_id": record.vehicle_id,
                "vehicle_number": (
                    vehicle.registration_number
                    if vehicle else "Unknown"
                ),
                "assignment_id": record.assignment_id,
                "fuel_date": str(record.fuel_date),
                "fuel_type": record.fuel_type,
                "quantity": quantity,
                "cost": cost,
                "odometer_reading": float(
                    record.odometer_reading or 0
                ),
                "fuel_station": record.fuel_station,
                "notes": record.notes
            })

            vehicle_data = vehicle_fuel[record.vehicle_id]

            vehicle_data["vehicle_id"] = record.vehicle_id
            vehicle_data["vehicle_number"] = (
                vehicle.registration_number
                if vehicle else "Unknown"
            )
            vehicle_data["total_records"] += 1
            vehicle_data["total_quantity"] += quantity
            vehicle_data["total_cost"] += cost

            fuel_type = record.fuel_type or "Unknown"

            type_data = type_fuel[fuel_type]

            type_data["fuel_type"] = fuel_type
            type_data["total_records"] += 1
            type_data["total_quantity"] += quantity
            type_data["total_cost"] += cost

        fuel_summary = {
            "total_records": len(records),
            "total_quantity": round(total_quantity, 2),
            "total_cost": round(total_cost, 2),
            "average_cost_per_litre": (
                round(total_cost / total_quantity, 2)
                if total_quantity else 0
            )
        }

        fuel_by_vehicle = [
            {
                **data,
                "total_quantity": round(
                    data["total_quantity"], 2
                ),
                "total_cost": round(
                    data["total_cost"], 2
                )
            }
            for data in vehicle_fuel.values()
        ]

        fuel_by_type = [
            {
                **data,
                "total_quantity": round(
                    data["total_quantity"], 2
                ),
                "total_cost": round(
                    data["total_cost"], 2
                )
            }
            for data in type_fuel.values()
        ]

    # --------------------------------------------------
    # SUMMARY CARDS
    # --------------------------------------------------

    if role == UserRole.DRIVER.value:

        completion_rate = (
            round(delivered / total_trips * 100, 2)
            if total_trips else 0
        )

        summary = [
            {
                "label": "My Total Trips",
                "value": total_trips
            },
            {
                "label": "Delivered Trips",
                "value": delivered
            },
            {
                "label": "In Transit",
                "value": in_transit
            },
            {
                "label": "Cancelled Trips",
                "value": cancelled
            },
            {
                "label": "Completion Rate",
                "value": completion_rate,
                "suffix": "%"
            }
        ]

    elif role == UserRole.DISPATCHER.value:

        summary = [
            {
                "label": "Vehicles Assigned",
                "value": total_vehicles
            },
            {
                "label": "Total Trips",
                "value": total_trips
            },
            {
                "label": "Delivered Trips",
                "value": delivered
            },
            {
                "label": "In Transit",
                "value": in_transit
            },
            {
                "label": "Cancelled Trips",
                "value": cancelled
            }
        ]

    else:

        summary = [
            {
                "label": "Total Vehicles",
                "value": total_vehicles
            },
            {
                "label": "Total Drivers",
                "value": total_drivers
            },
            {
                "label": "Total Assignments",
                "value": total_trips
            },
            {
                "label": "Delivered Trips",
                "value": delivered
            },
            {
                "label": "In Transit",
                "value": in_transit
            },
            {
                "label": "Cancelled Trips",
                "value": cancelled
            },
            {
                "label": "Maintenance Records",
                "value": total_maintenance
            },
            {
                "label": "Maintenance Cost",
                "value": round(maintenance_cost, 2)
            }
        ]

    # --------------------------------------------------
    # FINAL RESPONSE
    # --------------------------------------------------

    return {
        "role": role,

        "summary": summary,

        "assignments": assignment_data,

        "vehicles": [
            {
                "id": vehicle.id,
                "registration_number": vehicle.registration_number,
                "vehicle_type": vehicle.vehicle_type,
                "status": vehicle.status
            }
            for vehicle in vehicles
        ],

        "fleet_utilization": fleet_utilization,

        "delivery_performance": delivery_performance,

        "maintenance": maintenance_data,

        "driver_performance": driver_performance,

        "fuel_summary": fuel_summary,

        "fuel_by_vehicle": fuel_by_vehicle,

        "fuel_by_type": fuel_by_type,

        "fuel_records": fuel_records
    }