
from datetime import date
from collections import defaultdict

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.roles import UserRole
from app.dependencies.auth import get_current_user

from app.models.user import User
from app.models.vehicle import Vehicle
from app.models.assignment import Assignment
from app.models.maintenance import Maintenance
from app.models.attendance import Attendance


router = APIRouter(
    prefix="/analytics",
    tags=["Operational Analytics"]
)


# --------------------------------------------------
# ROLE ACCESS
# --------------------------------------------------

def check_analytics_access(current_user: User):

    role = current_user.role

    if hasattr(role, "value"):
        role = role.value

    allowed_roles = [
        UserRole.ADMINISTRATOR.value,
        UserRole.FLEET_MANAGER.value,
        UserRole.DISPATCHER.value
    ]

    if role not in allowed_roles:
        raise HTTPException(
            status_code=403,
            detail="You do not have permission to access analytics."
        )


# --------------------------------------------------
# TRIP STATUS HELPER
# --------------------------------------------------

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


# --------------------------------------------------
# ATTENDANCE SUMMARY HELPER
# --------------------------------------------------

def calculate_attendance_summary(records):

    present = sum(
        1 for record in records if record.status == "Present"
    )

    absent = sum(
        1 for record in records if record.status == "Absent"
    )

    leave = sum(
        1 for record in records if record.status == "Leave"
    )

    recorded_days = len(records)

    percentage = (
        round(present / recorded_days * 100, 2)
        if recorded_days else None
    )

    return {
        "recorded_days": recorded_days,
        "present_days": present,
        "absent_days": absent,
        "leave_days": leave,
        "attendance_percentage": percentage
    }


# --------------------------------------------------
# DRIVER-ONLY STATISTICS
# Driver can view only their own statistics.
# --------------------------------------------------

@router.get("/my-driver-statistics")
def get_my_driver_statistics(
    year: int = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):

    role = current_user.role

    if hasattr(role, "value"):
        role = role.value

    if role != UserRole.DRIVER.value:
        raise HTTPException(
            status_code=403,
            detail="This endpoint is available only to Drivers."
        )

    selected_year = year if year is not None else date.today().year

    if selected_year < 2000 or selected_year > 2100:
        raise HTTPException(
            status_code=400,
            detail="Invalid year."
        )

    driver_id = current_user.id

    assignments = db.query(Assignment).filter(
        Assignment.driver_id == driver_id
    ).all()

    attendance_records = db.query(Attendance).filter(
        Attendance.driver_id == driver_id
    ).order_by(
        Attendance.attendance_date.desc()
    ).all()

    completed = sum(
        1 for a in assignments
        if get_trip_status(a) == "Delivered"
    )

    ongoing = sum(
        1 for a in assignments
        if get_trip_status(a) == "In Transit"
    )

    cancelled = sum(
        1 for a in assignments
        if get_trip_status(a) == "Cancelled"
    )

    assigned = sum(
        1 for a in assignments
        if get_trip_status(a) == "Assigned"
    )

    total = len(assignments)
    eligible = total - cancelled

    # Monthly statistics

    monthly_data = defaultdict(lambda: {
        "total_trips": 0,
        "completed_trips": 0,
        "ongoing_trips": 0,
        "cancelled_trips": 0,
        "assigned_trips": 0,
        "recorded_days": 0,
        "present_days": 0,
        "absent_days": 0,
        "leave_days": 0
    })

    for assignment in assignments:

        if (
            get_trip_status(assignment) == "Delivered"
            and assignment.completed_at
        ):
            trend_date = assignment.completed_at.date()

        elif assignment.created_at:
            trend_date = assignment.created_at.date()

        else:
            trend_date = assignment.assignment_date

        if not trend_date or trend_date.year != selected_year:
            continue

        month_key = trend_date.strftime("%Y-%m")

        data = monthly_data[month_key]

        data["total_trips"] += 1

        trip_status = get_trip_status(assignment)

        if trip_status == "Delivered":
            data["completed_trips"] += 1

        elif trip_status == "In Transit":
            data["ongoing_trips"] += 1

        elif trip_status == "Cancelled":
            data["cancelled_trips"] += 1

        else:
            data["assigned_trips"] += 1

    for record in attendance_records:

        if record.attendance_date.year != selected_year:
            continue

        month_key = record.attendance_date.strftime("%Y-%m")

        data = monthly_data[month_key]

        data["recorded_days"] += 1

        if record.status == "Present":
            data["present_days"] += 1

        elif record.status == "Absent":
            data["absent_days"] += 1

        elif record.status == "Leave":
            data["leave_days"] += 1

    monthly_trends = []

    for month in sorted(monthly_data.keys()):

        data = monthly_data[month]

        month_eligible = (
            data["total_trips"] - data["cancelled_trips"]
        )

        attendance_percentage = (
            round(
                data["present_days"] / data["recorded_days"] * 100,
                2
            )
            if data["recorded_days"] else None
        )

        monthly_trends.append({
            "month": month,
            "total_trips": data["total_trips"],
            "completed_trips": data["completed_trips"],
            "ongoing_trips": data["ongoing_trips"],
            "cancelled_trips": data["cancelled_trips"],
            "assigned_trips": data["assigned_trips"],
            "completion_rate_percentage": (
                round(
                    data["completed_trips"] / month_eligible * 100,
                    2
                ) if month_eligible else 0
            ),
            "recorded_days": data["recorded_days"],
            "present_days": data["present_days"],
            "absent_days": data["absent_days"],
            "leave_days": data["leave_days"],
            "attendance_percentage": attendance_percentage
        })

    return {
        "driver": {
            "driver_id": current_user.id,
            "driver_name": current_user.full_name,
            "username": current_user.username,
            "is_active": current_user.is_active,
            "duty_status": (
                "Off Duty"
                if current_user.is_off_duty
                else "On Duty"
            )
        },
        "trips": {
            "total_trips": total,
            "completed_trips": completed,
            "ongoing_trips": ongoing,
            "cancelled_trips": cancelled,
            "assigned_trips": assigned,
            "completion_rate_percentage": (
                round(completed / eligible * 100, 2)
                if eligible else 0
            )
        },
        "attendance": calculate_attendance_summary(
            attendance_records
        ),
        "year": selected_year,
        "monthly_driver_performance": monthly_trends
    }


