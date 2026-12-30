
import json
from typing import Optional

import httpx


VALHALLA_API_URL = "https://valhalla1.openstreetmap.de/route"

FUEL_DISTANCE_WEIGHT = 1.0
FUEL_TIME_WEIGHT = 0.15
ROUTE_TIMEOUT = 60.0


def _validate_coordinates(start: dict, destination: dict):
    try:
        start_lat = float(start["latitude"])
        start_lon = float(start["longitude"])
        end_lat = float(destination["latitude"])
        end_lon = float(destination["longitude"])
    except (KeyError, TypeError, ValueError):
        raise ValueError("Invalid starting or destination coordinates.")

    if not -90 <= start_lat <= 90:
        raise ValueError("Invalid starting latitude.")
    if not -180 <= start_lon <= 180:
        raise ValueError("Invalid starting longitude.")
    if not -90 <= end_lat <= 90:
        raise ValueError("Invalid destination latitude.")
    if not -180 <= end_lon <= 180:
        raise ValueError("Invalid destination longitude.")

    return start_lat, start_lon, end_lat, end_lon


def _valid_route(route: dict) -> bool:
    if not isinstance(route, dict):
        return False

    distance = route.get("distance")
    duration = route.get("duration")
    geometry = route.get("geometry")

    return (
        isinstance(distance, (int, float))
        and distance > 0
        and isinstance(duration, (int, float))
        and duration > 0
        and isinstance(geometry, dict)
        and geometry.get("type") == "LineString"
        and isinstance(geometry.get("coordinates"), list)
        and len(geometry["coordinates"]) >= 2
    )


def _geometry_key(route: dict) -> str:
    return json.dumps(
        route["geometry"]["coordinates"],
        separators=(",", ":"),
    )


def _average_speed(route: dict) -> float:
    hours = route["duration"] / 3600

    if hours <= 0:
        return 0.0

    return (route["distance"] / 1000) / hours


def _fuel_score(route: dict) -> float:
    distance_km = route["distance"] / 1000
    duration_hours = route["duration"] / 3600

    return (
        distance_km * FUEL_DISTANCE_WEIGHT
        + duration_hours * FUEL_TIME_WEIGHT
    )


def _route_details(route: dict, number: int) -> dict:
    return {
        "route_number": number,
        "distance_meters": route["distance"],
        "duration_seconds": route["duration"],
        "average_speed_kmh": round(_average_speed(route), 2),
        "fuel_efficiency_score": round(_fuel_score(route), 3),
        "geometry": route["geometry"],
    }


async def _request_valhalla_routes(
    client: httpx.AsyncClient,
    start_lat: float,
    start_lon: float,
    end_lat: float,
    end_lon: float,
    costing: str,
    alternatives: Optional[int] = None,
    costing_options: Optional[dict] = None,
) -> list:

    request_data = {
        "locations": [
            {"lat": start_lat, "lon": start_lon},
            {"lat": end_lat, "lon": end_lon},
        ],
        "costing": costing,
        "format": "osrm",
        "shape_format": "geojson",
        "units": "kilometers",
    }

    if alternatives is not None:
        request_data["alternates"] = alternatives

    if costing_options:
        request_data["costing_options"] = costing_options

    response = await client.post(
        VALHALLA_API_URL,
        json=request_data,
        timeout=ROUTE_TIMEOUT,
    )

    response.raise_for_status()

    data = response.json()

    if not isinstance(data, dict):
        raise ValueError("Invalid response received from Valhalla.")

    if data.get("code") not in (None, "Ok"):
        raise ValueError(
            data.get("message", "Valhalla could not calculate the route.")
        )

    routes = data.get("routes", [])

    if not isinstance(routes, list):
        raise ValueError("Invalid route data returned by Valhalla.")

    return [route for route in routes if _valid_route(route)]


def _select_options(routes: list) -> dict:
    selected = {}

    if not routes:
        return selected

    used_routes = []

    def choose_best(candidates, selector, reverse=False):
        if not candidates:
            return None

        return sorted(
            candidates,
            key=selector,
            reverse=reverse,
        )[0]

    def remaining_routes():
        return [
            route for route in routes
            if route not in used_routes
        ]

    # 1. Shortest Route
    shortest_route = choose_best(
        routes,
        lambda route: route["distance"],
    )

    selected["shortest"] = {
        "name": "Shortest Route",
        "route": shortest_route,
        "optimization_criteria": "Minimum road distance",
    }

    used_routes.append(shortest_route)

    # 2. Fastest Route
    fastest_candidates = remaining_routes()

    fastest_route = choose_best(
        fastest_candidates or routes,
        lambda route: route["duration"],
    )

    selected["fastest"] = {
        "name": "Fastest Route",
        "route": fastest_route,
        "optimization_criteria": (
            "Minimum estimated travel duration among "
            "remaining distinct routes where available"
        ),
    }

    if fastest_route not in used_routes:
        used_routes.append(fastest_route)

    # 3. Traffic Avoidance Route
    traffic_candidates = remaining_routes()

    traffic_route = choose_best(
        traffic_candidates or routes,
        lambda route: _average_speed(route),
        reverse=True,
    )

    selected["traffic_avoidance"] = {
        "name": "Traffic Avoidance Route",
        "route": traffic_route,
        "optimization_criteria": (
            "Highest estimated average road speed among "
            "remaining distinct routes where available; "
            "not verified live traffic"
        ),
    }

    if traffic_route not in used_routes:
        used_routes.append(traffic_route)

    # 4. Fuel-Efficient Route
    fuel_candidates = remaining_routes()

    fuel_route = choose_best(
        fuel_candidates or routes,
        lambda route: _fuel_score(route),
    )

    selected["fuel_efficient"] = {
        "name": "Fuel-Efficient Route",
        "route": fuel_route,
        "optimization_criteria": (
            "Lowest relative distance-and-time score among "
            "remaining distinct routes where available"
        ),
    }

    return selected


