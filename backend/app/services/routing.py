"""Road routing when reachable, explicit geometric demo fallback otherwise."""
import json
import math
import os
from urllib.parse import urlencode
from urllib.request import urlopen, Request


def haversine(a, b):
    lat1, lon1 = map(math.radians, a)
    lat2, lon2 = map(math.radians, b)
    dlat, dlon = lat2 - lat1, lon2 - lon1
    h = math.sin(dlat / 2) ** 2 + math.cos(lat1) * math.cos(lat2) * math.sin(dlon / 2) ** 2
    return 6371.0 * 2 * math.asin(min(1.0, math.sqrt(h)))


def _json(url):
    with urlopen(Request(url, headers={'User-Agent': 'FleetFlow local demonstration/2.0'}), timeout=5) as r:
        return json.load(r)


def calculate_route(start, end, mode="fastest"):
    """Coordinates are (lat, lon). Returns GeoJSON-style [lon, lat] line."""
    key = os.getenv('TOMTOM_API_KEY', '').strip()
    if key:
        try:
            query = urlencode({'key': key, 'traffic': 'true', 'travelMode': 'car', 'routeType': {'traffic': 'fastest'}.get(mode, mode)})
            # TomTom requires latitude,longitude separated by a colon, not OSRM's longitude,latitude.
            tomtom_coords = f'{start[0]},{start[1]}:{end[0]},{end[1]}'
            data = _json(f'https://api.tomtom.com/routing/1/calculateRoute/{tomtom_coords}/json?{query}')
            route = data['routes'][0]
            summary = route['summary']
            points = [[p['longitude'], p['latitude']] for leg in route['legs'] for p in leg['points']]
            return dict(geometry=points, distance_km=round(summary['lengthInMeters'] / 1000, 2),
                        duration_minutes=round(summary['travelTimeInSeconds'] / 60, 1),
                        routing_source='TomTom', traffic_source='TomTom live traffic', warning=None)
        except Exception:
            pass
    try:
        if os.getenv('ROUTING_OFFLINE', '').lower() == 'true':
            raise OSError('Offline routing mode')
        data = _json(f'https://router.project-osrm.org/route/v1/driving/{start[1]},{start[0]};{end[1]},{end[0]}?overview=full&geometries=geojson')
        route = data['routes'][0]
        return dict(geometry=route['geometry']['coordinates'], distance_km=round(route['distance'] / 1000, 2),
                    duration_minutes=round(route['duration'] / 60, 1), routing_source='OSRM public demo',
                    traffic_source='none', warning='Traffic not included. Public OSRM demo has no SLA.')
    except Exception:
        km = haversine(start, end)
        return dict(geometry=[[start[1], start[0]], [end[1], end[0]]],
                    distance_km=round(km, 2), duration_minutes=round(km / 40 * 60, 1),
                    routing_source='straight-line fallback', traffic_source='none',
                    warning='No routing provider reachable: straight-line distance and 40 km/h illustrative ETA only; not a drivable route.')