# --------------------------------------------------
# FLEET UTILIZATION
# --------------------------------------------------

@router.get("/fleet-utilization")
def get_fleet_utilization(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):

    check_analytics_access(current_user)

    vehicles = db.query(Vehicle).all()

    total = len(vehicles)

    available = sum(1 for v in vehicles if v.status == "Available")
    assigned = sum(1 for v in vehicles if v.status == "Assigned")

    under_maintenance = sum(
        1 for v in vehicles if v.status == "Under Maintenance"
    )

    operational = total - under_maintenance

    return {
        "total_vehicles": total,
        "available_vehicles": available,
        "assigned_vehicles": assigned,
        "vehicles_under_maintenance": under_maintenance,
        "operational_vehicles": operational,
        "fleet_utilization_percentage": (
            round(assigned / total * 100, 2) if total else 0
        ),
        "operational_utilization_percentage": (
            round(assigned / operational * 100, 2) if operational else 0
        )
    }


# --------------------------------------------------
# TRIP PERFORMANCE
# --------------------------------------------------

@router.get("/trip-performance")
def get_trip_performance(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):

    check_analytics_access(current_user)

    assignments = db.query(Assignment).all()

    total = len(assignments)

    delivered = sum(
        1 for a in assignments if get_trip_status(a) == "Delivered"
    )

    in_transit = sum(
        1 for a in assignments if get_trip_status(a) == "In Transit"
    )

    assigned = sum(
        1 for a in assignments if get_trip_status(a) == "Assigned"
    )

    cancelled = sum(
        1 for a in assignments if get_trip_status(a) == "Cancelled"
    )

    eligible = total - cancelled

    return {
        "total_trips": total,
        "completed_trips": delivered,
        "ongoing_trips": in_transit,
        "assigned_trips": assigned,
        "cancelled_trips": cancelled,
        "eligible_trips": eligible,
        "completion_rate_percentage": (
            round(delivered / eligible * 100, 2) if eligible else 0
        )
    }


