import React, { useEffect, useRef, useState } from "react";
import { MapPin, Play, Radio, RefreshCw, Truck } from "lucide-react";
import apiClient, { API_BASE_URL } from "../api/client";
import { useToast } from "../context/ToastContext";
import IndiaMap from "../components/IndiaMap";
import StatusBadge from "../components/StatusBadge";
import PageHeader from "../components/PageHeader";
import { PageTransition } from "../components/MotionPrimitives";
import { formatDateTime } from "../utils/indiaCities";

export default function LiveTrackingPage() {
  const { addToast } = useToast();
  const [liveData, setLiveData] = useState({ vehicles: [], hubs: [], data_transparency_notice: "" });
  const [selected, setSelected] = useState(null);
  const [wsConnected, setWsConnected] = useState(false);
  const [autoSim, setAutoSim] = useState(false);
  const [simulating, setSimulating] = useState(false);
  const wsRef = useRef(null);

  const loadLive = async () => {
    try {
      const res = await apiClient.get("/tracking/live");
      setLiveData(res.data);
      if (selected) {
        const updated = res.data.vehicles.find((v) => v.vehicle_id === selected.vehicle_id);
        if (updated) setSelected(updated);
      }
    } catch {
      addToast("Failed to load live tracking positions.", "error");
    }
  };

  useEffect(() => {
    loadLive();

    let wsUrl;
    if (API_BASE_URL.startsWith("http")) {
      wsUrl = `${API_BASE_URL.replace(/^http/, "ws")}/tracking/ws/live`;
    } else {
      const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
      wsUrl = `${protocol}//${window.location.host}/api/v1/tracking/ws/live`;
    }
    try {
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;
      ws.onopen = () => setWsConnected(true);
      ws.onclose = () => setWsConnected(false);
      ws.onmessage = (evt) => {
        try {
          const msg = JSON.parse(evt.data);
          if (msg.event === "telemetry_update" && Array.isArray(msg.data)) {
            setLiveData((prev) => ({
              ...prev,
              vehicles: prev.vehicles.map((v) => {
                const match = msg.data.find((u) => u.vehicle_id === v.vehicle_id);
                if (!match) return v;
                return {
                  ...v,
                  lat: match.lat,
                  lng: match.lng,
                  speed_kmph: match.speed_kmph,
                  fuel_level_pct: match.fuel_level_pct ?? v.fuel_level_pct,
                  telemetry_source: match.telemetry_source,
                  active_shipment: v.active_shipment
                    ? { ...v.active_shipment, progress_pct: match.progress_pct ?? v.active_shipment.progress_pct }
                    : null,
                };
              }),
            }));
          }
        } catch {
          // ignore
        }
      };
    } catch {
      setWsConnected(false);
    }

    return () => {
      if (wsRef.current) wsRef.current.close();
    };
  }, []);

  const stepSimulation = async () => {
    setSimulating(true);
    try {
      const res = await apiClient.post("/tracking/simulate-step");
      addToast(`Advanced ${res.data.updated_count} simulated corridor vehicles.`, "info");
      await loadLive();
    } catch {
      addToast("Simulation step failed.", "error");
    } finally {
      setSimulating(false);
    }
  };

  useEffect(() => {
    if (!autoSim) return;
    const id = setInterval(() => {
      apiClient.post("/tracking/simulate-step").then(loadLive).catch(() => {});
    }, 4500);
    return () => clearInterval(id);
  }, [autoSim]);

  return (
    <PageTransition className="space-y-5">
      <PageHeader
        icon={MapPin}
        title="India Live Fleet Tracking"
        subtitle={liveData.data_transparency_notice || "WebSocket real-time GPS stream restricted to India corridors."}
        actions={
          <>
            <span
              className={`px-3 py-1.5 rounded-full text-xs font-bold border flex items-center gap-1.5 ${
                wsConnected
                  ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                  : "bg-amber-50 text-amber-700 border-amber-200"
              }`}
            >
              <Radio className="w-3.5 h-3.5" /> {wsConnected ? "WebSocket Live" : "HTTP Polling"}
            </span>

            <button
              onClick={() => setAutoSim((v) => !v)}
              className={`px-4 py-2 rounded-full text-xs font-bold border transition flex items-center gap-1.5 ${
                autoSim
                  ? "bg-[#8547E8] text-white border-[#8547E8]"
                  : "bg-white text-[#251044] border-[#E9DCFF] hover:bg-[#F5F0FF]"
              }`}
            >
              <Play className="w-3.5 h-3.5" /> {autoSim ? "Auto-Demo Running" : "Auto-Play Demo"}
            </button>

            <button
              onClick={stepSimulation}
              disabled={simulating}
              className="btn-violet px-4 py-2 rounded-full text-xs font-bold flex items-center gap-1.5"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${simulating ? "animate-spin" : ""}`} /> Step Telemetry
            </button>
          </>
        }
      />

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
        <div className="xl:col-span-2 lavender-card rounded-[28px] p-4">
          <IndiaMap
            vehicles={liveData.vehicles}
            hubs={liveData.hubs}
            heightClass="h-[520px]"
            onSelectVehicle={(v) => setSelected(v)}
          />
        </div>

        <div className="lavender-card rounded-[28px] p-5 flex flex-col max-h-[560px]">
          <h2 className="text-base font-extrabold text-[#251044] mb-3 flex items-center gap-2">
            <Truck className="w-4 h-4 text-[#8547E8]" /> Active Fleet Units ({liveData.vehicles.length})
          </h2>

          <div className="flex-1 overflow-y-auto space-y-2.5 pr-1">
            {liveData.vehicles.map((v) => (
              <button
                key={v.vehicle_id}
                type="button"
                onClick={() => setSelected(v)}
                className={`w-full text-left p-3.5 rounded-2xl border transition ${
                  selected?.vehicle_id === v.vehicle_id
                    ? "bg-[#E9DCFF] border-[#8547E8]"
                    : "bg-[#F5F0FF]/80 border-[#E9DCFF] hover:bg-[#EFE7FF]"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-extrabold text-[#251044]">
                    {v.vehicle_code} • {v.registration_number}
                  </span>
                  <StatusBadge status={v.status} />
                </div>
                <p className="text-[11px] text-[#5A467A] mt-1">
                  {v.city}, {v.state} • {v.speed_kmph} km/h • Fuel {v.fuel_level_pct}%
                </p>
                {v.active_shipment && (
                  <div className="mt-2 pt-2 border-t border-[#D5BCFF]/60 text-[11px]">
                    <div className="flex justify-between font-bold text-[#5424A8]">
                      <span>{v.active_shipment.tracking_number}</span>
                      <span>{v.active_shipment.progress_pct}%</span>
                    </div>
                    <p className="text-[#8470A6]">
                      {v.active_shipment.pickup_city} → {v.active_shipment.delivery_city}
                    </p>
                  </div>
                )}
                <p className="text-[10px] text-[#8470A6] mt-1.5">
                  Feed: {v.telemetry_source} • {formatDateTime(v.last_telemetry_at)}
                </p>
              </button>
            ))}
          </div>
        </div>
      </div>
    </PageTransition>
  );
}
