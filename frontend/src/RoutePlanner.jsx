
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

const currency = value =>
    `₹${Number(value).toLocaleString("en-IN", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
    })}`;

function FitRoute({ coordinates }) {
    const map = useMap();

    useEffect(() => {
        if (coordinates?.length) {
            map.fitBounds(
                coordinates.map(([lon, lat]) => [lat, lon]),
                { padding: [40, 40] }
            );
        }
    }, [coordinates, map]);

    return null;
}

export default function RoutePlanner({ token, user }) {
    const [shipments, setShipments] = useState([]);
    const [vehicles, setVehicles] = useState([]);
    const [selectedId, setSelectedId] = useState("");
    const [selectedVehicleId, setSelectedVehicleId] = useState("");
    const [manualMileage, setManualMileage] = useState("");
    const [manualFuelPrice, setManualFuelPrice] = useState("");
    const [routeData, setRouteData] = useState(null);
    const [selectedRoute, setSelectedRoute] = useState("shortest");
    const [loading, setLoading] = useState(true);
    const [calculating, setCalculating] = useState(false);
    const [error, setError] = useState("");

    useEffect(() => {
        async function loadData() {
            try {
                const shipmentResponse = await fetch(`${API}/shipments`, {
                    headers: { Authorization: `Bearer ${token}` }
                });

                const shipmentData = await shipmentResponse.json();

                if (!shipmentResponse.ok) {
                    throw new Error(
                        shipmentData.detail || "Could not load shipments."
                    );
                }

                setShipments(shipmentData);

                if (["Fleet Manager", "Dispatcher"].includes(user?.role)) {
                    const vehicleResponse = await fetch(`${API}/vehicles`, {
                        headers: { Authorization: `Bearer ${token}` }
                    });

                    const vehicleData = await vehicleResponse.json();

                    if (!vehicleResponse.ok) {
                        throw new Error(
                            vehicleData.detail || "Could not load vehicles."
                        );
                    }

                    setVehicles(vehicleData);
                }
            } catch (err) {
                setError(err.message);
            } finally {
                setLoading(false);
            }
        }

        loadData();
    }, [token, user?.role]);

    const selectedShipment = shipments.find(
        item => item.id === Number(selectedId)
    );

    const effectiveVehicleId =
        selectedVehicleId ||
        selectedShipment?.vehicle_id ||
        "";

    async function calculateRoute() {
        if (!selectedShipment) {
            setError("Select a shipment first.");
            return;
        }

        setCalculating(true);
        setError("");
        setRouteData(null);

        try {
            const params = new URLSearchParams({
                pickup: selectedShipment.pickup_location,
                delivery: selectedShipment.delivery_location
            });

            if (effectiveVehicleId) {
                params.set("vehicle_id", effectiveVehicleId);
            }

            if (manualMileage) {
                params.set("manual_mileage_kmpl", manualMileage);
            }

            if (manualFuelPrice) {
                params.set("manual_fuel_price", manualFuelPrice);
            }

            const response = await fetch(
                `${API}/shipments/optimize-route?${params}`,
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

            setSelectedRoute(
                data.fuel_efficient_route
                    ? "fuel"
                    : "shortest"
            );
        } catch (err) {
            setError(err.message);
        } finally {
            setCalculating(false);
        }
    }

    const route = routeData
        ? selectedRoute === "shortest"
            ? routeData.shortest_route
            : selectedRoute === "fastest"
                ? routeData.fastest_route
                : routeData.fuel_efficient_route
        : null;

    const positions = route?.geometry?.coordinates || [];
    const fuel = route?.fuel_estimate;

    const fuelPrice =
        fuel?.fuel_price_per_litre ??
        fuel?.fuel_price ??
        null;

    const mileageSource =
        fuel?.mileage_source ??
        fuel?.source ??
        "Not available";

    const fuelPriceSource =
        fuel?.fuel_price_source ??
        fuel?.price_source ??
        "Not available";

    const hasFuelCost =
        fuel?.estimated_fuel_cost != null &&
        fuelPrice != null;

    const routeOptions = routeData
        ? [
            {
                key: "shortest",
                name: "Shortest Route",
                description: "Lowest travel distance",
                data: routeData.shortest_route
            },
            {
                key: "fastest",
                name: "Fastest Route",
                description: "Lowest estimated travel duration",
                data: routeData.fastest_route
            },
            ...(routeData.fuel_efficient_route
                ? [{
                    key: "fuel",
                    name: "Fuel-Efficient Route",
                    description: routeData.fuel_optimization_basis ||
                        "Lowest estimated fuel consumption",
                    data: routeData.fuel_efficient_route
                }]
                : [])
        ]
        : [];

    if (loading) return <p>Loading shipments...</p>;

    return (
        <div className="panel">
            <div className="panel-header">
                <div>
                    <h2>Route Planner</h2>
                    <p>
                        Compare shortest, fastest and fuel-efficient
                        routes for your shipments.
                    </p>
                </div>
            </div>

            <div style={{
                display: "flex",
                gap: "12px",
                flexWrap: "wrap",
                alignItems: "center",
                marginBottom: "20px"
            }}>
                <select
                    value={selectedId}
                    onChange={e => {
                        setSelectedId(e.target.value);
                        setSelectedVehicleId("");
                        setRouteData(null);
                        setError("");
                    }}
                    style={{ minWidth: "260px", padding: "12px" }}
                >
                    <option value="">Select a shipment</option>

                    {shipments.map(shipment => (
                        <option key={shipment.id} value={shipment.id}>
                            {shipment.tracking_number ||
                                `Shipment #${shipment.id}`}
                            {" — "}
                            {shipment.pickup_location} to{" "}
                            {shipment.delivery_location}
                        </option>
                    ))}
                </select>

                {["Fleet Manager", "Dispatcher"].includes(user?.role) && (
                    <select
                        value={selectedVehicleId}
                        onChange={e => {
                            setSelectedVehicleId(e.target.value);
                            setRouteData(null);
                        }}
                        style={{ minWidth: "220px", padding: "12px" }}
                    >
                        <option value="">Use shipment vehicle</option>

                        {vehicles.map(vehicle => (
                            <option key={vehicle.id} value={vehicle.id}>
                                {vehicle.registration_number}
                            </option>
                        ))}
                    </select>
                )}

                <button
                    className="primary-btn"
                    onClick={calculateRoute}
                    disabled={calculating || !selectedId}
                >
                    {calculating ? "Calculating..." : "Calculate Route"}
                </button>
            </div>

            <div className="panel" style={{ marginBottom: "18px" }}>
                <h3>Manual Fuel Estimate Fallback</h3>

                <p style={{ fontSize: "13px", opacity: 0.75 }}>
                    Used only when vehicle mileage or fuel-price
                    records are unavailable. Leave blank if unknown.
                </p>

                <div style={{
                    display: "flex",
                    gap: "12px",
                    flexWrap: "wrap"
                }}>
                    <div className="field">
                        <label>Manual Mileage (km/l)</label>
                        <input
                            type="number"
                            min="0.01"
                            step="0.1"
                            value={manualMileage}
                            onChange={e => setManualMileage(e.target.value)}
                            placeholder="e.g. 8.5"
                        />
                    </div>

                    <div className="field">
                        <label>Manual Fuel Price (₹/litre)</label>
                        <input
                            type="number"
                            min="0.01"
                            step="0.01"
                            value={manualFuelPrice}
                            onChange={e => setManualFuelPrice(e.target.value)}
                            placeholder="e.g. 95.50"
                        />
                    </div>
                </div>
            </div>

            {error && <div className="alert error">{error}</div>}

            {routeData && (
                <>
                    <h3>Route Comparison</h3>

                    <div style={{
                        display: "grid",
                        gridTemplateColumns:
                            "repeat(auto-fit, minmax(220px, 1fr))",
                        gap: "14px",
                        marginBottom: "20px"
                    }}>
                        {routeOptions.map(option => {
                            const estimate = option.data.fuel_estimate;

                            return (
                                <div
                                    className="stat-card"
                                    key={option.key}
                                    style={{
                                        border: selectedRoute === option.key
                                            ? "2px solid #10b981"
                                            : undefined
                                    }}
                                >
                                    <h3>{option.name}</h3>

                                    <p style={{
                                        fontSize: "12px",
                                        opacity: 0.7
                                    }}>
                                        {option.description}
                                    </p>

                                    <p>
                                        <strong>Distance:</strong>{" "}
                                        {option.data.distance_km} km
                                    </p>

                                    <p>
                                        <strong>Duration:</strong>{" "}
                                        {Math.round(
                                            option.data.duration_minutes
                                        )} min
                                    </p>

                                    <p>
                                        <strong>Fuel:</strong>{" "}
                                        {estimate?.estimated_fuel_litres != null
                                            ? `${estimate.estimated_fuel_litres} L`
                                            : "Unavailable"}
                                    </p>

                                    <p>
                                        <strong>Fuel cost:</strong>{" "}
                                        {estimate?.estimated_fuel_cost != null &&
                                        (
                                            estimate?.fuel_price_per_litre != null ||
                                            estimate?.fuel_price != null
                                        )
                                            ? currency(
                                                estimate.estimated_fuel_cost
                                            )
                                            : "Unavailable"}
                                    </p>

                                    <button
                                        className={
                                            selectedRoute === option.key
                                                ? "primary-btn"
                                                : "secondary-btn"
                                        }
                                        style={{
                                            marginTop: "10px",
                                            width: "100%"
                                        }}
                                        onClick={() =>
                                            setSelectedRoute(option.key)
                                        }
                                        disabled={
                                            !routeData.has_alternative &&
                                            option.key !== "shortest"
                                        }
                                    >
                                        {selectedRoute === option.key
                                            ? "Selected Route"
                                            : "View Route"}
                                    </button>
                                </div>
                            );
                        })}
                    </div>

                    <h3>Selected Route Details</h3>

                    <div style={{
                        display: "grid",
                        gridTemplateColumns:
                            "repeat(auto-fit, minmax(150px, 1fr))",
                        gap: "12px",
                        marginBottom: "18px"
                    }}>
                        <div className="stat-card">
                            <span>Distance</span>
                            <h3>{route?.distance_km ?? "Unavailable"} km</h3>
                        </div>

                        <div className="stat-card">
                            <span>Estimated Duration</span>
                            <h3>
                                {route?.duration_minutes != null
                                    ? `${Math.round(route.duration_minutes)} min`
                                    : "Unavailable"}
                            </h3>
                        </div>

                        <div className="stat-card">
                            <span>Estimated Fuel</span>
                            <h3>
                                {fuel?.estimated_fuel_litres != null
                                    ? `${fuel.estimated_fuel_litres} L`
                                    : "Unavailable"}
                            </h3>
                        </div>

                        <div className="stat-card">
                            <span>Estimated Fuel Cost</span>
                            <h3>
                                {hasFuelCost
                                    ? currency(fuel.estimated_fuel_cost)
                                    : "Unavailable"}
                            </h3>
                        </div>
                    </div>

                    <div className="panel" style={{ marginBottom: "18px" }}>
                        <h3>Estimated Fuel Consumption & Cost</h3>

                        {fuel?.available ? (
                            <>
                                <div style={{
                                    display: "grid",
                                    gridTemplateColumns:
                                        "repeat(auto-fit, minmax(150px, 1fr))",
                                    gap: "12px"
                                }}>
                                    <div className="stat-card">
                                        <span>Estimated Fuel</span>
                                        <h3>
                                            {fuel.estimated_fuel_litres != null
                                                ? `${fuel.estimated_fuel_litres} L`
                                                : "Unavailable"}
                                        </h3>
                                    </div>

                                    <div className="stat-card">
                                        <span>Estimated Fuel Cost</span>
                                        <h3>
                                            {hasFuelCost
                                                ? currency(
                                                    fuel.estimated_fuel_cost
                                                )
                                                : "Unavailable"}
                                        </h3>
                                    </div>

                                    <div className="stat-card">
                                        <span>Vehicle Mileage</span>
                                        <h3>
                                            {fuel.mileage_kmpl != null
                                                ? `${fuel.mileage_kmpl} km/l`
                                                : "Unavailable"}
                                        </h3>
                                    </div>

                                    <div className="stat-card">
                                        <span>Fuel Price</span>
                                        <h3>
                                            {fuelPrice != null
                                                ? `${currency(fuelPrice)}/L`
                                                : "Unavailable"}
                                        </h3>
                                    </div>
                                </div>

                                <p style={{
                                    fontSize: "13px",
                                    marginTop: "14px"
                                }}>
                                    <strong>Mileage source:</strong>{" "}
                                    {mileageSource}
                                </p>

                                <p style={{ fontSize: "13px" }}>
                                    <strong>Fuel price source:</strong>{" "}
                                    {fuelPriceSource}
                                </p>
                            </>
                        ) : (
                            <p>
                                Fuel estimate unavailable. Select a vehicle
                                with mileage and fuel-price data, or enter
                                manual fallback values above.
                            </p>
                        )}

                        <p style={{
                            fontSize: "12px",
                            opacity: 0.75
                        }}>
                            Fuel consumption is estimated from route distance
                            and vehicle mileage. Actual consumption varies
                            with vehicle load, driving style and road conditions.
                        </p>
                    </div>

                    <div className="panel" style={{ marginBottom: "18px" }}>
                        <h3>Traffic Information</h3>

                        <p>
                            <strong>Live traffic:</strong> Not available.
                        </p>

                        <p style={{ fontSize: "13px", opacity: 0.75 }}>
                            Route duration is based on the external routing
                            service's estimated driving time. It does not
                            include verified real-time traffic conditions.
                        </p>
                    </div>

                    <p>
                        <strong>Pickup:</strong> {routeData.pickup}
                        {" | "}
                        <strong>Delivery:</strong> {routeData.delivery}
                    </p>

                    {!routeData.has_alternative && (
                        <p style={{
                            fontSize: "13px",
                            color: "#d97706"
                        }}>
                            No distinct alternative route was returned.
                            Shortest and fastest results may be the same.
                        </p>
                    )}

                    {routeData.fuel_efficient_route && (
                        <p style={{
                            fontSize: "13px",
                            opacity: 0.8
                        }}>
                            <strong>Fuel optimization basis:</strong>{" "}
                            {routeData.fuel_optimization_basis ||
                                "Estimated fuel consumption"}
                        </p>
                    )}

                    {routeData.fuel_efficient_route?.estimated_savings && (
                        <p style={{ fontSize: "13px" }}>
                            <strong>Estimated fuel difference versus fastest:</strong>{" "}
                            {routeData.fuel_efficient_route.estimated_savings
                                .fuel_litres_vs_fastest} L
                        </p>
                    )}
                </>
            )}

            <div style={{
                height: "480px",
                width: "100%",
                borderRadius: "12px",
                overflow: "hidden",
                marginTop: "16px"
            }}>
                <MapContainer
                    center={[17.385, 78.4867]}
                    zoom={6}
                    style={{ height: "100%", width: "100%" }}
                >
                    <TileLayer
                        attribution="&copy; OpenStreetMap contributors"
                        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                    />

                    {positions.length > 0 && (
                        <>
                            <FitRoute coordinates={positions} />

                            <Polyline
                                positions={positions.map(
                                    ([lon, lat]) => [lat, lon]
                                )}
                                pathOptions={{
                                    color: "#10b981",
                                    weight: 5
                                }}
                            />

                            <CircleMarker
                                center={[
                                    routeData.pickup_coordinates[1],
                                    routeData.pickup_coordinates[0]
                                ]}
                                radius={8}
                                pathOptions={{
                                    color: "green",
                                    fillOpacity: 1
                                }}
                            >
                                <Popup>
                                    Pickup: {routeData.pickup}
                                </Popup>
                            </CircleMarker>

                            <CircleMarker
                                center={[
                                    routeData.delivery_coordinates[1],
                                    routeData.delivery_coordinates[0]
                                ]}
                                radius={8}
                                pathOptions={{
                                    color: "red",
                                    fillOpacity: 1
                                }}
                            >
                                <Popup>
                                    Delivery: {routeData.delivery}
                                </Popup>
                            </CircleMarker>
                        </>
                    )}
                </MapContainer>
            </div>
        </div>
    );
}