# --------------------------------------------------
# DRIVER PERFORMANCE
# --------------------------------------------------

@router.get("/driver-performance")
def get_driver_performance(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):

    check_analytics_access(current_user)

    drivers = db.query(User).filter(
        User.role == UserRole.DRIVER.value
    ).order_by(User.full_name.asc()).all()

    assignments = db.query(Assignment).all()
    attendance_records = db.query(Attendance).all()

    performance = []

    for driver in drivers:

        driver_assignments = [
            a for a in assignments if a.driver_id == driver.id
        ]

        driver_attendance = [
            a for a in attendance_records if a.driver_id == driver.id
        ]

        total = len(driver_assignments)

        completed = sum(
            1 for a in driver_assignments
            if get_trip_status(a) == "Delivered"
        )

        ongoing = sum(
            1 for a in driver_assignments
            if get_trip_status(a) == "In Transit"
        )

        cancelled = sum(
            1 for a in driver_assignments
            if get_trip_status(a) == "Cancelled"
        )

        eligible = total - cancelled

        attendance_summary = calculate_attendance_summary(
            driver_attendance
        )

        performance.append({
            "driver_id": driver.id,
            "driver_name": driver.full_name,
            "username": driver.username,
            "is_active": driver.is_active,
            "duty_status": (
                "Off Duty" if driver.is_off_duty else "On Duty"
            ),
            "total_trips": total,
            "completed_trips": completed,
            "ongoing_trips": ongoing,
            "cancelled_trips": cancelled,
            "completion_rate_percentage": (
                round(completed / eligible * 100, 2) if eligible else 0
            ),
            "attendance": attendance_summary
        })

    return {
        "total_drivers": len(drivers),
        "active_drivers": sum(1 for d in drivers if d.is_active),
        "inactive_drivers": sum(1 for d in drivers if not d.is_active),
        "on_duty_drivers": sum(
            1 for d in drivers if d.is_active and not d.is_off_duty
        ),
        "off_duty_drivers": sum(
            1 for d in drivers if d.is_active and d.is_off_duty
        ),
        "driver_performance": performance
    }


# --------------------------------------------------
# INDIVIDUAL DRIVER PERFORMANCE
# --------------------------------------------------

@router.get("/driver-performance/{driver_id}")
def get_individual_driver_performance(
    driver_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):

    check_analytics_access(current_user)

    driver = db.query(User).filter(
        User.id == driver_id,
        User.role == UserRole.DRIVER.value
    ).first()

    if not driver:
        raise HTTPException(
            status_code=404,
            detail="Driver not found."
        )

    assignments = db.query(Assignment).filter(
        Assignment.driver_id == driver_id
    ).all()

    attendance_records = db.query(Attendance).filter(
        Attendance.driver_id == driver_id
    ).order_by(Attendance.attendance_date.desc()).all()

    completed = sum(
        1 for a in assignments
        if get_trip_status(a) == "Delivered"
    )

    ongoing = sum(
        1 for a in assignments
        if get_trip_status(a) == "In Transit"
    )

    cancelled = sum(
        1 for a in assignments
        if get_trip_status(a) == "Cancelled"
    )

    eligible = len(assignments) - cancelled

    return {
        "driver": {
            "driver_id": driver.id,
            "driver_name": driver.full_name,
            "username": driver.username,
            "is_active": driver.is_active,
            "duty_status": (
                "Off Duty" if driver.is_off_duty else "On Duty"
            )
        },
        "trips": {
            "total_trips": len(assignments),
            "completed_trips": completed,
            "ongoing_trips": ongoing,
            "cancelled_trips": cancelled,
            "assigned_trips": sum(
                1 for a in assignments
                if get_trip_status(a) == "Assigned"
            ),
            "completion_rate_percentage": (
                round(completed / eligible * 100, 2)
                if eligible else 0
            )
        },
        "attendance": calculate_attendance_summary(
            attendance_records
        ),
        "attendance_records": [
            {
                "attendance_id": record.id,
                "attendance_date": record.attendance_date,
                "status": record.status,
                "check_in": record.check_in,
                "check_out": record.check_out,
                "notes": record.notes
            }
            for record in attendance_records
        ]
    }


