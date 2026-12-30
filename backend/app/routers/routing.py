import json

from fastapi import APIRouter, Depends, HTTPException, Response
from pydantic import BaseModel, Field

from app.dependencies.auth import get_current_user
from app.models.user import User
from app.services.geocoding import get_coordinates
from app.services.routing import (
    get_road_route,
    get_google_traffic_route,
)


router = APIRouter(
    prefix="/routes",
    tags=["Route Optimization"],
)


MAX_GEOMETRY_POINTS = 800


class RouteRequest(BaseModel):
    starting_location: str = Field(
        ...,
        min_length=2,
        max_length=150,
    )

    destination: str = Field(
        ...,
        min_length=2,
        max_length=150,
    )


def simplify_geometry(data):
    if isinstance(data, dict):

        if (
            data.get("type") == "LineString"
            and isinstance(data.get("coordinates"), list)
        ):
            coordinates = data["coordinates"]

            if len(coordinates) > MAX_GEOMETRY_POINTS:
                total = len(coordinates)

                indexes = [
                    round(
                        i * (total - 1)
                        / (MAX_GEOMETRY_POINTS - 1)
                    )
                    for i in range(MAX_GEOMETRY_POINTS)
                ]

                data["coordinates"] = [
                    coordinates[i] for i in indexes
                ]

            return data

        return {
            key: simplify_geometry(value)
            for key, value in data.items()
        }

    if isinstance(data, list):
        return [
            simplify_geometry(item)
            for item in data
        ]

    return data


def formatted_json_response(payload):
    """
    Return formatted multi-line JSON.
    This helps avoid Swagger's syntax-highlighter
    struggling with very large single-line responses.
    """

    return Response(
        content=json.dumps(
            payload,
            indent=2,
            ensure_ascii=False,
        ),
        media_type="application/json",
    )


@router.post("/calculate")
async def calculate_route(
    data: RouteRequest,
    current_user: User = Depends(get_current_user),
):
    try:
        start = await get_coordinates(
            data.starting_location
        )

        end = await get_coordinates(
            data.destination
        )

        route = await get_road_route(start, end)

        route = simplify_geometry(route)

        payload = {
            "message": "Route calculated successfully",
            "starting_location": start,
            "destination": end,
            "route": route,
        }

        print(
            "ROUTE OPTIMIZATION:",
            {
                "total_routes_found": route.get(
                    "total_routes_found"
                ),
                "available_options": list(
                    route.get(
                        "optimization_options", {}
                    ).keys()
                ),
            },
        )

        return formatted_json_response(payload)

    except ValueError as error:
        raise HTTPException(
            status_code=404,
            detail=str(error),
        )

    except RuntimeError as error:
        raise HTTPException(
            status_code=502,
            detail=str(error),
        )


@router.post("/traffic-aware")
async def calculate_traffic_aware_route(
    data: RouteRequest,
    current_user: User = Depends(get_current_user),
):
    try:
        start = await get_coordinates(
            data.starting_location
        )

        end = await get_coordinates(
            data.destination
        )

        route = await get_google_traffic_route(
            start,
            end,
        )

        route = simplify_geometry(route)

        payload = {
            "message": (
                "Traffic-aware route calculated successfully"
            ),
            "starting_location": start,
            "destination": end,
            "route": route,
        }

        return formatted_json_response(payload)

    except ValueError as error:
        raise HTTPException(
            status_code=404,
            detail=str(error),
        )

    except RuntimeError as error:
        raise HTTPException(
            status_code=502,
            detail=str(error),
        )