async def get_road_route(
    start: dict,
    destination: dict,
    vehicle: Optional[dict] = None,
) -> dict:

    start_lat, start_lon, end_lat, end_lon = (
        _validate_coordinates(start, destination)
    )

    try:
        async with httpx.AsyncClient(
            timeout=ROUTE_TIMEOUT
        ) as client:

            collected_routes = []

            # Request 1: Standard driving routes and alternatives.
            standard_routes = await _request_valhalla_routes(
                client,
                start_lat,
                start_lon,
                end_lat,
                end_lon,
                costing="auto",
                alternatives=3,
            )

            collected_routes.extend(standard_routes)

            # Request 2: Shorter driving preference.
            shorter_routes = await _request_valhalla_routes(
                client,
                start_lat,
                start_lon,
                end_lat,
                end_lon,
                costing="auto_shorter",
            )

            collected_routes.extend(shorter_routes)

            # Request 3: Prefer fewer highways and toll roads.
            avoid_highways_routes = await _request_valhalla_routes(
                client,
                start_lat,
                start_lon,
                end_lat,
                end_lon,
                costing="auto",
                costing_options={
                    "auto": {
                        "use_highways": 0.1,
                        "use_tolls": 0.1,
                    }
                },
            )

            collected_routes.extend(avoid_highways_routes)

            # Request 4: Prefer highways and toll roads.
            highway_routes = await _request_valhalla_routes(
                client,
                start_lat,
                start_lon,
                end_lat,
                end_lon,
                costing="auto",
                costing_options={
                    "auto": {
                        "use_highways": 0.9,
                        "use_tolls": 0.9,
                    }
                },
            )

            collected_routes.extend(highway_routes)

        # Remove duplicate road geometries.
        unique_routes = []
        seen = set()

        for route in collected_routes:
            key = _geometry_key(route)

            if key not in seen:
                seen.add(key)
                unique_routes.append(route)

        if not unique_routes:
            raise ValueError("No valid driving routes were returned.")

        # Select four optimization categories.
        selected = _select_options(unique_routes)

        optimization_options = {}

        for key, option in selected.items():
            route = option["route"]

            optimization_options[key] = {
                "name": option["name"],
                "selected_route": unique_routes.index(route) + 1,
                "distance_meters": route["distance"],
                "duration_seconds": route["duration"],
                "average_speed_kmh": round(
                    _average_speed(route), 2
                ),
                "optimization_criteria": option[
                    "optimization_criteria"
                ],
                "geometry": route["geometry"],
                "fuel_efficiency_score": round(
                    _fuel_score(route), 3
                ),
            }

        main_route = optimization_options["fastest"]

        # Count how many genuinely different geometries
        # were assigned to the four categories.
        distinct_selected_geometries = len({
            _geometry_key(option["route"])
            for option in selected.values()
        })

        return {
            "distance_meters": main_route["distance_meters"],
            "duration_seconds": main_route["duration_seconds"],
            "geometry": main_route["geometry"],
            "optimization_method": (
                "Multi-Objective Route Optimization"
            ),
            "optimization_criteria": [
                option["optimization_criteria"]
                for option in selected.values()
            ],
            "total_routes_found": len(unique_routes),
            "distinct_optimization_routes": (
                distinct_selected_geometries
            ),
            "selected_route": main_route["selected_route"],
            "available_routes": [
                _route_details(route, index + 1)
                for index, route in enumerate(unique_routes)
            ],
            "optimization_options": optimization_options,
            "traffic_data_type": (
                "Estimated road-profile data; not verified live traffic."
            ),
            "fuel_estimation_type": (
                "Relative distance-and-time estimate; "
                "not measured fuel consumption."
            ),
            "routing_provider": "Free Valhalla / OpenStreetMap",
        }

    except httpx.TimeoutException:
        raise RuntimeError(
            "Route calculation timed out. "
            "The free routing service may be busy."
        )

    except httpx.HTTPStatusError as error:
        raise RuntimeError(
            f"Routing service returned HTTP {error.response.status_code}: "
            f"{error.response.text}"
        )

    except httpx.RequestError as error:
        raise RuntimeError(
            f"Unable to connect to Valhalla: {str(error)}"
        )


async def get_google_traffic_route(
    start: dict,
    destination: dict,
) -> dict:

    route_data = await get_road_route(start, destination)
    options = route_data["optimization_options"]

    fastest = options.get("fastest", options["shortest"])
    traffic = options.get("traffic_avoidance", fastest)

    return {
        "distance_meters": traffic["distance_meters"],
        "traffic_duration_seconds": traffic["duration_seconds"],
        "static_duration_seconds": fastest["duration_seconds"],
        "traffic_delay_seconds": None,
        "traffic_delay_percentage": None,
        "traffic_status": "Estimated road flow - not live traffic",
        "departure_time": None,
        "encoded_polyline": None,
        "traffic_provider": "Free Valhalla road-profile estimate",
        "classification_method": (
            "Estimated average road speed comparison"
        ),
    }