# --------------------------------------------------
# INDIVIDUAL DRIVER MONTHLY PERFORMANCE TRENDS
# --------------------------------------------------

@router.get("/driver-performance/{driver_id}/monthly-trends")
def get_driver_monthly_trends(
    driver_id: int,
    year: int = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):

    check_analytics_access(current_user)

    selected_year = year if year is not None else date.today().year

    if selected_year < 2000 or selected_year > 2100:
        raise HTTPException(
            status_code=400,
            detail="Invalid year."
        )

    driver = db.query(User).filter(
        User.id == driver_id,
        User.role == UserRole.DRIVER.value
    ).first()

    if not driver:
        raise HTTPException(
            status_code=404,
            detail="Driver not found."
        )

    assignments = db.query(Assignment).filter(
        Assignment.driver_id == driver_id
    ).all()

    attendance_records = db.query(Attendance).filter(
        Attendance.driver_id == driver_id
    ).all()

    monthly_data = defaultdict(lambda: {
        "total_trips": 0,
        "completed_trips": 0,
        "ongoing_trips": 0,
        "cancelled_trips": 0,
        "assigned_trips": 0,
        "recorded_days": 0,
        "present_days": 0,
        "absent_days": 0,
        "leave_days": 0
    })

    for assignment in assignments:

        if (
            get_trip_status(assignment) == "Delivered"
            and assignment.completed_at
        ):
            trend_date = assignment.completed_at.date()

        elif assignment.created_at:
            trend_date = assignment.created_at.date()

        else:
            trend_date = assignment.assignment_date

        if not trend_date or trend_date.year != selected_year:
            continue

        month_key = trend_date.strftime("%Y-%m")

        monthly_data[month_key]["total_trips"] += 1

        status = get_trip_status(assignment)

        if status == "Delivered":
            monthly_data[month_key]["completed_trips"] += 1

        elif status == "In Transit":
            monthly_data[month_key]["ongoing_trips"] += 1

        elif status == "Cancelled":
            monthly_data[month_key]["cancelled_trips"] += 1

        else:
            monthly_data[month_key]["assigned_trips"] += 1

    for record in attendance_records:

        if record.attendance_date.year != selected_year:
            continue

        month_key = record.attendance_date.strftime("%Y-%m")

        monthly_data[month_key]["recorded_days"] += 1

        if record.status == "Present":
            monthly_data[month_key]["present_days"] += 1

        elif record.status == "Absent":
            monthly_data[month_key]["absent_days"] += 1

        elif record.status == "Leave":
            monthly_data[month_key]["leave_days"] += 1

    trends = []

    for month in sorted(monthly_data.keys()):

        data = monthly_data[month]

        eligible = (
            data["total_trips"] - data["cancelled_trips"]
        )

        attendance_percentage = (
            round(
                data["present_days"] / data["recorded_days"] * 100,
                2
            )
            if data["recorded_days"] else None
        )

        trends.append({
            "month": month,
            "total_trips": data["total_trips"],
            "completed_trips": data["completed_trips"],
            "ongoing_trips": data["ongoing_trips"],
            "cancelled_trips": data["cancelled_trips"],
            "assigned_trips": data["assigned_trips"],
            "completion_rate_percentage": (
                round(
                    data["completed_trips"] / eligible * 100, 2
                ) if eligible else 0
            ),
            "recorded_days": data["recorded_days"],
            "present_days": data["present_days"],
            "absent_days": data["absent_days"],
            "leave_days": data["leave_days"],
            "attendance_percentage": attendance_percentage
        })

    return {
        "driver_id": driver.id,
        "driver_name": driver.full_name,
        "year": selected_year,
        "total_months": len(trends),
        "monthly_driver_performance": trends
    }


# --------------------------------------------------
# OPERATIONAL EFFICIENCY
# --------------------------------------------------

