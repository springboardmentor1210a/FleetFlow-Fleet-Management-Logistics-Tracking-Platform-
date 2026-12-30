import asyncio
import httpx

from app.core.config import GOOGLE_MAPS_API_KEY


async def test_traffic_route():
    url = "https://routes.googleapis.com/directions/v2:computeRoutes"

    headers = {
        "Content-Type": "application/json",
        "X-Goog-Api-Key": GOOGLE_MAPS_API_KEY,
        "X-Goog-FieldMask": (
            "routes.distanceMeters,"
            "routes.duration,"
            "routes.staticDuration,"
            "routes.polyline.encodedPolyline"
        ),
    }

    payload = {
        "origin": {
            "address": "Hyderabad, Telangana, India"
        },
        "destination": {
            "address": "Warangal, Telangana, India"
        },
        "travelMode": "DRIVE",
        "routingPreference": "TRAFFIC_AWARE",
        "departureTime": "2026-11-27T09:00:00Z",
    }

    async with httpx.AsyncClient(timeout=30) as client:
        response = await client.post(
            url,
            headers=headers,
            json=payload
        )

    print("HTTP Status:", response.status_code)

    if response.status_code == 200:
        result = response.json()

        if result.get("routes"):
            route = result["routes"][0]

            print("Traffic-aware route calculated successfully!")
            print("Distance:", route.get("distanceMeters"), "meters")
            print("Traffic-aware duration:", route.get("duration"))
            print("Static duration:", route.get("staticDuration"))
        else:
            print("No route returned.")
    else:
        print("Google API response:", response.text)


if __name__ == "__main__":
    asyncio.run(test_traffic_route())