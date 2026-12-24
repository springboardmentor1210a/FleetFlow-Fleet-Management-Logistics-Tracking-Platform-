import React, { useEffect, useState } from "react";
import { Compass, Fuel, Navigation, RefreshCw, ShieldCheck, Zap } from "lucide-react";
import apiClient from "../api/client";
import { useToast } from "../context/ToastContext";
import IndiaMap from "../components/IndiaMap";
import PageHeader from "../components/PageHeader";
import { PageTransition } from "../components/MotionPrimitives";
import { formatINR, INDIA_CITIES } from "../utils/indiaCities";

const STRATEGIES = ["Shortest Route", "Fastest Route", "Traffic Avoidance", "Fuel-Efficient Route"];

export default function RouteOptimizationPage() {
  const { addToast } = useToast();
  const [originCity, setOriginCity] = useState("Chennai");
  const [destinationCity, setDestinationCity] = useState("Bengaluru");
  const [preferredStrategy, setPreferredStrategy] = useState("Fastest Route");
  const [trafficMult, setTrafficMult] = useState(1.0);
  const [result, setResult] = useState(null);
  const [savedPlans, setSavedPlans] = useState([]);
  const [loading, setLoading] = useState(false);

  const runOptimize = async (savePlan = false) => {
    setLoading(true);
    try {
      const res = await apiClient.post("/routes/optimize", {
        origin_city: originCity,
        destination_city: destinationCity,
        preferred_strategy: preferredStrategy,
        traffic_multiplier: Number(trafficMult),
        save_plan: savePlan,
      });
      setResult(res.data);
      if (savePlan) {
        addToast("Route plan saved to database!", "success");
        loadPlans();
      }
    } catch (err) {
      addToast(err.response?.data?.detail || "Route optimization failed.", "error");
    } finally {
      setLoading(false);
    }
  };

  const loadPlans = async () => {
    try {
      const res = await apiClient.get("/routes/plans");
      setSavedPlans(res.data.items);
    } catch {
      // silent
    }
  };

  useEffect(() => {
    runOptimize(false);
    loadPlans();
  }, []);

  const selectedRoute =
    result?.alternatives?.find((a) => a.strategy === preferredStrategy) || result?.recommended;

  const polylines = selectedRoute
    ? [
        {
          id: "optimized-corridor",
          positions: selectedRoute.waypoints.map((w) => [w.lat, w.lng]),
          color: "#5424A8",
          weight: 5,
        },
      ]
    : [];

  return (
    <PageTransition className="space-y-5">
      <PageHeader
        icon={Navigation}
        title="Traffic-Aware India Route Optimizer"
        subtitle="Compare Shortest, Fastest, Traffic Avoidance & Fuel-Efficient routes across Indian National Highways"
        actions={
          <button onClick={() => runOptimize(true)} className="btn-violet px-5 py-2.5 rounded-full text-xs font-bold">
            Save Route Plan
          </button>
        }
      />

      {/* Controls */}
      <div className="lavender-card rounded-[24px] p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 items-end text-xs">
        <div>
          <label className="font-bold block mb-1 text-[#251044]">Origin Hub (India)</label>
          <select value={originCity} onChange={(e) => setOriginCity(e.target.value)} className="w-full p-2.5 rounded-xl bg-[#F5F0FF] border border-[#E9DCFF] font-semibold">
            {INDIA_CITIES.map((c) => <option key={c.city} value={c.city}>{c.city}, {c.state}</option>)}
          </select>
        </div>
        <div>
          <label className="font-bold block mb-1 text-[#251044]">Destination Hub (India)</label>
          <select value={destinationCity} onChange={(e) => setDestinationCity(e.target.value)} className="w-full p-2.5 rounded-xl bg-[#F5F0FF] border border-[#E9DCFF] font-semibold">
            {INDIA_CITIES.map((c) => <option key={c.city} value={c.city}>{c.city}, {c.state}</option>)}
          </select>
        </div>
        <div>
          <label className="font-bold block mb-1 text-[#251044]">Preferred Strategy</label>
          <select value={preferredStrategy} onChange={(e) => setPreferredStrategy(e.target.value)} className="w-full p-2.5 rounded-xl bg-[#F5F0FF] border border-[#E9DCFF] font-semibold">
            {STRATEGIES.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        </div>
        <div>
          <label className="font-bold block mb-1 text-[#251044]">Traffic Load ({trafficMult}x)</label>
          <input
            type="range"
            min="0.7"
            max="1.6"
            step="0.1"
            value={trafficMult}
            onChange={(e) => setTrafficMult(e.target.value)}
            className="w-full accent-[#8547E8]"
          />
        </div>
        <button
          onClick={() => runOptimize(false)}
          disabled={loading}
          className="btn-violet py-2.5 px-4 rounded-full font-bold flex items-center justify-center gap-1.5"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} /> Recalculate
        </button>
      </div>

      {/* 4 Strategy Comparison Cards */}
      {result && (
        <div className="grid sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {result.alternatives.map((alt) => {
            const active = alt.strategy === preferredStrategy;
            return (
              <button
                key={alt.strategy}
                type="button"
                onClick={() => setPreferredStrategy(alt.strategy)}
                className={`text-left rounded-[24px] p-4 border transition ${
                  active
                    ? "bg-gradient-to-br from-[#E9DCFF] to-white border-[#8547E8] shadow-lavender"
                    : "bg-white/90 border-[#E9DCFF] hover:border-[#A879F5]"
                }`}
              >
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-extrabold text-[#5424A8]">{alt.strategy}</span>
                  {alt.strategy === "Fastest Route" && <Zap className="w-4 h-4 text-[#8547E8]" />}
                  {alt.strategy === "Shortest Route" && <Compass className="w-4 h-4 text-indigo-600" />}
                  {alt.strategy === "Traffic Avoidance" && <ShieldCheck className="w-4 h-4 text-emerald-600" />}
                  {alt.strategy === "Fuel-Efficient Route" && <Fuel className="w-4 h-4 text-amber-600" />}
                </div>
                <p className="text-xl font-extrabold text-[#251044]">{alt.distance_km} km</p>
                <p className="text-xs font-semibold text-[#5A467A] mt-0.5">
                  ETA ~{Math.floor(alt.duration_min / 60)}h {Math.round(alt.duration_min % 60)}m • Traffic: {alt.traffic_level}
                </p>
                <p className="text-xs font-bold text-[#8547E8] mt-1">
                  Est. Fuel: {alt.fuel_liters_est} L ({formatINR(alt.fuel_cost_inr_est)})
                </p>
                <p className="text-[11px] text-[#8470A6] mt-2 leading-relaxed">{alt.explanation}</p>
              </button>
            );
          })}
        </div>
      )}

      {/* Map + Waypoints */}
      <div className="grid xl:grid-cols-3 gap-5">
        <div className="xl:col-span-2 lavender-card rounded-[28px] p-4">
          <IndiaMap hubs={selectedRoute?.waypoints || []} routePolylines={polylines} heightClass="h-[420px]" />
          {result && (
            <p className="text-[11px] text-[#8470A6] mt-2 px-1">
              Engine: <b>{result.routing_engine}</b> • Geofence Verified: <b>India Only</b>
            </p>
          )}
        </div>

        <div className="lavender-card rounded-[28px] p-5 flex flex-col">
          <h3 className="text-sm font-extrabold text-[#251044] mb-3">Corridor Waypoints &amp; Saved Plans</h3>
          {selectedRoute && (
            <div className="space-y-2 mb-5">
              {selectedRoute.waypoints.map((w, idx) => (
                <div key={w.city + idx} className="flex items-center gap-3 text-xs p-2.5 rounded-xl bg-[#F5F0FF] border border-[#E9DCFF]">
                  <span className="w-6 h-6 rounded-full bg-[#8547E8] text-white font-bold flex items-center justify-center text-[10px]">
                    {idx + 1}
                  </span>
                  <div>
                    <p className="font-bold text-[#251044]">{w.city}</p>
                    <p className="text-[10px] text-[#8470A6]">{w.state}</p>
                  </div>
                </div>
              ))}
            </div>
          )}

          <h4 className="text-xs font-bold uppercase text-[#8470A6] mb-2">Recent Saved Plans</h4>
          <div className="space-y-2 overflow-y-auto max-h-48">
            {savedPlans.length === 0 ? (
              <p className="text-xs text-[#8470A6]">No saved route plans yet.</p>
            ) : (
              savedPlans.map((p) => (
                <div key={p.id} className="p-2.5 rounded-xl bg-white border border-[#E9DCFF] text-xs">
                  <p className="font-bold text-[#251044]">{p.origin_city} → {p.destination_city}</p>
                  <p className="text-[11px] text-[#5A467A]">{p.selected_strategy} • {p.distance_km} km • {formatINR(p.fuel_cost_inr_est)}</p>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </PageTransition>
  );
}
