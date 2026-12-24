"""Small, transparent routing example for the FleetFlow classroom prototype.

Distances, speeds, and traffic bands below are illustrative demo inputs. They
are not live road, map, or traffic data.
"""

from __future__ import annotations

import heapq
from datetime import datetime, timedelta


ROUTE_NODES = {
    "whitefield": "Whitefield, Bengaluru",
    "bengaluru_central": "Bengaluru Central",
    "peenya": "Peenya Logistics Hub",
    "yelahanka": "Yelahanka",
    "devanahalli": "Devanahalli",
    "doddaballapur": "Doddaballapur",
    "tumakuru": "Tumakuru Distribution Hub",
    "chikkaballapur_hub": "Chikkaballapur Solar Hub",
    "hosur": "Hosur Industrial Hub",
    "mandya": "Mandya Distribution Hub",
    "mysuru": "Mysuru Distribution Centre",
}

ROUTE_COORDINATES = {
    "whitefield": (12.9698, 77.7500),
    "bengaluru_central": (12.9763, 77.5993),
    "peenya": (13.0317, 77.5199),
    "yelahanka": (13.1007, 77.5963),
    "devanahalli": (13.2477, 77.7139),
    "doddaballapur": (13.2920, 77.5389),
    "tumakuru": (13.3417, 77.1010),
    "chikkaballapur_hub": (13.4355, 77.7315),
    "hosur": (12.7352, 77.8320),
    "mandya": (12.5223, 76.8977),
    "mysuru": (12.2958, 76.6394),
}

# Each undirected edge uses a sample distance, average speed, and traffic band.
ROUTE_EDGES = [
    ("whitefield", "bengaluru_central", 18, 25, "high"),
    ("whitefield", "yelahanka", 38, 50, "low"),
    ("whitefield", "hosur", 48, 42, "medium"),
    ("bengaluru_central", "yelahanka", 19, 28, "high"),
    ("bengaluru_central", "devanahalli", 37, 42, "high"),
    ("bengaluru_central", "peenya", 16, 30, "high"),
    ("bengaluru_central", "hosur", 42, 38, "high"),
    ("bengaluru_central", "mandya", 102, 58, "medium"),
    ("peenya", "yelahanka", 15, 35, "medium"),
    ("peenya", "tumakuru", 67, 60, "medium"),
    ("yelahanka", "devanahalli", 16, 55, "low"),
    ("yelahanka", "doddaballapur", 24, 45, "medium"),
    ("devanahalli", "doddaballapur", 20, 40, "medium"),
    ("devanahalli", "tumakuru", 72, 58, "medium"),
    ("devanahalli", "chikkaballapur_hub", 39, 45, "medium"),
    ("doddaballapur", "chikkaballapur_hub", 37, 50, "low"),
    ("tumakuru", "doddaballapur", 67, 55, "medium"),
    ("tumakuru", "mandya", 145, 58, "medium"),
    ("hosur", "mandya", 145, 55, "medium"),
    ("mandya", "mysuru", 45, 50, "low"),
    ("mysuru", "hosur", 185, 60, "medium"),
]

_TRAFFIC_FACTOR = {"low": 1.0, "medium": 1.25, "high": 1.7}
_PEAK_FACTOR = {"low": 1.05, "medium": 1.18, "high": 1.35}
DEMO_FUEL_EFFICIENCY_KM_PER_L = 5.0
DEMO_FUEL_PRICE_INR_PER_L = 95.0
_TRAFFIC_SCORE = {"low": 1, "medium": 2, "high": 3}


def _edge_minutes(edge: tuple, traffic_mode: str) -> float:
    _, _, distance_km, speed_kmh, traffic_level = edge
    factor = _TRAFFIC_FACTOR[traffic_level]
    if traffic_mode == "peak":
        factor *= _PEAK_FACTOR[traffic_level]
    return distance_km / speed_kmh * 60 * factor


def _find_path(origin: str, destination: str, traffic_mode: str, objective: str):
    adjacency = {node: [] for node in ROUTE_NODES}
    for edge in ROUTE_EDGES:
        start, end, *_ = edge
        adjacency[start].append((end, edge))
        adjacency[end].append((start, edge))

    queue = [(0.0, origin, [origin], [])]
    best = {origin: 0.0}
    while queue:
        cost, node, nodes, edges = heapq.heappop(queue)
        if node == destination:
            return nodes, edges
        if cost > best.get(node, float("inf")):
            continue
        for neighbor, edge in adjacency[node]:
            distance_km = edge[2]
            edge_cost = distance_km if objective == "distance" else _edge_minutes(edge, traffic_mode)
            next_cost = cost + edge_cost
            if next_cost < best.get(neighbor, float("inf")):
                best[neighbor] = next_cost
                heapq.heappush(queue, (next_cost, neighbor, nodes + [neighbor], edges + [edge]))
    raise ValueError("No demo route connects those locations.")


