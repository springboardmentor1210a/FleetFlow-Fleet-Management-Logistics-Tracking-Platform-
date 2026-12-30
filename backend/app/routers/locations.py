from fastapi import APIRouter, Depends, HTTPException, Query

from app.dependencies.auth import get_current_user
from app.models.user import User
from app.services.geocoding import get_coordinates


router = APIRouter(
    prefix="/locations",
    tags=["Locations"]
)


@router.get("/geocode")
async def geocode_location(
    place: str = Query(..., min_length=2, max_length=150),
    current_user: User = Depends(get_current_user)
):
    """
    Convert a place name into geographical coordinates.
    Authentication is required.
    """

    try:
        coordinates = await get_coordinates(place)

        return {
            "message": "Location coordinates retrieved successfully",
            "location": coordinates
        }

    except ValueError as error:
        raise HTTPException(
            status_code=404,
            detail=str(error)
        )

    except RuntimeError as error:
        raise HTTPException(
            status_code=502,
            detail=str(error)
        )