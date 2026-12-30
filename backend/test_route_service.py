import asyncio
from unittest.mock import patch

from app.services.routing import get_road_route


mock_routes = [
    {
        "distance": 150000,
        "duration": 7000,
        "geometry": {
            "type": "LineString",
            "coordinates": [[78.47, 17.36], [79.59, 17.97]]
        }
    },
    {
        "distance": 140000,
        "duration": 7000,
        "geometry": {
            "type": "LineString",
            "coordinates": [[78.47, 17.36], [79.59, 17.97]]
        }
    }
]


class MockResponse:
    def raise_for_status(self):
        pass

    def json(self):
        return {"code": "Ok", "routes": mock_routes}


class MockAsyncClient:
    def __init__(self, *args, **kwargs):
        pass

    async def __aenter__(self):
        return self

    async def __aexit__(self, *args):
        pass

    async def get(self, *args, **kwargs):
        return MockResponse()


async def main():
    with patch(
        "app.services.routing.httpx.AsyncClient",
        MockAsyncClient
    ):
        result = await get_road_route(
            {"latitude": 17.3850, "longitude": 78.4867},
            {"latitude": 17.9689, "longitude": 79.5941}
        )

    print("Total routes:", result["total_routes_found"])
    print("Selected route:", result["selected_route"])

    for route in result["available_routes"]:
        print(
            f'Route {route["route_number"]}: '
            f'Distance = {route["distance_meters"]} m, '
            f'Duration = {route["duration_seconds"]} sec, '
            f'Selected = {route["is_selected"]}'
        )

    assert result["selected_route"] == 2
    assert result["distance_meters"] == 140000

    print("\nPASS: Shortest route selected when durations are equal.")


if __name__ == "__main__":
    asyncio.run(main())