@router.get("/operational-efficiency")
def get_operational_efficiency(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):

    check_analytics_access(current_user)

    records = db.query(Maintenance).all()

    scheduled = sum(1 for m in records if m.status == "Scheduled")
    in_progress = sum(1 for m in records if m.status == "In Progress")
    completed = sum(1 for m in records if m.status == "Completed")
    cancelled = sum(1 for m in records if m.status == "Cancelled")

    today = date.today()

    overdue = sum(
        1 for m in records
        if m.status == "Scheduled" and m.service_date < today
    )

    maintenance_cost = sum(
        float(m.cost or 0) for m in records
        if m.status != "Cancelled"
    )

    downtime_days = 0

    for m in records:

        if m.status == "Completed" and m.actual_completion_date:
            downtime_days += max(
                0, (m.actual_completion_date - m.service_date).days
            )

        elif m.status == "In Progress":
            downtime_days += max(
                0, (today - m.service_date).days
            )

    vehicles_under_maintenance = db.query(Vehicle).filter(
        Vehicle.status == "Under Maintenance"
    ).count()

    return {
        "total_maintenance_records": len(records),
        "scheduled_maintenance": scheduled,
        "in_progress_maintenance": in_progress,
        "completed_maintenance": completed,
        "cancelled_maintenance": cancelled,
        "overdue_maintenance": overdue,
        "total_maintenance_cost": round(maintenance_cost, 2),
        "estimated_downtime_days": downtime_days,
        "vehicles_under_maintenance": vehicles_under_maintenance
    }


# --------------------------------------------------
# OVERALL OPERATIONAL OVERVIEW
# --------------------------------------------------

@router.get("/overview")
def get_operational_overview(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):

    check_analytics_access(current_user)

    vehicles = db.query(Vehicle).all()
    assignments = db.query(Assignment).all()

    drivers = db.query(User).filter(
        User.role == UserRole.DRIVER.value
    ).all()

    maintenance = db.query(Maintenance).all()

    total = len(assignments)

    completed = sum(
        1 for a in assignments if get_trip_status(a) == "Delivered"
    )

    cancelled = sum(
        1 for a in assignments if get_trip_status(a) == "Cancelled"
    )

    eligible = total - cancelled

    return {
        "fleet": {
            "total_vehicles": len(vehicles),
            "assigned_vehicles": sum(
                1 for v in vehicles if v.status == "Assigned"
            ),
            "available_vehicles": sum(
                1 for v in vehicles if v.status == "Available"
            ),
            "vehicles_under_maintenance": sum(
                1 for v in vehicles if v.status == "Under Maintenance"
            ),
            "fleet_utilization_percentage": (
                round(
                    sum(1 for v in vehicles if v.status == "Assigned")
                    / len(vehicles) * 100, 2
                ) if vehicles else 0
            )
        },
        "trips": {
            "total_trips": total,
            "completed_trips": completed,
            "ongoing_trips": sum(
                1 for a in assignments
                if get_trip_status(a) == "In Transit"
            ),
            "cancelled_trips": cancelled,
            "completion_rate_percentage": (
                round(completed / eligible * 100, 2) if eligible else 0
            )
        },
        "drivers": {
            "total_drivers": len(drivers),
            "active_drivers": sum(1 for d in drivers if d.is_active),
            "on_duty_drivers": sum(
                1 for d in drivers if d.is_active and not d.is_off_duty
            ),
            "off_duty_drivers": sum(
                1 for d in drivers if d.is_active and d.is_off_duty
            )
        },
        "maintenance": {
            "total_records": len(maintenance),
            "in_progress": sum(
                1 for m in maintenance if m.status == "In Progress"
            ),
            "completed": sum(
                1 for m in maintenance if m.status == "Completed"
            ),
            "total_cost": round(sum(
                float(m.cost or 0) for m in maintenance
                if m.status != "Cancelled"
            ), 2)
        }
    }


# --------------------------------------------------
# VEHICLE-WISE PERFORMANCE
# --------------------------------------------------

