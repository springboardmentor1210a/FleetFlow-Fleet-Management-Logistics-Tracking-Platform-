import asyncio
import time

import httpx


PHOTON_API_URL = "https://photon.komoot.io/api/"
NOMINATIM_API_URL = "https://nominatim.openstreetmap.org/search"

USER_AGENT = "FleetFlow/1.0 (route optimization application)"

# Successful locations are cached for 24 hours.
LOCATION_CACHE_TTL = 24 * 60 * 60

# Retry temporary Photon failures.
MAX_PHOTON_ATTEMPTS = 2

# In-memory cache.
_location_cache = {}

# Protect Nominatim's public service usage.
_nominatim_lock = asyncio.Lock()
_last_nominatim_request = 0.0


async def _request_photon(client, place):
    params = {
        "q": f"{place}, India",
        "limit": 1,
    }

    for attempt in range(MAX_PHOTON_ATTEMPTS):
        try:
            response = await client.get(
                PHOTON_API_URL,
                params=params,
            )

            if response.status_code in (429, 502, 503, 504):
                if attempt < MAX_PHOTON_ATTEMPTS - 1:
                    await asyncio.sleep(1.5 * (attempt + 1))
                    continue

            response.raise_for_status()

            data = response.json()
            features = data.get("features", [])

            if not features:
                return None

            coordinates = features[0]["geometry"]["coordinates"]

            return {
                "place": place,
                "latitude": float(coordinates[1]),
                "longitude": float(coordinates[0]),
            }

        except httpx.HTTPStatusError:
            if attempt == MAX_PHOTON_ATTEMPTS - 1:
                return None

        except (httpx.RequestError, ValueError, KeyError, IndexError):
            if attempt == MAX_PHOTON_ATTEMPTS - 1:
                return None

    return None


async def _request_nominatim(client, place):
    global _last_nominatim_request

    # Nominatim's public endpoint requires requests to be
    # limited to approximately one request per second.
    async with _nominatim_lock:
        elapsed = time.monotonic() - _last_nominatim_request

        if elapsed < 1.1:
            await asyncio.sleep(1.1 - elapsed)

        _last_nominatim_request = time.monotonic()

        response = await client.get(
            NOMINATIM_API_URL,
            params={
                "q": f"{place}, India",
                "format": "jsonv2",
                "limit": 1,
                "countrycodes": "in",
            },
        )

        response.raise_for_status()

        results = response.json()

    if not results:
        return None

    return {
        "place": place,
        "latitude": float(results[0]["lat"]),
        "longitude": float(results[0]["lon"]),
    }


async def get_coordinates(place: str) -> dict:
    """
    Resolve an Indian place name into coordinates.

    Provider order:
    1. Photon
    2. Nominatim fallback

    Successful results are cached in memory for 24 hours.
    """

    if not place or not place.strip():
        raise ValueError("Place name cannot be empty.")

    normalized_place = " ".join(place.strip().split())
    cache_key = normalized_place.casefold()

    cached = _location_cache.get(cache_key)

    if cached:
        cached_time, cached_location = cached

        if time.monotonic() - cached_time < LOCATION_CACHE_TTL:
            return cached_location.copy()

        _location_cache.pop(cache_key, None)

    headers = {
        "User-Agent": USER_AGENT,
    }

    try:
        async with httpx.AsyncClient(
            timeout=15.0,
            headers=headers,
        ) as client:

            # Primary free geocoding provider.
            location = await _request_photon(
                client,
                normalized_place,
            )

            # Free fallback if Photon is unavailable.
            if location is None:
                try:
                    location = await _request_nominatim(
                        client,
                        normalized_place,
                    )
                except (
                    httpx.HTTPStatusError,
                    httpx.RequestError,
                    ValueError,
                ):
                    location = None

        if location is None:
            raise RuntimeError(
                f"Unable to locate '{normalized_place}'. "
                "Both free geocoding services are unavailable "
                "or returned no location."
            )

        _location_cache[cache_key] = (
            time.monotonic(),
            location.copy(),
        )

        return location

    except httpx.TimeoutException:
        raise RuntimeError("Location lookup timed out.")

    except httpx.RequestError:
        raise RuntimeError(
            "Unable to connect to the free location services."
        )