import React, { useEffect, useMemo, useState } from "react";
import { MapContainer, TileLayer, Marker, Popup, Polyline, CircleMarker, ZoomControl, useMap } from "react-leaflet";
import L from "leaflet";
import { INDIA_BOUNDS, INDIA_CENTER } from "../utils/indiaCities";
import { Layers, Radio, Cpu } from "lucide-react";

function MapResizeFix() {
  const map = useMap();
  useEffect(() => {
    const t = setTimeout(() => map.invalidateSize(), 150);
    return () => clearTimeout(t);
  }, [map]);
  return null;
}

// Custom SVG DivIcons so Leaflet markers never suffer from broken default PNG asset URLs
function createVehicleIcon(status, code) {
  const bg =
    status === "In Transit"
      ? "linear-gradient(135deg,#955DF0,#5424A8)"
      : status === "Maintenance"
      ? "linear-gradient(135deg,#F59E0B,#D97706)"
      : status === "Delayed"
      ? "linear-gradient(135deg,#F43F5E,#BE123C)"
      : "linear-gradient(135deg,#10B981,#059669)";

  return L.divIcon({
    className: "custom-fleet-marker",
    html: `<div style="display:flex;flex-direction:column;align-items:center;transform:translate(-50%,-100%)">
      <div style="background:${bg};color:white;padding:4px 9px;border-radius:999px;font-size:10px;font-weight:800;box-shadow:0 6px 16px rgba(84,36,168,0.38);border:2px solid #FFFFFF;white-space:nowrap;display:flex;align-items:center;gap:4px;">
        <span style="width:6px;height:6px;border-radius:999px;background:#FFFFFF;opacity:0.9;"></span>
        ${code}
      </div>
      <div style="width:0;height:0;border-left:5px solid transparent;border-right:5px solid transparent;border-top:6px solid #5424A8;margin-top:-1px;"></div>
    </div>`,
    iconSize: [78, 32],
    iconAnchor: [39, 32],
  });
}