def _summarize(nodes: list[str], edges: list[tuple], traffic_mode: str, departure_at: datetime):
    segments = []
    total_distance = 0.0
    total_minutes = 0.0
    traffic_distance_score = 0.0
    for edge in edges:
        start, end, distance_km, speed_kmh, traffic_level = edge
        minutes = _edge_minutes(edge, traffic_mode)
        total_distance += distance_km
        total_minutes += minutes
        traffic_distance_score += distance_km * _TRAFFIC_SCORE[traffic_level]
        segments.append({
            "from": ROUTE_NODES[start],
            "to": ROUTE_NODES[end],
            "distance_km": distance_km,
            "average_speed_kmh": speed_kmh,
            "traffic_level": traffic_level,
            "estimated_minutes": round(minutes),
        })
    average_traffic_score = traffic_distance_score / total_distance if total_distance else 1
    traffic_level = "low" if average_traffic_score < 1.5 else "medium" if average_traffic_score < 2.5 else "high"
    estimated_fuel_l = total_distance / DEMO_FUEL_EFFICIENCY_KM_PER_L
    return {
        "stops": [ROUTE_NODES[node] for node in nodes],
        "route_points": [
            {
                "node": node,
                "name": ROUTE_NODES[node],
                "latitude": ROUTE_COORDINATES[node][0],
                "longitude": ROUTE_COORDINATES[node][1],
            }
            for node in nodes
        ],
        "distance_km": round(total_distance, 1),
        "estimated_minutes": round(total_minutes),
        "traffic_level": traffic_level,
        "estimated_fuel_l": round(estimated_fuel_l, 1),
        "estimated_cost_inr": round(estimated_fuel_l * DEMO_FUEL_PRICE_INR_PER_L),
        "estimated_arrival_at": (departure_at + timedelta(minutes=round(total_minutes))).isoformat(),
        "segments": segments,
    }


def optimize_demo_routes(
    origin: str,
    destination: str,
    traffic_mode: str,
    departure_at: datetime,
    waypoint: str | None = None,
) -> dict:
    """Compare a shortest-distance path with a traffic-weighted fastest path."""
    if origin not in ROUTE_NODES or destination not in ROUTE_NODES:
        raise ValueError("Choose an origin and destination from the demo locations.")
    if origin == destination:
        raise ValueError("Origin and destination must be different.")
    if waypoint is not None and waypoint not in ROUTE_NODES:
        raise ValueError("Choose an intermediate stop from the demo locations.")
    if waypoint is not None and waypoint in {origin, destination}:
        raise ValueError("The intermediate stop must differ from the origin and destination.")
    if traffic_mode not in {"normal", "peak"}:
        raise ValueError("Traffic mode must be normal or peak.")

    checkpoints = [origin, *([waypoint] if waypoint else []), destination]

    def route_for(objective: str):
        nodes: list[str] = []
        edges: list[tuple] = []
        for start, end in zip(checkpoints, checkpoints[1:]):
            leg_nodes, leg_edges = _find_path(start, end, traffic_mode, objective)
            nodes.extend(leg_nodes if not nodes else leg_nodes[1:])
            edges.extend(leg_edges)
        return nodes, edges

    short_nodes, short_edges = route_for("distance")
    fast_nodes, fast_edges = route_for("time")
    return {
        "origin": ROUTE_NODES[origin],
        "destination": ROUTE_NODES[destination],
        "waypoint": ROUTE_NODES[waypoint] if waypoint else None,
        "traffic_mode": traffic_mode,
        "departure_at": departure_at.isoformat(),
        "shortest_distance_route": _summarize(short_nodes, short_edges, traffic_mode, departure_at),
        "traffic_optimized_route": _summarize(fast_nodes, fast_edges, traffic_mode, departure_at),
        "data_note": "ETA is calculated from illustrative demo distances, speeds, and simulated traffic bands; it is not a live arrival prediction.",
    }
