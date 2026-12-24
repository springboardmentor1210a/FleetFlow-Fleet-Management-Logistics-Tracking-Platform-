"""India-only geographical validation, logistics hubs, and National Highway corridor graph."""

import math
from typing import Dict, List, Optional, Tuple
from fastapi import HTTPException, status

# Strict India Geographical Bounding Box
INDIA_BOUNDS = {
    "min_lat": 6.5,
    "max_lat": 37.5,
    "min_lng": 68.0,
    "max_lng": 97.5,
}

INDIA_CITIES: Dict[str, dict] = {
    "Chennai": {"city": "Chennai", "state": "Tamil Nadu", "lat": 13.0827, "lng": 80.2707, "hub_code": "MAA-HUB", "tier": 1, "base_traffic": 0.62},
    "Erode": {"city": "Erode", "state": "Tamil Nadu", "lat": 11.3410, "lng": 77.7172, "hub_code": "ERD-HUB", "tier": 2, "base_traffic": 0.34},
    "Coimbatore": {"city": "Coimbatore", "state": "Tamil Nadu", "lat": 11.0168, "lng": 76.9558, "hub_code": "CJB-HUB", "tier": 1, "base_traffic": 0.45},
    "Madurai": {"city": "Madurai", "state": "Tamil Nadu", "lat": 9.9252, "lng": 78.1198, "hub_code": "IXM-HUB", "tier": 2, "base_traffic": 0.38},
    "Salem": {"city": "Salem", "state": "Tamil Nadu", "lat": 11.6643, "lng": 78.1460, "hub_code": "SLM-HUB", "tier": 2, "base_traffic": 0.32},
    "Hosur": {"city": "Hosur", "state": "Tamil Nadu", "lat": 12.7409, "lng": 77.8253, "hub_code": "HSR-HUB", "tier": 2, "base_traffic": 0.40},
    "Kochi": {"city": "Kochi", "state": "Kerala", "lat": 9.9312, "lng": 76.2673, "hub_code": "COK-HUB", "tier": 1, "base_traffic": 0.52},
    "Thiruvananthapuram": {"city": "Thiruvananthapuram", "state": "Kerala", "lat": 8.5241, "lng": 76.9366, "hub_code": "TRV-HUB", "tier": 2, "base_traffic": 0.41},
    "Bengaluru": {"city": "Bengaluru", "state": "Karnataka", "lat": 12.9716, "lng": 77.5946, "hub_code": "BLR-HUB", "tier": 1, "base_traffic": 0.78},
    "Mysuru": {"city": "Mysuru", "state": "Karnataka", "lat": 12.2958, "lng": 76.6394, "hub_code": "MYQ-HUB", "tier": 2, "base_traffic": 0.33},
    "Hubballi": {"city": "Hubballi", "state": "Karnataka", "lat": 15.3647, "lng": 75.1240, "hub_code": "HBX-HUB", "tier": 2, "base_traffic": 0.30},
    "Hyderabad": {"city": "Hyderabad", "state": "Telangana", "lat": 17.3850, "lng": 78.4867, "hub_code": "HYD-HUB", "tier": 1, "base_traffic": 0.64},
    "Vijayawada": {"city": "Vijayawada", "state": "Andhra Pradesh", "lat": 16.5062, "lng": 80.6480, "hub_code": "VGA-HUB", "tier": 2, "base_traffic": 0.42},
    "Visakhapatnam": {"city": "Visakhapatnam", "state": "Andhra Pradesh", "lat": 17.6868, "lng": 83.2185, "hub_code": "VTZ-HUB", "tier": 1, "base_traffic": 0.46},
    "Tirupati": {"city": "Tirupati", "state": "Andhra Pradesh", "lat": 13.6288, "lng": 79.4192, "hub_code": "TIR-HUB", "tier": 2, "base_traffic": 0.35},
    "Mumbai": {"city": "Mumbai", "state": "Maharashtra", "lat": 19.0760, "lng": 72.8777, "hub_code": "BOM-HUB", "tier": 1, "base_traffic": 0.84},
    "Pune": {"city": "Pune", "state": "Maharashtra", "lat": 18.5204, "lng": 73.8567, "hub_code": "PNQ-HUB", "tier": 1, "base_traffic": 0.61},
    "Nagpur": {"city": "Nagpur", "state": "Maharashtra", "lat": 21.1458, "lng": 79.0882, "hub_code": "NAG-HUB", "tier": 1, "base_traffic": 0.44},
    "Delhi": {"city": "Delhi", "state": "Delhi", "lat": 28.6139, "lng": 77.2090, "hub_code": "DEL-HUB", "tier": 1, "base_traffic": 0.82},
    "Ahmedabad": {"city": "Ahmedabad", "state": "Gujarat", "lat": 23.0225, "lng": 72.5714, "hub_code": "AMD-HUB", "tier": 1, "base_traffic": 0.56},
    "Jaipur": {"city": "Jaipur", "state": "Rajasthan", "lat": 26.9124, "lng": 75.7873, "hub_code": "JAI-HUB", "tier": 1, "base_traffic": 0.51},
    "Kolkata": {"city": "Kolkata", "state": "West Bengal", "lat": 22.5726, "lng": 88.3639, "hub_code": "CCU-HUB", "tier": 1, "base_traffic": 0.71},
}