export default function IndiaMap({
  vehicles = [],
  hubs = [],
  routePolylines = [],
  heightClass = "h-[430px]",
  onSelectVehicle,
}) {
  const [mapMode, setMapMode] = useState("leaflet"); // 'leaflet' | 'corridor-svg'

  const activeRoutes = useMemo(() => {
    const lines = [...routePolylines];
    vehicles.forEach((v) => {
      if (v.active_shipment) {
        lines.push({
          id: `ship-${v.vehicle_code}`,
          positions: [
            [v.active_shipment.pickup_lat, v.active_shipment.pickup_lng],
            [v.lat, v.lng],
            [v.active_shipment.delivery_lat, v.active_shipment.delivery_lng],
          ],
          color: v.active_shipment.status === "Delayed" ? "#E11D48" : "#7C3AED",
          label: `${v.active_shipment.tracking_number}: ${v.active_shipment.pickup_city} → ${v.active_shipment.delivery_city}`,
        });
      }
    });
    return lines;
  }, [vehicles, routePolylines]);

  // Project lat/lng onto SVG box for offline-friendly India Schematic view
  const projectSVG = (lat, lng) => {
    const x = ((lng - 68.0) / (97.5 - 68.0)) * 520 + 40;
    const y = ((37.5 - lat) / (37.5 - 6.5)) * 500 + 25;
    return [x, y];
  };

  return (
    <div className="relative rounded-2xl overflow-hidden border border-lavender-200 bg-lavender-50">
      {/* Top Overlay Toolbar */}
      <div className="absolute top-3 left-3 right-3 z-[400] flex flex-wrap items-center justify-between gap-2 pointer-events-none">
        <div className="glass-card px-3 py-1.5 rounded-xl flex items-center gap-2 pointer-events-auto">
          <span className="w-2 h-2 rounded-full bg-lavender-700 animate-pulse" />
          <span className="text-xs font-bold text-ink">India Operational Geofence</span>
          <span className="text-[10px] px-2 py-0.5 rounded-full bg-lavender-100 text-lavender-800 font-semibold">
            6.5°N–37.5°N
          </span>
        </div>

        <div className="glass-card p-1 rounded-xl flex items-center gap-1 pointer-events-auto">
          <button
            type="button"
            onClick={() => setMapMode("leaflet")}
            className={`px-2.5 py-1 rounded-lg text-xs font-semibold flex items-center gap-1 transition ${
              mapMode === "leaflet" ? "bg-lavender-700 text-white" : "text-ink-muted hover:bg-lavender-100"
            }`}
          >
            <Layers className="w-3.5 h-3.5" /> Interactive Map
          </button>
          <button
            type="button"
            onClick={() => setMapMode("corridor-svg")}
            className={`px-2.5 py-1 rounded-lg text-xs font-semibold flex items-center gap-1 transition ${
              mapMode === "corridor-svg" ? "bg-lavender-700 text-white" : "text-ink-muted hover:bg-lavender-100"
            }`}
          >
            <Cpu className="w-3.5 h-3.5" /> Corridor Vector
          </button>
        </div>
      </div>

      {mapMode === "leaflet" ? (
        <div className={`${heightClass} fleetflow-map`}>
          <MapContainer
            center={INDIA_CENTER}
            zoom={5}
            minZoom={4}
            maxZoom={15}
            zoomControl={false}
            maxBounds={INDIA_BOUNDS}
            maxBoundsViscosity={1.0}
            className="w-full h-full z-10"
          >
            <MapResizeFix />
            <ZoomControl position="bottomright" />
            <TileLayer
              attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
              url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
            />

            {hubs.map((hub) => (
              <CircleMarker
                key={hub.city}
                center={[hub.lat, hub.lng]}
                radius={4}
                pathOptions={{
                  color: "#7C3AED",
                  fillColor: "#C4B5FD",
                  fillOpacity: 0.9,
                  weight: 1.5,
                }}
              >
                <Popup>
                  <div className="text-xs">
                    <p className="font-bold text-ink">{hub.city}, {hub.state}</p>
                    <p className="text-ink-subtle">Hub: {hub.hub_code || "INDIA-HUB"}</p>
                  </div>
                </Popup>
              </CircleMarker>
            ))}

            {activeRoutes.map((route) => (
              <Polyline
                key={route.id}
                positions={route.positions}
                pathOptions={{
                  color: route.color || "#7C3AED",
                  weight: route.weight || 3.5,
                  dashArray: route.dashed ? "8 6" : undefined,
                  opacity: 0.85,
                }}
              />
            ))}

            {vehicles.map((v) => (
              <Marker
                key={v.vehicle_id || v.vehicle_code}
                position={[v.lat, v.lng]}
                icon={createVehicleIcon(v.status, v.vehicle_code)}
                eventHandlers={{
                  click: () => onSelectVehicle && onSelectVehicle(v),
                }}
              >
                <Popup>
                  <div className="text-xs space-y-1 min-w-[180px]">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-ink">{v.vehicle_code}</span>
                      <span className="px-1.5 py-0.5 rounded bg-lavender-100 text-lavender-800 font-semibold text-[10px]">
                        {v.status}
                      </span>
                    </div>
                    <p className="text-ink-muted">{v.registration_number} • {v.vehicle_type}</p>
                    <p>Location: <b>{v.city}, {v.state}</b></p>
                    <p>Speed: <b>{v.speed_kmph} km/h</b> | Fuel: <b>{v.fuel_level_pct}%</b></p>
                    <p>Driver: <b>{v.driver_name}</b></p>
                    {v.active_shipment && (
                      <div className="pt-1 border-t border-lavender-200">
                        <p className="font-semibold text-lavender-800">
                          {v.active_shipment.tracking_number} ({v.active_shipment.progress_pct}%)
                        </p>
                        <p>{v.active_shipment.pickup_city} → {v.active_shipment.delivery_city}</p>
                      </div>
                    )}
                    <p className="text-[10px] text-ink-subtle pt-1">
                      Source: {v.telemetry_source === "HARDWARE_GPS_API" ? "Connected Hardware GPS" : "Simulated Demo Feed"}
                    </p>
                  </div>
                </Popup>
              </Marker>
            ))}
          </MapContainer>
        </div>
      ) : (
        <div className={`${heightClass} bg-gradient-to-br from-[#FAF9FE] via-[#F4F1FE] to-[#EDE9FE] flex items-center justify-center p-4 pt-14`}>
          <svg viewBox="0 0 600 540" className="w-full h-full max-h-full">
            {/* Simplified Stylized India Silhouette Polygon */}
            <path
              d="M210,35 L255,30 L285,55 L315,75 L340,120 L390,145 L445,155 L485,175 L465,215 L430,225 L395,255 L350,295 L315,345 L285,405 L260,465 L242,495 L220,455 L195,380 L175,320 L150,275 L105,245 L88,210 L125,180 L135,140 L170,95 Z"
              fill="#FFFFFF"
              stroke="#C4B5FD"
              strokeWidth="2.5"
            />
            {activeRoutes.map((route) => {
              const pts = route.positions.map(([la, ln]) => projectSVG(la, ln).join(",")).join(" ");
              return (
                <polyline
                  key={route.id}
                  points={pts}
                  fill="none"
                  stroke={route.color || "#7C3AED"}
                  strokeWidth="2.5"
                  strokeDasharray="6 4"
                />
              );
            })}
            {hubs.map((h) => {
              const [x, y] = projectSVG(h.lat, h.lng);
              return (
                <g key={h.city}>
                  <circle cx={x} cy={y} r="3.5" fill="#A78BFA" />
                  <text x={x + 6} y={y + 3} fontSize="8.5" fill="#5B567D" fontWeight="600">
                    {h.city}
                  </text>
                </g>
              );
            })}
            {vehicles.map((v) => {
              const [x, y] = projectSVG(v.lat, v.lng);
              return (
                <g
                  key={v.vehicle_code}
                  className="cursor-pointer"
                  onClick={() => onSelectVehicle && onSelectVehicle(v)}
                >
                  <circle cx={x} cy={y} r="7" fill="#7C3AED" stroke="#FFFFFF" strokeWidth="2" />
                  <rect x={x - 24} y={y - 22} width="48" height="14" rx="7" fill="#1E1B4B" />
                  <text x={x} y={y - 12} textAnchor="middle" fontSize="8" fill="#FFFFFF" fontWeight="700">
                    {v.vehicle_code}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>
      )}

      {/* Bottom Data Transparency Legend */}
      <div className="px-4 py-2 bg-white/90 border-t border-lavender-200 flex flex-wrap items-center justify-between gap-2 text-[11px] text-ink-muted">
        <div className="flex items-center gap-3">
          <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-lavender-700" /> In Transit</span>
          <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-emerald-500" /> Available</span>
          <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-amber-500" /> Maintenance</span>
        </div>
        <div className="flex items-center gap-1.5 font-medium text-lavender-800">
          <Radio className="w-3.5 h-3.5" />
          <span>Demo vehicles marked SIMULATED_DEMO; hardware pings marked HARDWARE_GPS_API</span>
        </div>
      </div>
    </div>
  );
}
