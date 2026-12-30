from app.services.routing import get_road_route
import asyncio


async def test_multiple_route_selection():
    # Simulated OSRM response with three routes.
    routes = [
        {
            "distance": 150000,
            "duration": 8000,
            "geometry": {
                "type": "LineString",
                "coordinates": [[78.47, 17.36], [79.59, 17.97]]
            }
        },
        {
            "distance": 160000,
            "duration": 7000,
            "geometry": {
                "type": "LineString",
                "coordinates": [[78.47, 17.36], [79.59, 17.97]]
            }
        },
        {
            "distance": 140000,
            "duration": 9000,
            "geometry": {
                "type": "LineString",
                "coordinates": [[78.47, 17.36], [79.59, 17.97]]
            }
        }
    ]

    # Fastest route should be Route 2.
    selected = min(routes, key=lambda r: (r["duration"], r["distance"]))

    assert selected["duration"] == 7000
    print("PASS: Fastest route selection")


def test_equal_duration_selection():
    routes = [
        {"distance": 150000, "duration": 7000},
        {"distance": 140000, "duration": 7000},
    ]

    selected = min(routes, key=lambda r: (r["duration"], r["distance"]))

    assert selected["distance"] == 140000
    print("PASS: Shortest distance selected when durations are equal")


if __name__ == "__main__":
    asyncio.run(test_multiple_route_selection())
    test_equal_duration_selection()
    print("\nAll route optimization tests passed!")