# National Highway / Logistics Corridor Adjacency Edges: (CityA, CityB, highway_code, road_factor, congestion_index)
HIGHWAY_EDGES: List[Tuple[str, str, str, float, float]] = [
    ("Chennai", "Tirupati", "NH-716", 1.12, 0.38),
    ("Chennai", "Hosur", "NH-48", 1.14, 0.52),
    ("Chennai", "Salem", "NH-79", 1.15, 0.36),
    ("Chennai", "Vijayawada", "NH-16", 1.12, 0.44),
    ("Chennai", "Madurai", "NH-38", 1.13, 0.41),
    ("Hosur", "Bengaluru", "NH-44", 1.10, 0.72),
    ("Salem", "Erode", "NH-544", 1.10, 0.28),
    ("Salem", "Hosur", "NH-44", 1.11, 0.35),
    ("Salem", "Madurai", "NH-44", 1.12, 0.32),
    ("Erode", "Coimbatore", "NH-544", 1.10, 0.36),
    ("Erode", "Madurai", "NH-81", 1.15, 0.29),
    ("Coimbatore", "Kochi", "NH-544", 1.18, 0.46),
    ("Coimbatore", "Mysuru", "NH-948", 1.22, 0.31),
    ("Kochi", "Thiruvananthapuram", "NH-66", 1.16, 0.49),
    ("Madurai", "Thiruvananthapuram", "NH-44/66", 1.20, 0.34),
    ("Bengaluru", "Mysuru", "NH-275", 1.12, 0.44),
    ("Bengaluru", "Tirupati", "NH-75", 1.14, 0.39),
    ("Bengaluru", "Hyderabad", "NH-44", 1.11, 0.48),
    ("Bengaluru", "Hubballi", "NH-48", 1.12, 0.36),
    ("Hubballi", "Pune", "NH-48", 1.13, 0.41),
    ("Pune", "Mumbai", "Mumbai-Pune Exp", 1.09, 0.76),
    ("Pune", "Hyderabad", "NH-65", 1.14, 0.43),
    ("Hyderabad", "Vijayawada", "NH-65", 1.11, 0.41),
    ("Vijayawada", "Visakhapatnam", "NH-16", 1.13, 0.37),
    ("Hyderabad", "Nagpur", "NH-44", 1.12, 0.34),
    ("Mumbai", "Ahmedabad", "NH-48", 1.13, 0.65),
    ("Mumbai", "Nagpur", "Samruddhi Exp", 1.10, 0.38),
    ("Nagpur", "Visakhapatnam", "NH-26/16", 1.20, 0.31),
    ("Nagpur", "Kolkata", "NH-53", 1.16, 0.42),
    ("Visakhapatnam", "Kolkata", "NH-16", 1.14, 0.45),
    ("Ahmedabad", "Jaipur", "NH-48/58", 1.14, 0.43),
    ("Jaipur", "Delhi", "NH-48", 1.11, 0.68),
    ("Nagpur", "Delhi", "NH-44", 1.15, 0.46),
    ("Delhi", "Kolkata", "NH-19", 1.14, 0.58),
]


def is_within_india(lat: float, lng: float) -> bool:
    return (
        INDIA_BOUNDS["min_lat"] <= lat <= INDIA_BOUNDS["max_lat"]
        and INDIA_BOUNDS["min_lng"] <= lng <= INDIA_BOUNDS["max_lng"]
    )


def validate_india_coordinates(lat: float, lng: float, label: str = "Location") -> None:
    if not is_within_india(lat, lng):
        raise HTTPException(
            status_code=422,
            detail=(
                f"{label} coordinates ({lat}, {lng}) are outside India's operational boundary "
                f"(Lat {INDIA_BOUNDS['min_lat']}–{INDIA_BOUNDS['max_lat']}, "
                f"Lng {INDIA_BOUNDS['min_lng']}–{INDIA_BOUNDS['max_lng']}). FleetFlow operates exclusively within India."
            ),
        )


def haversine_km(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    r = 6371.0
    phi1, phi2 = math.radians(lat1), math.radians(lat2)
    dphi = math.radians(lat2 - lat1)
    dlambda = math.radians(lng2 - lng1)
    a = math.sin(dphi / 2) ** 2 + math.cos(phi1) * math.cos(phi2) * math.sin(dlambda / 2) ** 2
    return round(2 * r * math.atan2(math.sqrt(a), math.sqrt(1 - a)), 2)


def get_city_info(city_name: str) -> Optional[dict]:
    if not city_name:
        return None
    for key, val in INDIA_CITIES.items():
        if key.lower() == city_name.strip().lower():
            return val
    return None


def find_nearest_hub(lat: float, lng: float) -> dict:
    validate_india_coordinates(lat, lng)
    best_hub = None
    best_dist = float("inf")
    for info in INDIA_CITIES.values():
        dist = haversine_km(lat, lng, info["lat"], info["lng"])
        if dist < best_dist:
            best_dist = dist
            best_hub = info
    return best_hub or INDIA_CITIES["Chennai"]


def list_india_cities() -> List[dict]:
    return sorted(INDIA_CITIES.values(), key=lambda c: (c["state"], c["city"]))
