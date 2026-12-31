
import { useEffect, useState } from "react";
import {
    MapContainer,
    TileLayer,
    Polyline,
    CircleMarker,
    Popup,
    useMap
} from "react-leaflet";
import { API } from "./config";

const TRIP_STATUSES = [
    "All",
    "Scheduled",
    "In Progress",
    "Completed",
    "Cancelled"
];

const STOP_STATUSES = [
    "Pending",
    "In Progress",
    "Completed",
    "Skipped"
];

function formatDate(value) {
    if (!value) return "—";

    const date = new Date(value);

    return Number.isNaN(date.getTime())
        ? "—"
        : date.toLocaleString("en-IN");
}

function getStopColor(status) {
    switch (status) {
        case "Completed":
            return "#16a34a";
        case "In Progress":
            return "#2563eb";
        case "Skipped":
            return "#94a3b8";
        default:
            return "#d97706";
    }
}

function getRecalculatedRoute(geometry) {
    if (!geometry) return [];

    try {
        const parsed = typeof geometry === "string"
            ? JSON.parse(geometry)
            : geometry;

        if (
            parsed?.type !== "LineString" ||
            !Array.isArray(parsed.coordinates)
        ) {
            return [];
        }

        return parsed.coordinates
            .filter(
                point =>
                    Array.isArray(point) &&
                    point.length >= 2 &&
                    Number.isFinite(Number(point[0])) &&
                    Number.isFinite(Number(point[1]))
            )
            .map(([longitude, latitude]) => [
                Number(latitude),
                Number(longitude)
            ]);
    } catch {
        return [];
    }
}

function getRouteHistory(history) {
    if (!history) return [];

    try {
        const parsed = typeof history === "string"
            ? JSON.parse(history)
            : history;

        return Array.isArray(parsed) ? parsed : [];
    } catch {
        return [];
    }
}

function FitRecalculatedRoute({ positions }) {
    const map = useMap();

    useEffect(() => {
        if (positions.length > 1) {
            map.fitBounds(positions, {
                padding: [35, 35]
            });
        }
    }, [map, positions]);

    return null;
}

const EMPTY_TRIP = {
    shipment_ids: [],
    vehicle_id: "",
    driver_name: "",
    scheduled_start: "",
    expected_delivery: ""
};

