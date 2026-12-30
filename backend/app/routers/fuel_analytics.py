from collections import defaultdict

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.roles import UserRole
from app.dependencies.auth import get_current_user

from app.models.user import User
from app.models.vehicle import Vehicle
from app.models.fuel import FuelRecord


router = APIRouter(
    prefix="/fuel-analytics",
    tags=["Fuel Analytics"]
)


# --------------------------------------------------
# ROLE ACCESS
# --------------------------------------------------

def check_fuel_analytics_access(current_user: User):

    allowed_roles = [
        UserRole.ADMINISTRATOR.value,
        UserRole.FLEET_MANAGER.value
    ]

    if current_user.role not in allowed_roles:
        raise HTTPException(
            status_code=403,
            detail="Only Administrator and Fleet Manager can access fuel analytics."
        )


# --------------------------------------------------
# FUEL OVERVIEW
# --------------------------------------------------

@router.get("/overview")
def get_fuel_overview(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):

    check_fuel_analytics_access(current_user)

    records = db.query(FuelRecord).all()

    total_records = len(records)

    total_quantity = sum(
        float(record.quantity or 0)
        for record in records
    )

    total_cost = sum(
        float(record.cost or 0)
        for record in records
    )

    vehicles_refueled = len(set(
        record.vehicle_id for record in records
    ))

    return {
        "total_fuel_records": total_records,
        "vehicles_refueled": vehicles_refueled,
        "total_fuel_consumed_litres": round(
            total_quantity, 2
        ),
        "total_fuel_expenditure": round(
            total_cost, 2
        ),
        "average_cost_per_litre": round(
            total_cost / total_quantity, 2
        ) if total_quantity else 0
    }


# --------------------------------------------------
# VEHICLE-WISE FUEL PERFORMANCE
# --------------------------------------------------

@router.get("/vehicle-performance")
def get_fuel_vehicle_performance(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):

    check_fuel_analytics_access(current_user)

    vehicles = db.query(Vehicle).all()

    records = db.query(FuelRecord).order_by(
        FuelRecord.fuel_date.asc(),
        FuelRecord.id.asc()
    ).all()

    performance = []

    for vehicle in vehicles:

        vehicle_records = [
            record for record in records
            if record.vehicle_id == vehicle.id
        ]

        total_quantity = sum(
            float(record.quantity or 0)
            for record in vehicle_records
        )

        total_cost = sum(
            float(record.cost or 0)
            for record in vehicle_records
        )

        estimated_distance = 0
        interval_fuel_quantity = 0
        valid_intervals = 0

        # Distance requires at least two valid odometer readings.
        for index in range(1, len(vehicle_records)):

            previous_record = vehicle_records[index - 1]
            current_record = vehicle_records[index]

            distance = (
                float(current_record.odometer_reading)
                - float(previous_record.odometer_reading)
            )

            if distance > 0:

                estimated_distance += distance

                interval_fuel_quantity += float(
                    current_record.quantity or 0
                )

                valid_intervals += 1

        # Calculate efficiency only when valid distance
        # and fuel quantity are available.
        estimated_efficiency = None

        if (
            valid_intervals > 0
            and interval_fuel_quantity > 0
        ):
            estimated_efficiency = round(
                estimated_distance / interval_fuel_quantity,
                2
            )

        # Return None instead of zero when distance
        # cannot yet be calculated.
        distance_value = (
            round(estimated_distance, 2)
            if valid_intervals > 0
            else None
        )

        performance.append({
            "vehicle_id": vehicle.id,
            "registration_number": vehicle.registration_number,
            "vehicle_type": vehicle.vehicle_type,
            "fuel_type": vehicle.fuel_type,

            "total_fuel_records": len(vehicle_records),

            "total_fuel_quantity_litres": round(
                total_quantity, 2
            ),

            "total_fuel_cost": round(
                total_cost, 2
            ),

            "latest_odometer_reading": (
                float(vehicle_records[-1].odometer_reading)
                if vehicle_records else None
            ),

            "estimated_distance_km": distance_value,

            "estimated_fuel_efficiency_km_per_litre": (
                estimated_efficiency
            )
        })

    performance.sort(
        key=lambda item: item["total_fuel_quantity_litres"],
        reverse=True
    )

    return {
        "total_vehicles": len(vehicles),
        "vehicle_fuel_performance": performance
    }


# --------------------------------------------------
# MONTHLY FUEL CONSUMPTION TRENDS
# --------------------------------------------------

@router.get("/monthly-trends")
def get_monthly_fuel_trends(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):

    check_fuel_analytics_access(current_user)

    records = db.query(FuelRecord).order_by(
        FuelRecord.fuel_date.asc(),
        FuelRecord.id.asc()
    ).all()

    monthly_data = defaultdict(lambda: {
        "total_fuel_records": 0,
        "total_fuel_quantity_litres": 0,
        "total_fuel_expenditure": 0
    })

    for record in records:

        month_key = record.fuel_date.strftime("%Y-%m")

        monthly_data[month_key]["total_fuel_records"] += 1

        monthly_data[month_key]["total_fuel_quantity_litres"] += (
            float(record.quantity or 0)
        )

        monthly_data[month_key]["total_fuel_expenditure"] += (
            float(record.cost or 0)
        )

    trends = []

    for month in sorted(monthly_data.keys()):

        data = monthly_data[month]

        trends.append({
            "month": month,
            "total_fuel_records": data["total_fuel_records"],
            "total_fuel_quantity_litres": round(
                data["total_fuel_quantity_litres"], 2
            ),
            "total_fuel_expenditure": round(
                data["total_fuel_expenditure"], 2
            )
        })

    return {
        "total_months": len(trends),
        "monthly_fuel_trends": trends
    }