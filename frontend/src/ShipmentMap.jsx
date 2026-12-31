
import { useEffect, useState, useRef } from "react";
import { MapContainer, TileLayer, Marker, Popup, useMap, Polyline } from "react-leaflet";
import L from "leaflet";
import { API, getWebSocketUrl } from "./config";
delete L.Icon.Default.prototype._getIconUrl;

L.Icon.Default.mergeOptions({
    iconRetinaUrl: "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon-2x.png",
    iconUrl: "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon.png",
    shadowUrl: "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-shadow.png",
});


function MapUpdater({ latitude, longitude }) {
    const map = useMap();

    useEffect(() => {
        map.setView([latitude, longitude], map.getZoom());
    }, [latitude, longitude, map]);

    return null;
}
function RouteFitBounds({ positions }) {
    const map = useMap();

    useEffect(() => {
        if (positions && positions.length > 0) {
            map.fitBounds(positions, {
                padding: [40, 40]
            });
        }
    }, [positions, map]);

    return null;
}
export default function ShipmentMap({ token, recalculatedRoute = null }) {
    const [shipments, setShipments] = useState([]);
    const [selectedId, setSelectedId] = useState("");
    const [location, setLocation] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [isSimulating, setIsSimulating] = useState(false);
    const [simulationMessage, setSimulationMessage] = useState("");
    const [history, setHistory] = useState([]);
    const [newStatus, setNewStatus] = useState("");
    const [statusMessage, setStatusMessage] = useState("");
    const [updatingStatus, setUpdatingStatus] = useState(false);
    const [routeData, setRouteData] = useState(null);
    const [routeLoading, setRouteLoading] = useState(false);
    const [routeError, setRouteError] = useState("");
    const [etaData, setEtaData] = useState(null);
    const [etaLoading, setEtaLoading] = useState(false);
    const [etaError, setEtaError] = useState("");
    const simulationPosition = useRef(null);
    const simulationIndex = useRef(0);
    useEffect(() => {
        async function loadShipments() {
            try {
                const response = await fetch(`${API}/shipments`, {
                    headers: { Authorization: `Bearer ${token}` },
                });

                const data = await response.json();

                if (!response.ok) {
                    throw new Error(data.detail || "Could not load shipments");
                }

                setShipments(data);

                if (data.length > 0) {
                    setSelectedId(String(data[0].id));
                }
            } catch (err) {
                setError(err.message);
            } finally {
                setLoading(false);
            }
        }

        loadShipments();
    }, [token]);

    useEffect(() => {
        if (!selectedId) {
            setLocation(null);
            return;
        }

        async function loadLocation() {
            setLocation(null);
            setError("");

            try {
                const response = await fetch(
                    `${API}/shipments/${selectedId}/location`,
                    { headers: { Authorization: `Bearer ${token}` } }
                );

                const data = await response.json();

                if (!response.ok) {
                    throw new Error(data.detail || "Location unavailable");
                }

                setLocation(data);
                simulationPosition.current = {
                    latitude: data.latitude,
                    longitude: data.longitude,
                };
            } catch (err) {
                if (err.message === "GPS location not available for this shipment") {
                    const shipment = shipments.find(
                        item => String(item.id) === String(selectedId)
                    );

                    if (shipment) {
                        setLocation({
                            tracking_number: shipment.tracking_number,
                            pickup_location: shipment.pickup_location,
                            delivery_location: shipment.delivery_location,
                            status: shipment.status,
                            latitude: null,
                            longitude: null
                        });
                        setError("");
                    }
                } else {
                    setError(err.message);
                }
            }
        }

        loadLocation();
    }, [selectedId, token, shipments]);



    // REAL-TIME GPS UPDATES THROUGH WEBSOCKET

    useEffect(() => {
        if (!selectedId || !token) return;

        let socket = null;
        let retryTimer = null;
        let reconnectAttempts = 0;
        let cancelled = false;

        function connectSocket() {
            if (cancelled) return;

            socket = new WebSocket(
                getWebSocketUrl(
                    `/ws/shipments/${selectedId}?token=${encodeURIComponent(token)}`
                )
            );

            socket.onopen = () => {
                if (cancelled) return;

                reconnectAttempts = 0;
                console.log("Live tracking connected");
            };

            socket.onmessage = (event) => {
                if (cancelled) return;

                try {
                    const data = JSON.parse(event.data);

                    if (
                        data.type === "location_update" &&
                        Number.isFinite(Number(data.latitude)) &&
                        Number.isFinite(Number(data.longitude))
                    ) {
                        setLocation(previous => ({
                            ...previous,
                            ...data
                        }));
                    }
                } catch (err) {
                    console.error("Invalid GPS WebSocket message:", err);
                }
            };

            socket.onerror = (error) => {
                console.error("WebSocket error:", error);
            };

            socket.onclose = () => {
                if (cancelled) return;

                console.log("Live tracking disconnected");

                const delay = Math.min(
                    1000 * Math.pow(2, reconnectAttempts),
                    30000
                );

                reconnectAttempts++;

                retryTimer = setTimeout(() => {
                    connectSocket();
                }, delay);
            };
        }

        connectSocket();

        return () => {
            cancelled = true;

            if (retryTimer) {
                clearTimeout(retryTimer);
            }

            if (socket) {
                socket.onclose = null;
                socket.close();
            }
        };
    }, [selectedId, token]);


    // SIMULATED GPS MOVEMENT ALONG OPTIMIZED ROUTE

    useEffect(() => {
        if (!isSimulating || !selectedId || !token || !routeData) {
            return;
        }

        const coordinates =
            routeData.shortest_route?.geometry?.coordinates;

        if (!coordinates || coordinates.length === 0) {
            setSimulationMessage("No route coordinates available.");
            setIsSimulating(false);
            return;
        }

        const step = Math.max(1, Math.floor(coordinates.length / 30));

        const routePoints = coordinates.filter(
            (_, index) => index % step === 0
        );

        const lastPoint = coordinates[coordinates.length - 1];

        const finalPoint = routePoints[routePoints.length - 1];

        if (
            finalPoint[0] !== lastPoint[0] ||
            finalPoint[1] !== lastPoint[1]
        ) {
            routePoints.push(lastPoint);
        }

        simulationIndex.current = 0;

        let cancelled = false;
        let timeoutId = null;

        async function updateGPS() {
            if (cancelled) return;

            if (simulationIndex.current >= routePoints.length) {
                setIsSimulating(false);
                setSimulationMessage(
                    "Simulation completed. Destination reached."
                );
                return;
            }

            const [longitude, latitude] =
                routePoints[simulationIndex.current];

            try {
                const response = await fetch(
                    `${API}/shipments/${selectedId}/location`,
                    {
                        method: "PATCH",
                        headers: {
                            "Content-Type": "application/json",
                            Authorization: `Bearer ${token}`
                        },
                        body: JSON.stringify({
                            latitude,
                            longitude
                        })
                    }
                );

                const data = await response.json();

                if (!response.ok) {
                    throw new Error(data.detail || "GPS update failed");
                }

                if (cancelled) return;

                setLocation(previous => ({
                    ...previous,
                    ...data,
                    latitude,
                    longitude
                }));

                simulationIndex.current++;

                setSimulationMessage(
                    `Simulated GPS running: ${simulationIndex.current}/${routePoints.length}`
                );

                if (simulationIndex.current >= routePoints.length) {
                    setIsSimulating(false);
                    setSimulationMessage(
                        "Simulation completed. Destination reached."
                    );
                    return;
                }

                timeoutId = setTimeout(updateGPS, 1500);

            } catch (err) {
                if (cancelled) return;

                setSimulationMessage(err.message);
                setIsSimulating(false);
            }
        }

        updateGPS();

        return () => {
            cancelled = true;

            if (timeoutId) {
                clearTimeout(timeoutId);
            }
        };

    }, [isSimulating, selectedId, token, routeData]);

    useEffect(() => {
        loadStatusHistory();
    }, [selectedId, token]);


    // LOAD SHIPMENT STATUS HISTORY
    async function loadStatusHistory() {
        if (!selectedId) {
            setHistory([]);
            return;
        }

        try {
            const response = await fetch(
                `${API}/shipments/${selectedId}/history`,
                {
                    headers: {
                        Authorization: `Bearer ${token}`,
                    },
                }
            );

            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.detail || "Could not load status history");
            }

            setHistory(data.history || []);
        } catch (err) {
            setStatusMessage(err.message);
        }
    }

    // UPDATE SHIPMENT STATUS
    async function updateShipmentStatus() {
        if (!selectedId || !newStatus) return;

        setUpdatingStatus(true);
        setStatusMessage("");

        try {
            const response = await fetch(
                `${API}/shipments/${selectedId}/status`,
                {
                    method: "PATCH",
                    headers: {
                        "Content-Type": "application/json",
                        Authorization: `Bearer ${token}`,
                    },
                    body: JSON.stringify({ status: newStatus }),
                }
            );

            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.detail || "Status update failed");
            }

            setStatusMessage("Shipment status updated successfully.");
            setNewStatus("");

            await loadStatusHistory();

            const locationResponse = await fetch(
                `${API}/shipments/${selectedId}/location`,
                {
                    headers: {
                        Authorization: `Bearer ${token}`,
                    },
                }
            );

            if (locationResponse.ok) {
                setLocation(await locationResponse.json());
            }
        } catch (err) {
            setStatusMessage(err.message);
        } finally {
            setUpdatingStatus(false);
        }
    }


    if (loading) return <p>Loading shipments...</p>;

    const calculateRoute = async () => {
        if (!selectedId) {
            setRouteError("Please select a shipment first.");
            return;
        }

        setRouteLoading(true);
        setRouteError("");
        setRouteData(null);

        try {
            const selectedShipment = shipments.find(
                (shipment) => shipment.id === Number(selectedId)
            );

            if (!selectedShipment) {
                throw new Error("Selected shipment not found.");
            }

            const params = new URLSearchParams({
                pickup: selectedShipment.pickup_location,
                delivery: selectedShipment.delivery_location
            });

            const response = await fetch(
                `${API}/shipments/optimize-route?${params.toString()}`,
                {
                    headers: {
                        Authorization: `Bearer ${token}`
                    }
                }
            );

            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.detail || "Route calculation failed.");
            }

            setRouteData(data);
        } catch (error) {
            setRouteError(error.message);
        } finally {
            setRouteLoading(false);
        }
    };
    // TASK 8: CALCULATE SHIPMENT ETA
    const calculateETA = async () => {
        if (!selectedId) {
            setEtaError("Please select a shipment first.");
            return;
        }

        setEtaLoading(true);
        setEtaError("");
        setEtaData(null);

        try {
            const response = await fetch(
                `${API}/shipments/${selectedId}/eta`,
                {
                    headers: {
                        Authorization: `Bearer ${token}`
                    }
                }
            );

            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.detail || "ETA calculation failed.");
            }

            setEtaData(data);
        } catch (error) {
            setEtaError(error.message);
        } finally {
            setEtaLoading(false);
        }
    };
    return (
        <div className="panel shipment-map-panel">
            <div className="panel-heading">
                <div>
                    <span className="eyebrow">GPS TRACKING</span>
                    <h3>Select a shipment</h3>
                </div>

                <select
                    value={selectedId}
                    onChange={(e) => setSelectedId(e.target.value)}
                >
                    {shipments.length === 0 && (
                        <option value="">No shipments available</option>
                    )}

                    {shipments.map((shipment) => (
                        <option key={shipment.id} value={shipment.id}>
                            {shipment.tracking_number}
                        </option>
                    ))}
                </select>
            </div>

            {error && <div className="alert error">{error}</div>}

            {!error && !location && (
                <p>Select a shipment with available GPS coordinates.</p>
            )}

            {location && (
                <>

                    <div className="panel-heading">
                        <div>
                            <h3>{location.tracking_number}</h3>
                            <p>
                                {location.pickup_location} → {location.delivery_location}
                            </p>
                            <span className="status-badge">{location.status}</span>
                        </div>

                        <div style={{ display: "flex", gap: "10px", alignItems: "center" }}>
                            <button
                                className="primary-btn"
                                onClick={calculateRoute}
                                disabled={routeLoading || !selectedId}
                            >
                                {routeLoading ? "Calculating Route..." : "Calculate Route"}
                            </button>
                            <button
                                className="primary-btn"
                                onClick={calculateETA}
                                disabled={etaLoading || !selectedId}
                            >
                                {etaLoading ? "Calculating ETA..." : "Calculate ETA"}
                            </button>
                            {!isSimulating ? (
                                <button
                                    className="primary-btn"
                                    onClick={() => {
                                        simulationIndex.current = 0;
                                        setSimulationMessage("");
                                        setIsSimulating(true);
                                    }}
                                    disabled={!routeData?.shortest_route?.geometry?.coordinates?.length}
                                >
                                    ▶ Start Simulation
                                </button>
                            ) : (
                                <button
                                    className="secondary-btn"
                                    onClick={() => setIsSimulating(false)}
                                >
                                    ■ Stop Simulation
                                </button>
                            )}
                        </div>
                    </div>

                    {/* SHIPMENT STATUS MANAGEMENT */}
                    <div className="panel" style={{ padding: "20px", margin: "15px 0" }}>
                        <h3>Delivery Status Management</h3>

                        <div style={{
                            display: "flex",
                            gap: "10px",
                            alignItems: "center",
                            flexWrap: "wrap",
                            marginTop: "15px"
                        }}>

                            <select
                                value={newStatus}
                                onChange={(e) => setNewStatus(e.target.value)}
                            >
                                <option value="">Select new status</option>
                                <option value="Assigned">Assigned</option>
                                <option value="In Transit">In Transit</option>
                                <option value="Delivered">Delivered</option>
                                <option value="Delayed">Delayed</option>
                                <option value="Cancelled">Cancelled</option>
                            </select>


                            <button
                                className="primary-btn"
                                onClick={updateShipmentStatus}
                                disabled={!newStatus || updatingStatus}
                            >
                                {updatingStatus ? "Updating..." : "Update Status"}
                            </button>
                        </div>

                        {statusMessage && (
                            <p style={{ marginTop: "12px" }}>
                                {statusMessage}
                            </p>
                        )}

                        <hr style={{ margin: "20px 0" }} />

                        <h3>Shipment Status History</h3>

                        {history.length === 0 ? (
                            <p>No status history available.</p>
                        ) : (
                            <div style={{ marginTop: "15px" }}>
                                {history.map((item, index) => (
                                    <div
                                        key={index}
                                        style={{
                                            padding: "12px",
                                            marginBottom: "10px",
                                            border: "1px solid var(--border-color, #ddd)",
                                            borderRadius: "8px"
                                        }}
                                    >
                                        <strong>{item.status}</strong>
                                        <p>
                                            Updated by: {item.updated_by || "System"}
                                        </p>
                                        <p>
                                            Remarks: {item.remarks || "No remarks"}
                                        </p>
                                        <small>
                                            {item.created_at
                                                ? new Date(item.created_at).toLocaleString()
                                                : "Time unavailable"}
                                        </small>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>

                    {simulationMessage && (
                        <p style={{ margin: "10px 0" }}>{simulationMessage}</p>
                    )}

                    {recalculatedRoute && (
                        <div className="alert alert-success">
                            <h4>Recalculated Route</h4>
                            <p>
                                <strong>Disruption:</strong>{" "}
                                {recalculatedRoute.disruption_reason}
                            </p>
                            <p>
                                <strong>Starting Point:</strong>{" "}
                                {recalculatedRoute.start_location}
                            </p>
                            <p>
                                <strong>Distance:</strong>{" "}
                                {recalculatedRoute.distance_km} km
                            </p>
                            <p>
                                <strong>Estimated Duration:</strong>{" "}
                                {recalculatedRoute.duration_minutes} minutes
                            </p>
                        </div>
                    )}


                    {(
                        (location.latitude != null && location.longitude != null) ||
                        recalculatedRoute?.geometry?.coordinates?.length > 0
                    ) ? (
                        <MapContainer
                            key={selectedId}
                            center={
                                location.latitude != null && location.longitude != null
                                    ? [location.latitude, location.longitude]
                                    : [
                                        recalculatedRoute.geometry.coordinates[0][1],
                                        recalculatedRoute.geometry.coordinates[0][0]
                                    ]
                            }
                            zoom={13}
                            scrollWheelZoom={true}
                            style={{
                                height: "420px",
                                width: "100%",
                                borderRadius: "12px",
                            }}
                        >

                            <MapUpdater
                                latitude={location.latitude}
                                longitude={location.longitude}
                            />
                            {routeData?.shortest_route?.geometry?.coordinates && (
                                <RouteFitBounds
                                    positions={routeData.shortest_route.geometry.coordinates.map(
                                        ([longitude, latitude]) => [latitude, longitude]
                                    )}
                                />
                            )}

                            <TileLayer
                                attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
                                url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                            />
                            {routeData?.shortest_route?.geometry?.coordinates && (
                                <Polyline
                                    positions={routeData.shortest_route.geometry.coordinates.map(
                                        ([longitude, latitude]) => [latitude, longitude]
                                    )}
                                    pathOptions={{
                                        color: "#2563eb",
                                        weight: 5,
                                        opacity: 0.8
                                    }}
                                />
                            )}

                            {recalculatedRoute?.geometry?.coordinates?.length > 0 && (
                                <>
                                    <RouteFitBounds
                                        positions={recalculatedRoute.geometry.coordinates.map(
                                            ([longitude, latitude]) => [latitude, longitude]
                                        )}
                                    />

                                    <Polyline
                                        positions={recalculatedRoute.geometry.coordinates.map(
                                            ([longitude, latitude]) => [latitude, longitude]
                                        )}
                                        pathOptions={{
                                            color: "#16a34a",
                                            weight: 6,
                                            opacity: 0.9,
                                            dashArray: "10, 8"
                                        }}
                                    />
                                </>
                            )}
                            {recalculatedRoute?.geometry?.coordinates?.length > 0 && (
                                <>
                                    <RouteFitBounds
                                        positions={recalculatedRoute.geometry.coordinates.map(
                                            ([longitude, latitude]) => [latitude, longitude]
                                        )}
                                    />

                                    <Polyline
                                        positions={recalculatedRoute.geometry.coordinates.map(
                                            ([longitude, latitude]) => [latitude, longitude]
                                        )}
                                        pathOptions={{
                                            color: "#16a34a",
                                            weight: 6,
                                            opacity: 0.9,
                                            dashArray: "10, 8"
                                        }}
                                    />
                                </>
                            )}

                            <Marker
                                position={[location.latitude, location.longitude]}
                            >
                                <Popup>
                                    <strong>{location.tracking_number}</strong>
                                    <br />
                                    {location.status}
                                </Popup>
                            </Marker>
                        </MapContainer>



                    ) : (
                        <p>No GPS coordinates have been recorded for this shipment.</p>
                    )}
                    {routeError && (
                        <div className="alert error" style={{ marginTop: "15px" }}>
                            {routeError}
                        </div>
                    )}
                    {etaError && (
                        <div className="alert error" style={{ marginTop: "15px" }}>
                            {etaError}
                        </div>
                    )}

                    {etaData && (
                        <div className="panel" style={{ padding: "20px", marginTop: "15px" }}>
                            <h3>Shipment ETA Details</h3>

                            <p>
                                <strong>Tracking Number:</strong> {etaData.tracking_number}
                            </p>

                            <p>
                                <strong>Shipment Status:</strong> {etaData.shipment_status}
                            </p>

                            <p>
                                <strong>ETA calculated from:</strong> {etaData.origin_source}
                            </p>

                            <p>
                                <strong>Remaining Distance:</strong> {etaData.distance_km} km
                            </p>

                            <p>
                                <strong>Estimated Travel Time:</strong>{" "}
                                {Math.floor(etaData.estimated_travel_minutes / 60)} hours{" "}
                                {Math.round(etaData.estimated_travel_minutes % 60)} minutes
                            </p>

                            <p>
                                <strong>Estimated Delivery:</strong>{" "}
                                {new Date(etaData.estimated_delivery).toLocaleString()}
                            </p>

                            <small>
                                ETA is based on the OSRM route estimate, not live traffic data.
                            </small>
                        </div>
                    )}
                    {routeData && (
                        <div className="panel" style={{ padding: "20px", marginTop: "15px" }}>
                            <h3>Optimized Route Details</h3>

                            <p>
                                <strong>Pickup:</strong> {routeData.pickup}
                            </p>

                            <p>
                                <strong>Delivery:</strong> {routeData.delivery}
                            </p>

                            <hr />

                            <h4>Shortest Route</h4>
                            <p>Distance: {routeData.shortest_route.distance_km} km</p>
                            <p>Estimated time: {Math.round(routeData.shortest_route.duration_minutes)} minutes</p>

                            <h4>Fastest Route</h4>
                            <p>Distance: {routeData.fastest_route.distance_km} km</p>
                            <p>Estimated time: {Math.round(routeData.fastest_route.duration_minutes)} minutes</p>
                            <hr style={{ margin: "15px 0" }} />

                            <h4>Traffic Scenario Estimates (Simulated)</h4>

                            <p>
                                Low Traffic: {Math.round(routeData.shortest_route.traffic_levels.Low)} minutes
                            </p>

                            <p>
                                Moderate Traffic: {Math.round(routeData.shortest_route.traffic_levels.Moderate)} minutes
                            </p>

                            <p>
                                Heavy Traffic: {Math.round(routeData.shortest_route.traffic_levels.Heavy)} minutes
                            </p>
                        </div>
                    )}
                    {location.latitude != null && location.longitude != null && (
                        <p>
                            Latitude: {location.latitude} | Longitude: {location.longitude}
                        </p>
                    )}

                    <small>Showing the latest coordinates saved by the tracking API.</small>
                </>
            )}
        </div>
    );
}