export default function TripSchedule({ token, canSchedule }) {
    const [trips, setTrips] = useState([]);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);

    const [error, setError] = useState("");
    const [notice, setNotice] = useState("");

    const [filter, setFilter] = useState("All");
    const [selectedTrip, setSelectedTrip] = useState(null);

    const [showCreateForm, setShowCreateForm] = useState(false);

    const [availableShipments, setAvailableShipments] = useState([]);
    const [availableVehicles, setAvailableVehicles] = useState([]);
    const [availableDrivers, setAvailableDrivers] = useState([]);

    const [newTrip, setNewTrip] = useState(EMPTY_TRIP);
    const [selectedHistoryIndex, setSelectedHistoryIndex] = useState(-1);

    async function apiRequest(path, options = {}) {
        const response = await fetch(`${API}${path}`, {
            ...options,
            headers: {
                ...(options.body ? {
                    "Content-Type": "application/json"
                } : {}),
                Authorization: `Bearer ${token}`,
                ...options.headers
            }
        });

        const text = await response.text();
        let data = {};

        try {
            data = text ? JSON.parse(text) : {};
        } catch {
            throw new Error("Invalid server response.");
        }

        if (!response.ok) {
            throw new Error(
                data.detail || data.message || "Request failed."
            );
        }

        return data;
    }

    async function loadTrips() {
        setLoading(true);
        setError("");

        try {
            const path = filter === "All"
                ? "/trips"
                : `/trips?status=${encodeURIComponent(filter)}`;

            const data = await apiRequest(path);

            setTrips(data);

            setSelectedTrip(current => {
                if (!current) return null;

                return data.find(trip => trip.id === current.id) || null;
            });
        } catch (err) {
            setError(err.message);
        } finally {
            setLoading(false);
        }
    }

    async function loadCreateOptions() {
        setError("");

        try {
            const [shipments, vehicles, drivers] = await Promise.all([
                apiRequest("/shipments"),
                apiRequest("/vehicles"),
                apiRequest("/drivers")
            ]);

            setAvailableShipments(
                shipments.filter(shipment =>
                    !shipment.trip_id &&
                    !["Delivered", "Cancelled"].includes(shipment.status)
                )
            );

            setAvailableVehicles(
                vehicles.filter(vehicle =>
                    vehicle.status === "Available"
                )
            );

            setAvailableDrivers(
                drivers.filter(driver =>
                    driver.status === "Available"
                )
            );
        } catch (err) {
            setError(err.message);
        }
    }

    useEffect(() => {
        loadTrips();
    }, [token, filter]);

    function resetCreateForm() {
        setNewTrip({ ...EMPTY_TRIP });
    }

    async function createTrip(e) {
        e.preventDefault();

        setError("");
        setNotice("");

        if (newTrip.shipment_ids.length === 0) {
            setError("Select at least one shipment.");
            return;
        }

        if (!newTrip.vehicle_id) {
            setError("Select a vehicle.");
            return;
        }

        if (!newTrip.scheduled_start) {
            setError("Select the scheduled start time.");
            return;
        }

        if (
            newTrip.expected_delivery &&
            new Date(newTrip.expected_delivery) <=
            new Date(newTrip.scheduled_start)
        ) {
            setError("Expected delivery must be after scheduled start.");
            return;
        }

        setSaving(true);

        try {
            const payload = {
                shipment_ids: newTrip.shipment_ids,
                vehicle_id: Number(newTrip.vehicle_id),
                driver_name: newTrip.driver_name.trim() || null,
                scheduled_start: new Date(
                    newTrip.scheduled_start
                ).toISOString(),
                expected_delivery: newTrip.expected_delivery
                    ? new Date(
                        newTrip.expected_delivery
                    ).toISOString()
                    : null
            };

            const createdTrip = await apiRequest("/trips", {
                method: "POST",
                body: JSON.stringify(payload)
            });

            setNotice(
                `Trip ${createdTrip.trip_code} created successfully.`
            );

            resetCreateForm();
            setShowCreateForm(false);
            setSelectedTrip(createdTrip);
            setSelectedHistoryIndex(-1);

            if (filter !== "All") {
                setFilter("All");
            } else {
                await loadTrips();
            }

            await loadCreateOptions();
        } catch (err) {
            setError(err.message);
        } finally {
            setSaving(false);
        }
    }

    async function updateTripStatus(tripId, status) {
        setError("");
        setNotice("");
        setSaving(true);

        try {
            await apiRequest(`/trips/${tripId}/status`, {
                method: "PATCH",
                body: JSON.stringify({ status })
            });

            setNotice("Trip status updated successfully.");
            await loadTrips();
        } catch (err) {
            setError(err.message);
        } finally {
            setSaving(false);
        }
    }

    async function updateStop(tripId, stopId, updates) {
        setError("");
        setNotice("");
        setSaving(true);

        try {
            await apiRequest(
                `/trips/${tripId}/stops/${stopId}`,
                {
                    method: "PATCH",
                    body: JSON.stringify(updates)
                }
            );

            setNotice("Delivery stop updated successfully.");
            await loadTrips();
        } catch (err) {
            setError(err.message);
        } finally {
            setSaving(false);
        }
    }

    function toggleShipment(shipmentId) {
        setNewTrip(previous => ({
            ...previous,
            shipment_ids: previous.shipment_ids.includes(shipmentId)
                ? previous.shipment_ids.filter(id => id !== shipmentId)
                : [...previous.shipment_ids, shipmentId]
        }));
    }

    function openCreateForm() {
        const nextState = !showCreateForm;

        setShowCreateForm(nextState);
        setError("");
        setNotice("");

        if (nextState) {
            resetCreateForm();
            loadCreateOptions();
        }
    }

    function openTripDetails(trip) {
        setSelectedTrip(
            selectedTrip?.id === trip.id ? null : trip
        );
        setSelectedHistoryIndex(-1);
    }

    const routeHistory = selectedTrip
        ? getRouteHistory(selectedTrip.recalculated_route_history)
        : [];

    const latestRoute = selectedTrip
        ? getRecalculatedRoute(selectedTrip.recalculated_route_geometry)
        : [];

    const selectedHistory = selectedHistoryIndex >= 0
        ? routeHistory[selectedHistoryIndex]
        : null;

    const displayedRoute = selectedHistory
        ? getRecalculatedRoute(selectedHistory.route_geometry)
        : latestRoute;

    const displayedDistance = selectedHistory
        ? selectedHistory.distance_km
        : selectedTrip?.recalculated_distance_km;

    const displayedDuration = selectedHistory
        ? selectedHistory.duration_minutes
        : selectedTrip?.recalculated_duration_minutes;

    const displayedDate = selectedHistory
        ? selectedHistory.disruption_reported_at
        : selectedTrip?.route_recalculated_at;

    const timelineStops = [...(selectedTrip?.stops || [])].sort(
        (a, b) => a.sequence_number - b.sequence_number
    );

    const completedStops = timelineStops.filter(
        stop => stop.status === "Completed"
    ).length;

    const skippedStops = timelineStops.filter(
        stop => stop.status === "Skipped"
    ).length;

    const pendingStops = timelineStops.filter(
        stop => stop.status === "Pending"
    ).length;

    const activeStops = timelineStops.filter(
        stop => stop.status === "In Progress"
    ).length;

    const progressPercentage = timelineStops.length
        ? Math.round(
            ((completedStops + skippedStops) / timelineStops.length) * 100
        )
        : 0;

    return (
        <div>
            <div className="welcome-row">
                <div>
                    <span className="eyebrow">TRIP MANAGEMENT</span>
                    <h1>Trip Management</h1>
                    <p>
                        Create trips, assign shipments, manage delivery
                        stops and monitor trip progress.
                    </p>
                </div>

                <div className="action-buttons">
                    {canSchedule && (
                        <button
                            className="edit-action"
                            onClick={openCreateForm}
                        >
                            {showCreateForm ? "Close Form" : "+ Create Trip"}
                        </button>
                    )}

                    <button
                        className="secondary-btn"
                        onClick={loadTrips}
                        disabled={loading}
                    >
                        ↻ Refresh
                    </button>
                </div>
            </div>

            {error && (
                <div className="alert error">
                    {error}
                </div>
            )}

            {notice && (
                <div className="alert success">
                    {notice}
                </div>
            )}

            {showCreateForm && canSchedule && (
                <div
                    className="panel table-panel"
                    style={{ marginBottom: "20px" }}
                >
                    <div className="panel-heading">
                        <div>
                            <h3>Create New Trip</h3>
                            <p>Select shipments, vehicle, driver and schedule.</p>
                        </div>
                    </div>

                    <form onSubmit={createTrip}>
                        <div className="trip-create-form">
                            <h4>
                                Select Shipments (
                                {newTrip.shipment_ids.length} selected)
                            </h4>

                            {availableShipments.length === 0 ? (
                                <p>No unassigned shipments available.</p>
                            ) : (
                                <div className="table-wrap">
                                    <table>
                                        <thead>
                                            <tr>
                                                <th>Select</th>
                                                <th>Tracking Number</th>
                                                <th>Pickup</th>
                                                <th>Delivery</th>
                                                <th>Status</th>
                                            </tr>
                                        </thead>

                                        <tbody>
                                            {availableShipments.map(shipment => (
                                                <tr key={shipment.id}>
                                                    <td>
                                                        <input
                                                            type="checkbox"
                                                            checked={newTrip.shipment_ids.includes(
                                                                shipment.id
                                                            )}
                                                            onChange={() =>
                                                                toggleShipment(shipment.id)
                                                            }
                                                        />
                                                    </td>

                                                    <td className="registration">
                                                        {shipment.tracking_number}
                                                    </td>

                                                    <td>
                                                        {shipment.pickup_location}
                                                    </td>

                                                    <td>
                                                        {shipment.delivery_location}
                                                    </td>

                                                    <td>
                                                        {shipment.status}
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            )}

                            <h4>Vehicle</h4>

                            <select
                                value={newTrip.vehicle_id}
                                required
                                onChange={e =>
                                    setNewTrip(previous => ({
                                        ...previous,
                                        vehicle_id: e.target.value
                                    }))
                                }
                            >
                                <option value="">Select Available Vehicle</option>

                                {availableVehicles.map(vehicle => (
                                    <option
                                        key={vehicle.id}
                                        value={vehicle.id}
                                    >
                                        {vehicle.registration_number}
                                        {" — "}
                                        {vehicle.vehicle_type}
                                    </option>
                                ))}
                            </select>

                            <h4>Assign Driver</h4>

                            <select
                                value={newTrip.driver_name}
                                onChange={e =>
                                    setNewTrip(previous => ({
                                        ...previous,
                                        driver_name: e.target.value
                                    }))
                                }
                            >
                                <option value="">
                                    Use vehicle's assigned driver
                                </option>

                                {availableDrivers.map(driver => (
                                    <option
                                        key={driver.id}
                                        value={driver.full_name}
                                    >
                                        {driver.full_name}
                                    </option>
                                ))}
                            </select>

                            <h4>Scheduled Start</h4>

                            <input
                                type="datetime-local"
                                required
                                value={newTrip.scheduled_start}
                                onChange={e =>
                                    setNewTrip(previous => ({
                                        ...previous,
                                        scheduled_start: e.target.value
                                    }))
                                }
                            />

                            <h4>Expected Delivery</h4>

                            <input
                                type="datetime-local"
                                value={newTrip.expected_delivery}
                                onChange={e =>
                                    setNewTrip(previous => ({
                                        ...previous,
                                        expected_delivery: e.target.value
                                    }))
                                }
                            />
                        </div>

                        <div className="trip-form-actions">
                            <button
                                type="submit"
                                className="edit-action"
                                disabled={saving}
                            >
                                {saving ? "Creating Trip..." : "Create Trip"}
                            </button>

                            <button
                                type="button"
                                className="secondary-btn"
                                onClick={() => {
                                    setShowCreateForm(false);
                                    resetCreateForm();
                                }}
                            >
                                Cancel
                            </button>
                        </div>
                    </form>
                </div>
            )}

            <div className="panel table-panel">
                <div className="panel-heading">
                    <div>
                        <h3>Trips ({trips.length})</h3>
                        <p>Filter trips by their current status.</p>
                    </div>

                    <div className="action-buttons">
                        {TRIP_STATUSES.map(status => (
                            <button
                                key={status}
                                className={
                                    filter === status
                                        ? "edit-action"
                                        : "secondary-btn"
                                }
                                onClick={() => {
                                    setFilter(status);
                                    setSelectedTrip(null);
                                    setSelectedHistoryIndex(-1);
                                }}
                            >
                                {status}
                            </button>
                        ))}
                    </div>
                </div>

                {loading ? (
                    <p>Loading trips...</p>
                ) : (
                    <div className="table-wrap">
                        <table>
                            <thead>
                                <tr>
                                    <th>TRIP ID</th>
                                    <th>SHIPMENTS</th>
                                    <th>VEHICLE</th>
                                    <th>DRIVER</th>
                                    <th>SCHEDULED START</th>
                                    <th>EXPECTED DELIVERY</th>
                                    <th>STATUS</th>
                                    <th>ACTION</th>
                                </tr>
                            </thead>

                            <tbody>
                                {trips.length === 0 ? (
                                    <tr>
                                        <td colSpan="8" className="empty-table">
                                            No trips found.
                                        </td>
                                    </tr>
                                ) : (
                                    trips.map(trip => (
                                        <tr key={trip.id}>
                                            <td className="registration">
                                                {trip.trip_code}
                                            </td>

                                            <td>
                                                {trip.shipments?.length || 0}
                                            </td>

                                            <td>{trip.vehicle_id}</td>

                                            <td>
                                                {trip.driver_name || "Unassigned"}
                                            </td>

                                            <td>
                                                {formatDate(trip.scheduled_start)}
                                            </td>

                                            <td>
                                                {formatDate(trip.expected_delivery)}
                                            </td>

                                            <td>
                                                <span className="status-badge">
                                                    {trip.status}
                                                </span>
                                            </td>

                                            <td>
                                                <button
                                                    className="edit-action"
                                                    onClick={() => openTripDetails(trip)}
                                                >
                                                    {selectedTrip?.id === trip.id
                                                        ? "Hide Details"
                                                        : "View Details"}
                                                </button>
                                            </td>
                                        </tr>
                                    ))
                                )}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>

            {selectedTrip && (
                <div
                    className="panel table-panel trip-details-panel"
                    style={{ marginTop: "20px" }}
                >
                    <div className="panel-heading">
                        <div>
                            <span className="eyebrow">TRIP DETAILS</span>
                            <h3>{selectedTrip.trip_code}</h3>
                            <p>
                                {selectedTrip.shipments?.length || 0} shipments
                                {" · "}
                                {selectedTrip.stops?.length || 0} stops
                            </p>
                        </div>

                        {canSchedule && (
                            <select
                                value={selectedTrip.status}
                                disabled={saving}
                                onChange={e =>
                                    updateTripStatus(
                                        selectedTrip.id,
                                        e.target.value
                                    )
                                }
                            >
                                {TRIP_STATUSES
                                    .filter(status => status !== "All")
                                    .map(status => (
                                        <option key={status} value={status}>
                                            {status}
                                        </option>
                                    ))}
                            </select>
                        )}
                    </div>

                    <h3>Trip Information</h3>

                    <div className="trip-information">
                        <p>
                            <strong>Trip Code:</strong>{" "}
                            {selectedTrip.trip_code}
                        </p>

                        <p>
                            <strong>Vehicle ID:</strong>{" "}
                            {selectedTrip.vehicle_id}
                        </p>

                        <p>
                            <strong>Driver:</strong>{" "}
                            {selectedTrip.driver_name || "Unassigned"}
                        </p>

                        <p>
                            <strong>Scheduled Start:</strong>{" "}
                            {formatDate(selectedTrip.scheduled_start)}
                        </p>

                        <p>
                            <strong>Expected Delivery:</strong>{" "}
                            {formatDate(selectedTrip.expected_delivery)}
                        </p>

                        <p>
                            <strong>Status:</strong>{" "}
                            {selectedTrip.status}
                        </p>
                    </div>

                    {(selectedTrip.recalculated_route_geometry || routeHistory.length > 0) && (
                        <div style={{ marginTop: "25px", marginBottom: "25px" }}>
                            <h3>Route Recalculation History</h3>

                            <p>
                                {routeHistory.length} saved recalculation
                                {routeHistory.length === 1 ? "" : "s"}.
                                {" "}Select a previous entry to view its route.
                            </p>

                            <div
                                style={{
                                    display: "flex",
                                    gap: "10px",
                                    flexWrap: "wrap",
                                    margin: "15px 0"
                                }}
                            >
                                <button
                                    type="button"
                                    className={selectedHistoryIndex === -1
                                        ? "edit-action"
                                        : "secondary-btn"}
                                    onClick={() => setSelectedHistoryIndex(-1)}
                                >
                                    Latest Route
                                </button>

                                {routeHistory.map((entry, index) => (
                                    <button
                                        type="button"
                                        key={`${index}-${entry.disruption_reported_at || ""}`}
                                        className={selectedHistoryIndex === index
                                            ? "edit-action"
                                            : "secondary-btn"}
                                        onClick={() => setSelectedHistoryIndex(index)}
                                    >
                                        Previous Route {index + 1}
                                    </button>
                                ))}
                            </div>

                            {selectedHistory && (
                                <div
                                    className="alert"
                                    style={{ marginBottom: "15px" }}
                                >
                                    <strong>Disruption:</strong>{" "}
                                    {selectedHistory.disruption_reason || "Not specified"}

                                    <p style={{ margin: "6px 0" }}>
                                        <strong>Location:</strong>{" "}
                                        {selectedHistory.disruption_location || "—"}
                                    </p>

                                    {selectedHistory.disruption_notes && (
                                        <p style={{ margin: "6px 0" }}>
                                            <strong>Notes:</strong>{" "}
                                            {selectedHistory.disruption_notes}
                                        </p>
                                    )}

                                    <p style={{ margin: "6px 0" }}>
                                        <strong>Reported:</strong>{" "}
                                        {formatDate(selectedHistory.disruption_reported_at)}
                                    </p>
                                </div>
                            )}

                            {!selectedHistory && (
                                <div
                                    className="alert success"
                                    style={{ marginBottom: "15px" }}
                                >
                                    <strong>Latest recalculated route</strong>
                                    <p style={{ margin: "6px 0 0" }}>
                                        Current saved route following the most recent disruption.
                                    </p>
                                </div>
                            )}

                            <div className="trip-information">
                                <p>
                                    <strong>Distance:</strong>{" "}
                                    {displayedDistance != null
                                        ? `${Number(displayedDistance).toFixed(2)} km`
                                        : "Unavailable"}
                                </p>

                                <p>
                                    <strong>Estimated Duration:</strong>{" "}
                                    {displayedDuration != null
                                        ? `${Math.round(Number(displayedDuration))} minutes`
                                        : "Unavailable"}
                                </p>

                                <p>
                                    <strong>Route Date:</strong>{" "}
                                    {formatDate(displayedDate)}
                                </p>
                            </div>

                            {displayedRoute.length > 1 ? (
                                <div
                                    style={{
                                        height: "380px",
                                        width: "100%",
                                        borderRadius: "12px",
                                        overflow: "hidden",
                                        marginTop: "15px"
                                    }}
                                >
                                    <MapContainer
                                        bounds={displayedRoute}
                                        style={{
                                            height: "100%",
                                            width: "100%"
                                        }}
                                        scrollWheelZoom
                                    >
                                        <TileLayer
                                            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
                                            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                                        />

                                        <FitRecalculatedRoute
                                            positions={displayedRoute}
                                        />

                                        <Polyline
                                            positions={displayedRoute}
                                            pathOptions={{
                                                color: selectedHistory
                                                    ? "#2563eb"
                                                    : "#16a34a",
                                                weight: 6,
                                                opacity: 0.9
                                            }}
                                        />

                                        <CircleMarker
                                            center={displayedRoute[0]}
                                            radius={8}
                                            pathOptions={{
                                                color: "#ffffff",
                                                fillColor: "#16a34a",
                                                fillOpacity: 1,
                                                weight: 2
                                            }}
                                        >
                                            <Popup>Route start</Popup>
                                        </CircleMarker>

                                        <CircleMarker
                                            center={displayedRoute[displayedRoute.length - 1]}
                                            radius={8}
                                            pathOptions={{
                                                color: "#ffffff",
                                                fillColor: "#dc2626",
                                                fillOpacity: 1,
                                                weight: 2
                                            }}
                                        >
                                            <Popup>Route destination</Popup>
                                        </CircleMarker>
                                    </MapContainer>
                                </div>
                            ) : (
                                <p>Route geometry is unavailable for this entry.</p>
                            )}
                        </div>
                    )}

                    <h3>Assigned Shipments</h3>

                    {selectedTrip.shipments?.length ? (
                        <div className="table-wrap">
                            <table>
                                <thead>
                                    <tr>
                                        <th>TRACKING NUMBER</th>
                                        <th>PICKUP</th>
                                        <th>DELIVERY</th>
                                        <th>STATUS</th>
                                    </tr>
                                </thead>

                                <tbody>
                                    {selectedTrip.shipments.map(shipment => (
                                        <tr key={shipment.id}>
                                            <td className="registration">
                                                {shipment.tracking_number}
                                            </td>

                                            <td>
                                                {shipment.pickup_location}
                                            </td>

                                            <td>
                                                {shipment.delivery_location}
                                            </td>

                                            <td>
                                                <span className="status-badge">
                                                    {shipment.status}
                                                </span>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    ) : (
                        <p>No shipments assigned.</p>
                    )}

                    <div style={{ marginTop: "30px", marginBottom: "20px" }}>
                        <span className="eyebrow">TRIP PROGRESS</span>
                        <h3 style={{ marginTop: "8px" }}>Delivery Timeline</h3>

                        <p style={{ marginTop: "6px" }}>
                            Track every pickup and delivery stop in its scheduled sequence.
                        </p>

                        <div className="trip-information" style={{ marginTop: "18px" }}>
                            <p>
                                <strong>Total Stops:</strong> {timelineStops.length}
                            </p>
                            <p>
                                <strong>Completed:</strong> {completedStops}
                            </p>
                            <p>
                                <strong>In Progress:</strong> {activeStops}
                            </p>
                            <p>
                                <strong>Pending:</strong> {pendingStops}
                            </p>
                            <p>
                                <strong>Skipped:</strong> {skippedStops}
                            </p>
                        </div>

                        <div style={{ marginTop: "18px" }}>
                            <div style={{
                                display: "flex",
                                justifyContent: "space-between",
                                marginBottom: "8px"
                            }}>
                                <strong>Overall Progress</strong>
                                <strong>{progressPercentage}%</strong>
                            </div>

                            <div style={{
                                width: "100%",
                                height: "11px",
                                background: "var(--border-color, #ddd)",
                                borderRadius: "20px",
                                overflow: "hidden"
                            }}>
                                <div style={{
                                    width: `${progressPercentage}%`,
                                    height: "100%",
                                    background: "#16a34a",
                                    borderRadius: "20px",
                                    transition: "width 0.3s ease"
                                }} />
                            </div>
                        </div>
                    </div>

                    {selectedTrip.stops?.length ? (
                        <div
                            style={{
                                margin: "20px 0",
                                paddingLeft: "22px",
                                borderLeft: "3px solid #64748b"
                            }}
                        >
                            {timelineStops.map((stop, index) => (
                                <div
                                    key={stop.id}
                                    style={{
                                        position: "relative",
                                        padding: "0 0 24px 18px"
                                    }}
                                >
                                    <span
                                        style={{
                                            position: "absolute",
                                            left: "-31px",
                                            top: "4px",
                                            width: "14px",
                                            height: "14px",
                                            borderRadius: "50%",
                                            border: "2px solid white",
                                            backgroundColor: getStopColor(
                                                stop.status
                                            )
                                        }}
                                    />

                                    <div
                                        style={{
                                            padding: "15px",
                                            border: "1px solid var(--border-color, #ddd)",
                                            borderRadius: "10px",
                                            marginBottom: "5px"
                                        }}
                                    >
                                        <div
                                            style={{
                                                display: "flex",
                                                justifyContent: "space-between",
                                                alignItems: "center",
                                                flexWrap: "wrap",
                                                gap: "10px"
                                            }}
                                        >
                                            <div>
                                                <div>
                                                    <strong>
                                                        Stop {stop.sequence_number} — {stop.stop_type}
                                                    </strong>

                                                    <p style={{
                                                        fontSize: "12px",
                                                        marginTop: "5px",
                                                        opacity: 0.7
                                                    }}>
                                                        {stop.status === "Completed"
                                                            ? "Stop completed"
                                                            : stop.status === "Skipped"
                                                                ? "Stop skipped"
                                                                : stop.status === "In Progress"
                                                                    ? "Currently in progress"
                                                                    : index === timelineStops.findIndex(
                                                                        item => item.status === "Pending"
                                                                    )
                                                                        ? "Next upcoming stop"
                                                                        : "Upcoming stop"}
                                                    </p>
                                                </div>

                                                <p style={{ margin: "6px 0" }}>
                                                    {stop.location}
                                                </p>
                                            </div>

                                            <span className="status-badge">
                                                {stop.status}
                                            </span>
                                        </div>

                                        <p>
                                            <strong>Planned:</strong>{" "}
                                            {formatDate(stop.planned_time)}
                                        </p>

                                        <p>
                                            <strong>Actual:</strong>{" "}
                                            {formatDate(stop.actual_time)}
                                        </p>

                                        {canSchedule && (
                                            <div
                                                style={{
                                                    display: "flex",
                                                    gap: "12px",
                                                    flexWrap: "wrap",
                                                    marginTop: "12px"
                                                }}
                                            >
                                                <select
                                                    value={stop.status}
                                                    disabled={saving}
                                                    onChange={e =>
                                                        updateStop(
                                                            selectedTrip.id,
                                                            stop.id,
                                                            {
                                                                status: e.target.value
                                                            }
                                                        )
                                                    }
                                                >
                                                    {STOP_STATUSES.map(status => (
                                                        <option
                                                            key={status}
                                                            value={status}
                                                        >
                                                            {status}
                                                        </option>
                                                    ))}
                                                </select>

                                                <label>
                                                    <span>Sequence: </span>

                                                    <input
                                                        type="number"
                                                        min="1"
                                                        defaultValue={
                                                            stop.sequence_number
                                                        }
                                                        disabled={saving}
                                                        style={{ width: "85px" }}
                                                        onBlur={e => {
                                                            const sequence =
                                                                Number(e.target.value);

                                                            if (
                                                                Number.isInteger(sequence) &&
                                                                sequence > 0 &&
                                                                sequence !== stop.sequence_number
                                                            ) {
                                                                updateStop(
                                                                    selectedTrip.id,
                                                                    stop.id,
                                                                    {
                                                                        sequence_number: sequence
                                                                    }
                                                                );
                                                            } else if (
                                                                sequence <= 0
                                                            ) {
                                                                e.target.value =
                                                                    stop.sequence_number;
                                                            }
                                                        }}
                                                    />
                                                </label>
                                            </div>
                                        )}
                                    </div>
                                </div>
                            ))}
                        </div>
                    ) : (
                        <p>No stops available for this trip.</p>
                    )}
                </div>
            )}
        </div>
    );
}
