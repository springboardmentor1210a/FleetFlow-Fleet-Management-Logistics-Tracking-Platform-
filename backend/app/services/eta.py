from datetime import datetime, timedelta, timezone

from app.services.routing import get_road_route


async def calculate_eta(
    current_location: dict,
    destination: dict
) -> dict:
    """
    Calculate remaining road distance, travel duration,
    and estimated arrival time.
    """

    # Calculate the remaining road route
    route = await get_road_route(
        current_location,
        destination
    )

    remaining_distance = route["distance_meters"]
    remaining_duration = route["duration_seconds"]

    # Calculate estimated arrival time
    current_time = datetime.now(timezone.utc)

    estimated_arrival = current_time + timedelta(
        seconds=remaining_duration
    )

    return {
        "remaining_distance_meters": round(
            remaining_distance, 2
        ),
        "remaining_distance_km": round(
            remaining_distance / 1000, 2
        ),
        "remaining_duration_seconds": round(
            remaining_duration
        ),
        "remaining_duration_minutes": round(
            remaining_duration / 60, 2
        ),
        "estimated_arrival_time": (
            estimated_arrival.isoformat()
        ),
        "calculated_at": current_time.isoformat(),
        "eta_source": "OSRM Road Routing"
    }