@router.get("/vehicle-performance")
def get_vehicle_performance(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):

    check_analytics_access(current_user)

    vehicles = db.query(Vehicle).all()
    assignments = db.query(Assignment).all()

    performance = []

    for vehicle in vehicles:

        vehicle_trips = [
            a for a in assignments if a.vehicle_id == vehicle.id
        ]

        total = len(vehicle_trips)

        completed = sum(
            1 for a in vehicle_trips
            if get_trip_status(a) == "Delivered"
        )

        ongoing = sum(
            1 for a in vehicle_trips
            if get_trip_status(a) == "In Transit"
        )

        cancelled = sum(
            1 for a in vehicle_trips
            if get_trip_status(a) == "Cancelled"
        )

        eligible = total - cancelled

        performance.append({
            "vehicle_id": vehicle.id,
            "registration_number": vehicle.registration_number,
            "vehicle_type": vehicle.vehicle_type,
            "vehicle_status": vehicle.status,
            "total_trips": total,
            "completed_trips": completed,
            "ongoing_trips": ongoing,
            "cancelled_trips": cancelled,
            "completion_rate_percentage": (
                round(completed / eligible * 100, 2) if eligible else 0
            )
        })

    performance.sort(
        key=lambda item: (
            item["completed_trips"],
            item["completion_rate_percentage"]
        ),
        reverse=True
    )

    return {
        "total_vehicles": len(vehicles),
        "vehicle_performance": performance
    }


# --------------------------------------------------
# VEHICLE PRODUCTIVITY RANKING
# --------------------------------------------------

@router.get("/vehicle-productivity")
def get_vehicle_productivity(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):

    check_analytics_access(current_user)

    vehicles = db.query(Vehicle).all()
    assignments = db.query(Assignment).all()

    ranking = []

    for vehicle in vehicles:

        trips = [
            a for a in assignments if a.vehicle_id == vehicle.id
        ]

        completed = sum(
            1 for a in trips if get_trip_status(a) == "Delivered"
        )

        ranking.append({
            "vehicle_id": vehicle.id,
            "registration_number": vehicle.registration_number,
            "vehicle_type": vehicle.vehicle_type,
            "total_trips": len(trips),
            "completed_trips": completed,
            "productivity_score": completed
        })

    ranking.sort(
        key=lambda item: (
            item["productivity_score"],
            item["total_trips"]
        ),
        reverse=True
    )

    for index, item in enumerate(ranking, start=1):
        item["rank"] = index

    return {
        "total_vehicles": len(vehicles),
        "vehicle_productivity_ranking": ranking
    }


# --------------------------------------------------
# MONTHLY FLEET PERFORMANCE TRENDS
# --------------------------------------------------

@router.get("/fleet-performance-trends")
def get_fleet_performance_trends(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):

    check_analytics_access(current_user)

    assignments = db.query(Assignment).all()

    monthly_data = defaultdict(lambda: {
        "completed_trips": 0,
        "cancelled_trips": 0,
        "ongoing_trips": 0,
        "assigned_trips": 0,
        "total_trips": 0
    })

    for assignment in assignments:

        if (
            get_trip_status(assignment) == "Delivered"
            and assignment.completed_at
        ):
            trend_date = assignment.completed_at.date()

        elif assignment.created_at:
            trend_date = assignment.created_at.date()

        else:
            trend_date = assignment.assignment_date

        month_key = trend_date.strftime("%Y-%m")

        monthly_data[month_key]["total_trips"] += 1

        trip_status = get_trip_status(assignment)

        if trip_status == "Delivered":
            monthly_data[month_key]["completed_trips"] += 1

        elif trip_status == "Cancelled":
            monthly_data[month_key]["cancelled_trips"] += 1

        elif trip_status == "In Transit":
            monthly_data[month_key]["ongoing_trips"] += 1

        else:
            monthly_data[month_key]["assigned_trips"] += 1

    trends = []

    for month in sorted(monthly_data.keys()):

        data = monthly_data[month]

        eligible = data["total_trips"] - data["cancelled_trips"]

        trends.append({
            "month": month,
            "total_trips": data["total_trips"],
            "completed_trips": data["completed_trips"],
            "cancelled_trips": data["cancelled_trips"],
            "ongoing_trips": data["ongoing_trips"],
            "assigned_trips": data["assigned_trips"],
            "completion_rate_percentage": (
                round(
                    data["completed_trips"] / eligible * 100, 2
                ) if eligible else 0
            )
        })

    return {
        "total_months": len(trends),
        "monthly_fleet_performance": trends
    }
