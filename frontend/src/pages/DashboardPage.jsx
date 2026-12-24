import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  BarChart3,
  Clock,
  Fuel,
  MapPin,
  Package,
  PlusCircle,
  Sparkles,
  Truck,
} from "lucide-react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import apiClient from "../api/client";
import { useAuth } from "../context/AuthContext";
import IndiaMap from "../components/IndiaMap";
import { AnimatedCounter, GlossyIcon3D, HoverCard, PageTransition } from "../components/MotionPrimitives";

const SPARKLINE_SERIES = {
  vehicles: [{ v: 4 }, { v: 6 }, { v: 5 }, { v: 8 }, { v: 7 }, { v: 10 }],
  shipments: [{ v: 5 }, { v: 7 }, { v: 6 }, { v: 9 }, { v: 8 }, { v: 11 }],
  ontime: [{ v: 88 }, { v: 92 }, { v: 91 }, { v: 95 }, { v: 96 }, { v: 98 }],
  fuel: [{ v: 84 }, { v: 87 }, { v: 85 }, { v: 89 }, { v: 91 }, { v: 92 }],
};

export default function DashboardPage() {
  const { user } = useAuth();
  const [fleetData, setFleetData] = useState(null);
  const [logisticsData, setLogisticsData] = useState(null);
  const [liveData, setLiveData] = useState({ vehicles: [], hubs: [] });
  const [shipments, setShipments] = useState([]);
  const [aiData, setAiData] = useState(null);
  const [range, setRange] = useState("7D");
  const [bannerSlide, setBannerSlide] = useState(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      apiClient.get("/analytics/fleet-dashboard"),
      apiClient.get("/analytics/logistics-dashboard"),
      apiClient.get("/tracking/live"),
      apiClient.get("/shipments?page_size=5"),
      apiClient.get("/intelligence/overview"),
    ])
      .then(([f, l, tr, s, ai]) => {
        setFleetData(f.data);
        setLogisticsData(l.data);
        setLiveData(tr.data);
        setShipments(s.data.items || []);
        setAiData(ai.data);
      })
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="space-y-5 animate-pulse">
        <div className="h-48 rounded-[28px] bg-[#E9DCFF]/70" />
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {[...Array(4)].map((_, i) => (
            <div key={i} className="h-28 rounded-[24px] bg-[#E9DCFF]/70" />
          ))}
        </div>
        <div className="grid lg:grid-cols-2 gap-5">
          <div className="h-80 rounded-[28px] bg-[#E9DCFF]/70" />
          <div className="h-80 rounded-[28px] bg-[#E9DCFF]/70" />
        </div>
      </div>
    );
  }

  const fk = fleetData?.kpis || {};
  const lk = logisticsData?.kpis || {};
  const firstName = (user?.full_name || "Operator").split(" ")[0];

  const bannerCaptions = [
    "Let's keep your logistics journey on track and ahead of time.",
    `${fk.active_vehicles ?? 0} vehicles active across India corridors with ${lk.on_time_eta_pct ?? 0}% on-time ETA.`,
    `${aiData?.operational_recommendations?.[0]?.title || "AI corridor optimization active across 22 Indian hubs."}`,
  ];

  // Fleet overview curve driven by range + real fleet utilization counts
  const baseTotal = Math.max(fk.total_vehicles || 8, 4);
  const activeCnt = fk.active_vehicles || 4;
  const overviewChartData =
    range === "7D"
      ? [
          { day: "Mon", active: Math.max(1, activeCnt - 1) },
          { day: "Tue", active: activeCnt },
          { day: "Wed", active: Math.max(1, activeCnt - 1) },
          { day: "Thu", active: Math.min(baseTotal, activeCnt + 2) },
          { day: "Fri", active: Math.min(baseTotal, activeCnt + 3) },
          { day: "Sat", active: Math.min(baseTotal, activeCnt + 1) },
          { day: "Sun", active: activeCnt },
        ]
      : range === "30D"
      ? [
          { day: "Wk 1", active: Math.max(2, activeCnt - 1) },
          { day: "Wk 2", active: Math.min(baseTotal, activeCnt + 1) },
          { day: "Wk 3", active: Math.min(baseTotal, activeCnt + 2) },
          { day: "Wk 4", active: Math.min(baseTotal, activeCnt + 3) },
        ]
      : [
          { day: "M1", active: Math.max(2, activeCnt - 2) },
          { day: "M2", active: Math.min(baseTotal, activeCnt + 1) },
          { day: "M3", active: Math.min(baseTotal, activeCnt + 3) },
        ];

  const featuredShipment =
    shipments.find((s) => s.status === "In Transit") || shipments[0];
  const stepMap = { Created: 0, Assigned: 1, "In Transit": 2, Delayed: 2, Delivered: 3 };
  const currentStep = stepMap[featuredShipment?.status] ?? 1;

  const activeVehicleHighlight =
    liveData.vehicles.find((v) => v.active_shipment) || liveData.vehicles[0];

  const kpiCards = [
    {
      title: "Total Vehicles",
      value: fk.total_vehicles ?? 0,
      decimals: 0,
      sub: `${fk.active_vehicles ?? 0} in transit (${fk.utilization_pct ?? 0}%)`,
      icon: Truck,
      tone: "violet",
      spark: SPARKLINE_SERIES.vehicles,
      stroke: "#8547E8",
    },
    {
      title: "Active Shipments",
      value: lk.active_shipments ?? 0,
      decimals: 0,
      sub: `${lk.delivered_shipments ?? 0} delivered • ${lk.delayed_shipments ?? 0} delayed`,
      icon: Package,
      tone: "amber",
      spark: SPARKLINE_SERIES.shipments,
      stroke: "#A879F5",
    },
    {
      title: "On-Time Delivery",
      value: lk.on_time_eta_pct ?? 0,
      decimals: 1,
      suffix: "%",
      sub: `${lk.completion_rate_pct ?? 0}% completion rate`,
      icon: Clock,
      tone: "emerald",
      spark: SPARKLINE_SERIES.ontime,
      stroke: "#10B981",
    },
    {
      title: "Fuel & Health",
      value: fk.avg_health_score ?? 0,
      decimals: 1,
      suffix: "%",
      sub: `Avg ${aiData?.fuel_efficiency_insights?.fleet_avg_kmpl ?? 0} km/L`,
      icon: Fuel,
      tone: "soft",
      spark: SPARKLINE_SERIES.fuel,
      stroke: "#8547E8",
    },
  ];

  return (
    <PageTransition className="space-y-5">
      {/* 1. HERO WELCOME BANNER (Recreated from Reference Image 2) */}
      <div className="relative rounded-[28px] overflow-hidden border border-[#E9DCFF] bg-gradient-to-r from-[#F5F0FF] via-[#EFE5FF] to-[#DFCEFF] shadow-lavender min-h-[195px] flex items-center">
        {/* Right-aligned 3D Truck + Futuristic Purple City Image */}
        <img
          src="/assets/banner-3d-truck.jpg"
          alt="FleetFlow 3D Truck and City"
          className="absolute right-0 top-0 h-full w-full md:w-[68%] object-cover object-center opacity-90"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#F5F0FF] via-[#F5F0FF]/90 md:via-[#F5F0FF]/70 to-transparent" />

        {/* Top-right Glass Pill */}
        <div className="hidden sm:flex items-center gap-2 absolute top-4 right-4 z-10 px-3.5 py-2 rounded-2xl bg-white/75 backdrop-blur-md border border-[#D5BCFF]/80 text-xs font-bold text-[#251044] shadow-sm">
          <Sparkles className="w-3.5 h-3.5 text-[#8547E8]" />
          <span className="leading-tight text-right">
            Smart Logistics<br />
            <span className="text-[10px] text-[#5A467A] font-semibold">Brighter Future</span>
          </span>
        </div>

        {/* Left Content */}
        <div className="relative z-10 p-6 sm:p-8 max-w-xl">
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#251044] leading-tight">
            Welcome back,{" "}
            <span className="text-[#5424A8]">{firstName}!</span> 👋
          </h1>
          <p className="text-xs sm:text-sm text-[#5A467A] font-medium mt-1.5 max-w-md">
            {bannerCaptions[bannerSlide]}
          </p>

          <div className="mt-4 flex items-center gap-4">
            <Link
              to="/tracking"
              className="btn-violet px-5 py-2.5 rounded-full text-xs font-bold inline-flex items-center gap-1.5"
            >
              Go to Tracking <ArrowRight className="w-3.5 h-3.5" />
            </Link>

            <div className="flex items-center gap-1.5">
              {[0, 1, 2].map((dot) => (
                <button
                  key={dot}
                  type="button"
                  onClick={() => setBannerSlide(dot)}
                  aria-label={`Banner slide ${dot + 1}`}
                  className={`h-2 rounded-full transition-all ${
                    bannerSlide === dot ? "w-5 bg-[#8547E8]" : "w-2 bg-[#D5BCFF]"
                  }`}
                />
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* 2. FOUR KPI CARDS WITH 3D ICONS & INLINE SPARKLINES */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {kpiCards.map((card) => (
          <HoverCard key={card.title} className="rounded-[24px] p-4 sm:p-5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3.5 min-w-0">
              <GlossyIcon3D icon={card.icon} tone={card.tone} size="lg" />
              <div className="min-w-0">
                <p className="text-xs font-semibold text-[#5A467A]">{card.title}</p>
                <p className="text-2xl font-extrabold text-[#251044] mt-0.5">
                  <AnimatedCounter value={card.value} decimals={card.decimals} suffix={card.suffix || ""} />
                </p>
                <p className="text-[11px] font-bold text-emerald-600 truncate mt-0.5">
                  &uarr; {card.sub}
                </p>
              </div>
            </div>

            <div className="w-16 h-11 shrink-0 hidden sm:block">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={card.spark}>
                  <Area
                    type="monotone"
                    dataKey="v"
                    stroke={card.stroke}
                    strokeWidth={2}
                    fill={card.stroke}
                    fillOpacity={0.14}
                    isAnimationActive={false}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </HoverCard>
        ))}
      </div>

      {/* 3. MIDDLE ROW: FLEET OVERVIEW CURVE + INDIA LIVE TRACKING */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* Left: Fleet Overview */}
        <div className="xl:col-span-6 lavender-card rounded-[28px] p-5 flex flex-col justify-between">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
            <div>
              <h2 className="text-base font-extrabold text-[#251044]">Fleet Overview</h2>
              <p className="text-xs text-[#8470A6]">Live fleet performance at a glance</p>
            </div>
            <div className="bg-[#F5F0FF] p-1 rounded-full border border-[#E9DCFF] flex gap-1">
              {["7D", "30D", "90D"].map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setRange(r)}
                  className={`px-3 py-1 rounded-full text-[11px] font-bold transition ${
                    range === r ? "bg-[#8547E8] text-white shadow-sm" : "text-[#5A467A] hover:text-[#251044]"
                  }`}
                >
                  {r}
                </button>
              ))}
            </div>
          </div>

          <div className="grid sm:grid-cols-12 gap-4 items-center">
            <div className="sm:col-span-8 h-56">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={overviewChartData}>
                  <defs>
                    <linearGradient id="fleetAreaGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#8547E8" stopOpacity={0.35} />
                      <stop offset="100%" stopColor="#F5F0FF" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E9DCFF" vertical={false} />
                  <XAxis dataKey="day" tick={{ fontSize: 11, fill: "#8470A6" }} axisLine={false} tickLine={false} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "#8470A6" }} axisLine={false} tickLine={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#5424A8",
                      border: "none",
                      borderRadius: "12px",
                      color: "#FFFFFF",
                      fontSize: "12px",
                      fontWeight: 700,
                    }}
                    itemStyle={{ color: "#FFFFFF" }}
                  />
                  <Area
                    type="monotone"
                    dataKey="active"
                    name="Active Vehicles"
                    stroke="#8547E8"
                    strokeWidth={3}
                    fill="url(#fleetAreaGrad)"
                    activeDot={{ r: 6, fill: "#5424A8", stroke: "#FFFFFF", strokeWidth: 2 }}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>

            <div className="sm:col-span-4 rounded-2xl overflow-hidden border border-[#E9DCFF] bg-[#F5F0FF] h-52 relative">
              <img
                src="/assets/road-3d-pin.jpg"
                alt="3D Road & GPS Pin"
                className="w-full h-full object-cover"
              />
              <div className="absolute bottom-2 left-2 right-2 glass-card rounded-xl px-2.5 py-1.5 text-center">
                <p className="text-[11px] font-extrabold text-[#251044]">
                  {fk.active_vehicles ?? 0} / {fk.total_vehicles ?? 0} Active
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Right: Live Tracking Map */}
        <div className="xl:col-span-6 lavender-card rounded-[28px] p-5 flex flex-col">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2.5">
              <h2 className="text-base font-extrabold text-[#251044]">Live Tracking</h2>
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-bold">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" /> Live
              </span>
            </div>
            <Link to="/tracking" className="text-xs font-bold text-[#8547E8] hover:underline flex items-center gap-1">
              View All <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div className="relative">
            <IndiaMap vehicles={liveData.vehicles} hubs={liveData.hubs} heightClass="h-[240px]" />
            {activeVehicleHighlight && (
              <div className="hidden sm:flex items-center gap-2.5 glass-card rounded-2xl px-3.5 py-2 absolute bottom-12 right-3 z-[400] shadow-lavender">
                <GlossyIcon3D icon={Truck} tone="violet" />
                <div className="text-xs">
                  <p className="font-extrabold text-[#251044]">
                    {activeVehicleHighlight.vehicle_code}
                  </p>
                  <p className="text-[11px] font-semibold text-[#5A467A]">
                    {activeVehicleHighlight.active_shipment
                      ? `${activeVehicleHighlight.active_shipment.pickup_city} → ${activeVehicleHighlight.active_shipment.delivery_city} (${activeVehicleHighlight.active_shipment.progress_pct}%)`
                      : `${activeVehicleHighlight.city} • ${activeVehicleHighlight.speed_kmph} km/h`}
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 4. BOTTOM ROW: SHIPMENT STATUS + QUICK ACTIONS + SMARTER LOGISTICS DRONE CARD */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Shipment Status Stepper */}
        <div className="lg:col-span-4 lavender-card rounded-[28px] p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-[#251044]">Shipment Status</h3>
              {featuredShipment && (
                <span className="text-[11px] font-bold text-[#8547E8] bg-[#F5F0FF] px-2.5 py-0.5 rounded-full border border-[#E9DCFF]">
                  {featuredShipment.tracking_number}
                </span>
              )}
            </div>
            <p className="text-xs text-[#8470A6] mt-0.5">
              {featuredShipment
                ? `${featuredShipment.pickup_city} → ${featuredShipment.delivery_city}`
                : "Current shipment progress"}
            </p>
          </div>

          <div className="mt-5">
            <div className="flex items-center justify-between relative">
              <div className="absolute left-4 right-4 top-4 h-1 bg-[#E9DCFF] -z-0 rounded-full" />
              <div
                className="absolute left-4 top-4 h-1 bg-gradient-to-r from-[#A879F5] to-[#5424A8] -z-0 rounded-full transition-all duration-500"
                style={{ width: `${(currentStep / 3) * 84}%` }}
              />
              {["Created", "Assigned", "In Transit", "Delivered"].map((label, idx) => {
                const done = idx <= currentStep;
                return (
                  <div key={label} className="relative z-10 flex flex-col items-center">
                    <div
                      className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-extrabold border-2 transition ${
                        done
                          ? "bg-gradient-to-br from-[#A879F5] to-[#5424A8] text-white border-white shadow-lavender"
                          : "bg-white text-[#8470A6] border-[#D5BCFF]"
                      }`}
                    >
                      {idx + 1}
                    </div>
                    <span className={`text-[10px] font-bold mt-1.5 ${done ? "text-[#251044]" : "text-[#8470A6]"}`}>
                      {label}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Quick Actions 4-Tile Grid */}
        <div className="lg:col-span-4 lavender-card rounded-[28px] p-5">
          <h3 className="text-base font-extrabold text-[#251044] mb-3">Quick Actions</h3>
          <div className="grid grid-cols-4 gap-2.5">
            {[
              { label: "Add Shipment", icon: PlusCircle, to: "/shipments" },
              { label: "Track Order", icon: MapPin, to: "/tracking" },
              { label: "View Reports", icon: BarChart3, to: "/reports" },
              { label: "Manage Fleet", icon: Truck, to: "/fleet" },
            ].map((qa) => {
              const Icon = qa.icon;
              return (
                <Link
                  key={qa.label}
                  to={qa.to}
                  className="group p-3 rounded-2xl bg-[#F5F0FF] hover:bg-[#E9DCFF] border border-[#E9DCFF] hover:border-[#A879F5] flex flex-col items-center text-center gap-2 transition"
                >
                  <GlossyIcon3D icon={Icon} tone="soft" />
                  <span className="text-[11px] font-bold text-[#251044] leading-tight">{qa.label}</span>
                </Link>
              );
            })}
          </div>
        </div>

        {/* Smarter Logistics 3D Drone Card */}
        <div className="lg:col-span-4 rounded-[28px] bg-gradient-to-br from-[#A879F5] via-[#8547E8] to-[#5424A8] p-5 text-white shadow-lavender-lg relative overflow-hidden flex flex-col justify-between min-h-[168px]">
          <img
            src="/assets/drone-3d-parcel.jpg"
            alt="3D Delivery Drone"
            className="absolute right-0 top-0 h-full w-[58%] object-cover opacity-90"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#5424A8] via-[#8547E8]/85 to-transparent" />

          <div className="relative z-10 max-w-[65%]">
            <h3 className="text-base font-extrabold leading-snug">
              Smarter Logistics with FleetFlow
            </h3>
            <p className="text-[11px] text-[#E9DCFF] mt-1">
              Innovative. Efficient. AI-Guided.
            </p>
          </div>

          <div className="relative z-10 mt-3">
            <Link
              to="/intelligence"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-white text-[#5424A8] text-xs font-extrabold hover:bg-[#F5F0FF] transition shadow-sm"
            >
              Explore More <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>
      </div>
    </PageTransition>
  );
}
