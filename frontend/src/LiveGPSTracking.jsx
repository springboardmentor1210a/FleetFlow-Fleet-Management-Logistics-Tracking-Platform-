
import { useEffect, useState } from "react";
import { API, getWebSocketUrl } from "./config";
import {
    MapContainer,
    TileLayer,
    Marker,
    Popup,
    CircleMarker,
    useMap
} from "react-leaflet";


function TrackMap({ location }) {
    const map = useMap();

    useEffect(() => {
        if (
            location?.latitude != null &&
            location?.longitude != null
        ) {
            map.setView(
                [location.latitude, location.longitude],
                12
            );
        }
    }, [location?.latitude, location?.longitude, map]);

    return null;
}

export default function LiveGPSTracking({ token }) {
    const [shipments, setShipments] = useState([]);
    const [selectedId, setSelectedId] = useState("");
    const [location, setLocation] = useState(null);
    const [connection, setConnection] = useState("Disconnected");
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    useEffect(() => {
        async function loadShipments() {
            try {
                const response = await fetch(`${API}/shipments`, {
                    headers: {
                        Authorization: `Bearer ${token}`
                    }
                });

                const data = await response.json();

                if (!response.ok) {
                    throw new Error(data.detail || "Could not load shipments.");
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
        if (!selectedId || !token) {
            setLocation(null);
            setConnection("Disconnected");
            return;
        }

        let socket = null;
        let retryTimer = null;
        let reconnectAttempts = 0;
        let cancelled = false;

        async function connectTracking() {
            setConnection("Connecting");

            try {
                const response = await fetch(
                    `${API}/shipments/${selectedId}/location`,
                    {
                        headers: {
                            Authorization: `Bearer ${token}`
                        }
                    }
                );

                const data = await response.json();

                if (cancelled) return;

                if (!response.ok) {
                    if (
                        response.status === 404 &&
                        data.detail === "GPS location not available for this shipment"
                    ) {
                        setLocation({
                            latitude: null,
                            longitude: null
                        });
                    } else {
                        throw new Error(
                            data.detail || "Could not retrieve location."
                        );
                    }
                } else {
                    setLocation(data);
                }

                if (cancelled) return;

                socket = new WebSocket(
                    getWebSocketUrl(
                        `/ws/shipments/${selectedId}?token=${encodeURIComponent(token)}`
                    )
                );

                socket.onopen = () => {
                    if (cancelled) return;

                    reconnectAttempts = 0;
                    setConnection("Connected");
                    setError("");
                };

                socket.onmessage = (event) => {
                    if (cancelled) return;

                    try {
                        const message = JSON.parse(event.data);

                        if (
                            message.type === "location_update" &&
                            Number.isFinite(Number(message.latitude)) &&
                            Number.isFinite(Number(message.longitude))
                        ) {
                            setLocation(previous => ({
                                ...previous,
                                ...message
                            }));
                        }
                    } catch (err) {
                        console.error("Invalid GPS WebSocket message:", err);
                    }
                };

                socket.onerror = () => {
                    if (!cancelled) {
                        setConnection("Connection Error");
                    }
                };

                socket.onclose = () => {
                    if (cancelled) return;

                    setConnection("Disconnected");

                    const delay = Math.min(
                        1000 * Math.pow(2, reconnectAttempts),
                        30000
                    );

                    reconnectAttempts++;

                    retryTimer = setTimeout(() => {
                        if (!cancelled) {
                            connectTracking();
                        }
                    }, delay);
                };

            } catch (err) {
                if (cancelled) return;

                setError(err.message);
                setConnection("Disconnected");

                const delay = Math.min(
                    1000 * Math.pow(2, reconnectAttempts),
                    30000
                );

                reconnectAttempts++;

                retryTimer = setTimeout(() => {
                    if (!cancelled) {
                        connectTracking();
                    }
                }, delay);
            }
        }

        setError("");
        setLocation(null);
        connectTracking();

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


    if (loading) {
        return <div className="panel">Loading GPS tracking...</div>;
    }

    const hasCoordinates =
        location?.latitude != null &&
        location?.longitude != null;

    return (
        <div className="panel">
            <div className="panel-header">
                <div>
                    <span className="eyebrow">FLEET MONITORING</span>
                    <h2>Live GPS Tracking</h2>
                    <p>Monitor the latest saved shipment coordinates.</p>
                </div>
            </div>

            <div style={{
                display: "flex",
                gap: "15px",
                alignItems: "center",
                flexWrap: "wrap",
                marginBottom: "20px"
            }}>
                <select
                    value={selectedId}
                    onChange={e => setSelectedId(e.target.value)}
                    style={{ minWidth: "260px", padding: "12px" }}
                >
                    {shipments.length === 0 && (
                        <option value="">No shipments available</option>
                    )}

                    {shipments.map(shipment => (
                        <option key={shipment.id} value={shipment.id}>
                            {shipment.tracking_number}
                        </option>
                    ))}
                </select>

                <span className="status-badge">
                    {connection}
                </span>
            </div>

            {error && (
                <div className="alert error">{error}</div>
            )}

            {location && (
                <>
                    <div style={{
                        display: "grid",
                        gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
                        gap: "12px",
                        marginBottom: "20px"
                    }}>
                        <div className="stat-card">
                            <span>Tracking Number</span>
                            <h3>{location.tracking_number || "—"}</h3>
                        </div>

                        <div className="stat-card">
                            <span>Shipment Status</span>
                            <h3>{location.status || "—"}</h3>
                        </div>

                        <div className="stat-card">
                            <span>Latitude</span>
                            <h3>
                                {hasCoordinates
                                    ? Number(location.latitude).toFixed(6)
                                    : "Unavailable"}
                            </h3>
                        </div>

                        <div className="stat-card">
                            <span>Longitude</span>
                            <h3>
                                {hasCoordinates
                                    ? Number(location.longitude).toFixed(6)
                                    : "Unavailable"}
                            </h3>
                        </div>
                    </div>

                    <div style={{
                        height: "480px",
                        width: "100%",
                        borderRadius: "12px",
                        overflow: "hidden"
                    }}>
                        <MapContainer
                            center={
                                hasCoordinates
                                    ? [location.latitude, location.longitude]
                                    : [17.385, 78.4867]
                            }
                            zoom={hasCoordinates ? 12 : 6}
                            style={{ height: "100%", width: "100%" }}
                        >
                            <TileLayer
                                attribution='&copy; OpenStreetMap contributors'
                                url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                            />

                            <TrackMap location={location} />

                            {hasCoordinates && (
                                <Marker
                                    position={[
                                        location.latitude,
                                        location.longitude
                                    ]}
                                >
                                    <Popup>
                                        <strong>
                                            {location.tracking_number}
                                        </strong>
                                        <br />
                                        {location.status}
                                    </Popup>
                                </Marker>
                            )}
                        </MapContainer>
                    </div>

                    {!hasCoordinates && (
                        <p style={{ marginTop: "15px" }}>
                            No GPS coordinates have been recorded for this shipment yet.
                        </p>
                    )}
                </>
            )}

            <p style={{
                fontSize: "12px",
                opacity: 0.7,
                marginTop: "15px"
            }}>
                Location updates are received through the FleetFlow WebSocket.
                Actual GPS hardware integration is not configured.
            </p>
        </div>
    );
}
