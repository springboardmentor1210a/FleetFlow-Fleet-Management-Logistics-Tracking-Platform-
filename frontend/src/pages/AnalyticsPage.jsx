import React, { useEffect, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Activity, BarChart3, Clock, Cpu, Package, Play, RefreshCw, Shield, Truck } from "lucide-react";
import apiClient from "../api/client";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { formatDateTime, formatINR } from "../utils/indiaCities";
import StatusBadge from "../components/StatusBadge";
import PageHeader from "../components/PageHeader";
import { AnimatedCounter, HoverCard, PageTransition } from "../components/MotionPrimitives";

const BACKGROUND_JOB_BUTTONS = [
  { key: "ping", label: "Ping Worker" },
  { key: "maintenance_reminders", label: "Maintenance Scan" },
  { key: "delayed_shipments", label: "Delay Monitor" },
  { key: "fuel_analytics", label: "Fuel Analytics" },
  { key: "vehicle_health", label: "Vehicle Health" },
];

export default function AnalyticsPage() {
  const { user } = useAuth();
  const { addToast } = useToast();
  const [activeTab, setActiveTab] = useState("fleet");
  const [fleet, setFleet] = useState(null);
  const [logistics, setLogistics] = useState(null);
  const [admin, setAdmin] = useState(null);
  const [celeryHealth, setCeleryHealth] = useState(null);
  const [runningTaskKey, setRunningTaskKey] = useState("");
  const [lastTaskRun, setLastTaskRun] = useState(null);

  const loadDashboards = () => {
    Promise.all([
      apiClient.get("/analytics/fleet-dashboard"),
      apiClient.get("/analytics/logistics-dashboard"),
      ["Administrator", "Fleet Manager"].includes(user?.role)
        ? apiClient.get("/analytics/admin-dashboard")
        : Promise.resolve({ data: null }),
      apiClient.get("/tasks/worker-health").catch(() => ({ data: null })),
    ]).then(([f, l, a, w]) => {
      setFleet(f.data);
      setLogistics(l.data);
      setAdmin(a.data);
      setCeleryHealth(w.data || a.data?.system_monitoring?.celery || null);
    });
  };

  useEffect(() => {
    loadDashboards();
  }, [user?.role]);

  const handleTriggerJob = async (taskKey) => {
    setRunningTaskKey(taskKey);
    try {
      const res = await apiClient.post(`/tasks/trigger/${taskKey}?sync_fallback=true`);
      if (res.data.queued && res.data.task_id) {
        addToast(`Queued '${taskKey}' via Redis (${res.data.task_id.slice(0, 8)}...)`, "info");
        setLastTaskRun({ key: taskKey, mode: "Celery + Redis", task_id: res.data.task_id, state: "QUEUED" });
        setTimeout(async () => {
          try {
            const st = await apiClient.get(`/tasks/status/${res.data.task_id}`);
            setLastTaskRun({
              key: taskKey,
              mode: "Celery + Redis",
              task_id: res.data.task_id,
              state: st.data.state,
              result: st.data.result,
            });
            loadDashboards();
          } catch {
            // ignore poll error
          }
        }, 1800);
      } else {
        addToast(`Executed '${taskKey}' (${res.data.mode || "completed"})`, "success");
        setLastTaskRun({ key: taskKey, mode: res.data.mode || "in-process", state: "SUCCESS", result: res.data.result });
        loadDashboards();
      }
    } catch (err) {
      addToast(err.response?.data?.detail || `Failed to run task '${taskKey}'.`, "error");
    } finally {
      setRunningTaskKey("");
    }
  };

  const tabs = [
    { id: "fleet", label: "Fleet Dashboard", icon: Truck },
    { id: "logistics", label: "Logistics Dashboard", icon: Package },
    ...(admin ? [{ id: "admin", label: "Admin Dashboard", icon: Shield }] : []),
  ];

  return (
    <PageTransition className="space-y-5">
      <PageHeader
        icon={BarChart3}
        title="Analytics Dashboards"
        subtitle="Dedicated operational views for Fleet Performance, Logistics Delivery, and System Administration"
        actions={
          <div className="bg-white border border-[#E9DCFF] p-1 rounded-full flex flex-wrap gap-1">
            {tabs.map((t) => {
              const Icon = t.icon;
              return (
                <button
                  key={t.id}
                  onClick={() => setActiveTab(t.id)}
                  className={`px-4 py-2 rounded-full text-xs font-bold flex items-center gap-1.5 transition ${
                    activeTab === t.id
                      ? "bg-[#8547E8] text-white shadow-sm"
                      : "text-[#5A467A] hover:bg-[#F5F0FF]"
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" /> {t.label}
                </button>
              );
            })}
          </div>
        }
      />

      {activeTab === "fleet" && fleet && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <HoverCard className="rounded-[22px] p-4">
              <p className="text-xs font-semibold text-[#5A467A]">Active Vehicles</p>
              <p className="text-2xl font-extrabold text-[#251044] mt-1"><AnimatedCounter value={fleet.kpis.active_vehicles} /></p>
            </HoverCard>
            <HoverCard className="rounded-[22px] p-4">
              <p className="text-xs font-semibold text-[#5A467A]">Fleet Utilization</p>
              <p className="text-2xl font-extrabold text-[#8547E8] mt-1"><AnimatedCounter value={fleet.kpis.utilization_pct} decimals={1} suffix="%" /></p>
            </HoverCard>
            <HoverCard className="rounded-[22px] p-4">
              <p className="text-xs font-semibold text-[#5A467A]">Avg Vehicle Health</p>
              <p className="text-2xl font-extrabold text-emerald-600 mt-1"><AnimatedCounter value={fleet.kpis.avg_health_score} decimals={1} suffix="%" /></p>
            </HoverCard>
            <HoverCard className="rounded-[22px] p-4">
              <p className="text-xs font-semibold text-[#5A467A]">Total Fuel Spend</p>
              <p className="text-2xl font-extrabold text-[#251044] mt-1">{formatINR(fleet.kpis.total_fuel_spend_inr)}</p>
            </HoverCard>
          </div>

          <div className="grid lg:grid-cols-2 gap-5">
            <div className="lavender-card rounded-[28px] p-5">
              <h3 className="text-sm font-extrabold text-[#251044] mb-4">Fuel Consumption by Vehicle (Liters)</h3>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={fleet.fuel_by_vehicle}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E9DCFF" />
                    <XAxis dataKey="vehicle" tick={{ fontSize: 11, fill: "#5A467A" }} />
                    <YAxis tick={{ fontSize: 11, fill: "#5A467A" }} />
                    <Tooltip />
                    <Bar dataKey="liters" fill="#8547E8" radius={[10, 10, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="lavender-card rounded-[28px] p-5">
              <h3 className="text-sm font-extrabold text-[#251044] mb-4">Upcoming Maintenance Schedules</h3>
              <div className="space-y-2.5">
                {fleet.upcoming_maintenance.map((m) => (
                  <div key={m.maintenance_code} className="flex items-center justify-between p-3 rounded-2xl bg-[#F5F0FF] border border-[#E9DCFF] text-xs">
                    <div>
                      <p className="font-bold text-[#251044]">{m.maintenance_code} • {m.category}</p>
                      <p className="text-[#8470A6]">Scheduled: {m.scheduled_date}</p>
                    </div>
                    <StatusBadge status={m.status} />
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {activeTab === "logistics" && logistics && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <HoverCard className="rounded-[22px] p-4">
              <p className="text-xs font-semibold text-[#5A467A]">Active Shipments</p>
              <p className="text-2xl font-extrabold text-[#251044] mt-1"><AnimatedCounter value={logistics.kpis.active_shipments} /></p>
            </HoverCard>
            <HoverCard className="rounded-[22px] p-4">
              <p className="text-xs font-semibold text-[#5A467A]">Completion Rate</p>
              <p className="text-2xl font-extrabold text-emerald-600 mt-1"><AnimatedCounter value={logistics.kpis.completion_rate_pct} decimals={1} suffix="%" /></p>
            </HoverCard>
            <HoverCard className="rounded-[22px] p-4">
              <p className="text-xs font-semibold text-[#5A467A]">On-Time ETA</p>
              <p className="text-2xl font-extrabold text-[#8547E8] mt-1"><AnimatedCounter value={logistics.kpis.on_time_eta_pct} decimals={1} suffix="%" /></p>
            </HoverCard>
            <HoverCard className="rounded-[22px] p-4">
              <p className="text-xs font-semibold text-[#5A467A]">Delayed Shipments</p>
              <p className="text-2xl font-extrabold text-rose-600 mt-1"><AnimatedCounter value={logistics.kpis.delayed_shipments} /></p>
            </HoverCard>
          </div>

          <div className="grid lg:grid-cols-2 gap-5">
            <div className="lavender-card rounded-[28px] p-5">
              <h3 className="text-sm font-extrabold text-[#251044] mb-4">Route Strategy Performance</h3>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={logistics.route_performance}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E9DCFF" />
                    <XAxis dataKey="strategy" tick={{ fontSize: 10, fill: "#5A467A" }} />
                    <YAxis tick={{ fontSize: 11, fill: "#5A467A" }} />
                    <Tooltip />
                    <Bar dataKey="on_time_pct" name="On-Time %" fill="#5424A8" radius={[10, 10, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="lavender-card rounded-[28px] p-5">
              <h3 className="text-sm font-extrabold text-[#251044] mb-4">Corridor ETA Monitoring</h3>
              <div className="space-y-2.5 max-h-64 overflow-y-auto">
                {logistics.corridor_eta_list.map((c) => (
                  <div key={c.tracking_number} className="p-3 rounded-2xl bg-[#F5F0FF] border border-[#E9DCFF] flex items-center justify-between text-xs">
                    <div>
                      <p className="font-bold text-[#251044]">{c.tracking_number} • {c.corridor}</p>
                      <p className="text-[#8470A6]">ETA: {formatDateTime(c.eta)} • {c.distance_km} km</p>
                    </div>
                    <StatusBadge status={c.status} />
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {activeTab === "admin" && admin && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <HoverCard className="rounded-[22px] p-4">
              <p className="text-xs font-semibold text-[#5A467A]">Total Drivers</p>
              <p className="text-2xl font-extrabold text-[#251044] mt-1"><AnimatedCounter value={admin.driver_summary.total_drivers} /></p>
            </HoverCard>
            <HoverCard className="rounded-[22px] p-4">
              <p className="text-xs font-semibold text-[#5A467A]">Avg Driver Safety</p>
              <p className="text-2xl font-extrabold text-emerald-600 mt-1"><AnimatedCounter value={admin.driver_summary.avg_safety_score} decimals={1} suffix="/100" /></p>
            </HoverCard>
            <HoverCard className="rounded-[22px] p-4">
              <p className="text-xs font-semibold text-[#5A467A]">Maintenance Spend</p>
              <p className="text-2xl font-extrabold text-[#251044] mt-1">{formatINR(admin.maintenance_summary.total_spend_inr)}</p>
            </HoverCard>
            <HoverCard className="rounded-[22px] p-4">
              <p className="text-xs font-semibold text-[#5A467A]">Unread Alerts</p>
              <p className="text-2xl font-extrabold text-amber-600 mt-1"><AnimatedCounter value={admin.system_monitoring.unread_alerts} /></p>
            </HoverCard>
          </div>

          <div className="grid lg:grid-cols-2 gap-5">
            <div className="lavender-card rounded-[28px] p-5">
              <h3 className="text-sm font-extrabold text-[#251044] mb-4">Top Driver Performance Leaderboard</h3>
              <div className="space-y-2.5">
                {admin.driver_leaderboard.map((d) => (
                  <div key={d.driver_code} className="flex items-center justify-between p-3 rounded-2xl bg-[#F5F0FF] border border-[#E9DCFF] text-xs">
                    <div>
                      <p className="font-bold text-[#251044]">{d.full_name} ({d.driver_code})</p>
                      <p className="text-[#8470A6]">{d.home_city} • {d.total_trips} trips • {d.on_time_rate}% on-time</p>
                    </div>
                    <span className="px-2.5 py-1 rounded-full bg-white border border-[#E9DCFF] font-bold text-[#5424A8]">
                      Safety {d.safety_score}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="lavender-card rounded-[28px] p-5">
              <h3 className="text-sm font-extrabold text-[#251044] mb-4 flex items-center gap-2">
                <Activity className="w-4 h-4 text-[#8547E8]" /> System Infrastructure Monitoring
              </h3>
              <div className="space-y-3 text-xs">
                <div className="p-3.5 rounded-2xl bg-[#F5F0FF] border border-[#E9DCFF] flex justify-between">
                  <span className="font-semibold">Primary Database ({admin.system_monitoring.database.dialect})</span>
                  <StatusBadge status="Available" />
                </div>
                <div className="p-3.5 rounded-2xl bg-[#F5F0FF] border border-[#E9DCFF] flex justify-between">
                  <span className="font-semibold">Cache Layer ({admin.system_monitoring.cache.mode})</span>
                  <StatusBadge status="Active" />
                </div>
                <div className="p-3.5 rounded-2xl bg-[#F5F0FF] border border-[#E9DCFF] flex justify-between">
                  <span className="font-semibold">Telemetry Document Store ({admin.system_monitoring.telemetry_doc_store.mode})</span>
                  <StatusBadge status="Active" />
                </div>
                <div className="p-3.5 rounded-2xl bg-[#F5F0FF] border border-[#E9DCFF] flex justify-between items-center">
                  <span className="font-semibold">
                    Celery &amp; Redis Broker ({celeryHealth?.broker_status || admin.system_monitoring.celery?.broker_status || "unknown"})
                  </span>
                  <StatusBadge
                    status={
                      (celeryHealth?.broker_status || admin.system_monitoring.celery?.broker_status) === "connected"
                        ? "Active"
                        : "Idle"
                    }
                  />
                </div>
                <div className="p-3.5 rounded-2xl bg-[#F5F0FF] border border-[#E9DCFF] flex justify-between items-center">
                  <span className="font-semibold">Active Celery Workers</span>
                  <span className="font-bold text-[#5424A8]">
                    {celeryHealth?.worker_count ?? admin.system_monitoring.celery?.worker_count ?? 0} online
                  </span>
                </div>
                <div className="p-3.5 rounded-2xl bg-[#F5F0FF] border border-[#E9DCFF] flex justify-between">
                  <span className="font-semibold">Active WebSocket Subscribers</span>
                  <span className="font-bold text-[#5424A8]">
                    Tracking: {admin.system_monitoring.websockets.tracking_subscribers} | Alerts: {admin.system_monitoring.websockets.alert_subscribers}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Celery Background Jobs & Beat Scheduler Panel */}
          <div className="lavender-card rounded-[28px] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-extrabold text-[#251044] flex items-center gap-2">
                  <Cpu className="w-4 h-4 text-[#8547E8]" /> Celery Background Jobs &amp; Beat Scheduler
                </h3>
                <p className="text-xs text-[#5A467A] mt-0.5">
                  Periodic Redis-backed workers for maintenance reminders, delay monitoring, fuel analytics &amp; vehicle health checks
                </p>
              </div>
              <button
                type="button"
                onClick={loadDashboards}
                className="btn-lavender-soft px-3.5 py-2 rounded-full text-xs font-bold flex items-center gap-1.5 border border-[#D5BCFF]"
              >
                <RefreshCw className="w-3.5 h-3.5" /> Refresh Status
              </button>
            </div>

            <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
              {(celeryHealth?.scheduled_jobs || admin.system_monitoring.celery?.scheduled_jobs || []).map((job) => (
                <div key={job} className="p-3 rounded-2xl bg-[#F5F0FF] border border-[#E9DCFF] text-xs">
                  <div className="flex items-center gap-1.5 font-bold text-[#5424A8]">
                    <Clock className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{job}</span>
                  </div>
                  <p className="text-[11px] text-[#8470A6] mt-1">Celery Beat Schedule</p>
                </div>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <span className="text-xs font-bold text-[#5A467A] mr-1">Run Task:</span>
              {BACKGROUND_JOB_BUTTONS.map((btn) => (
                <button
                  key={btn.key}
                  type="button"
                  disabled={runningTaskKey === btn.key}
                  onClick={() => handleTriggerJob(btn.key)}
                  className="px-3.5 py-2 rounded-full bg-white hover:bg-[#F5F0FF] border border-[#D5BCFF] text-xs font-bold text-[#5424A8] flex items-center gap-1.5 transition disabled:opacity-50"
                >
                  <Play className="w-3 h-3" /> {runningTaskKey === btn.key ? "Running..." : btn.label}
                </button>
              ))}
            </div>

            {lastTaskRun && (
              <div className="p-3.5 rounded-2xl bg-[#F5F0FF] border border-[#D5BCFF] text-xs space-y-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-[#251044]">
                    Last Run: <code>{lastTaskRun.key}</code> ({lastTaskRun.mode})
                  </span>
                  <StatusBadge status={lastTaskRun.state === "SUCCESS" ? "Completed" : "Active"} />
                </div>
                {lastTaskRun.task_id && (
                  <p className="text-[11px] text-[#5A467A]">Task ID: <code>{lastTaskRun.task_id}</code></p>
                )}
                {lastTaskRun.result && (
                  <p className="text-[11px] text-[#5A467A] break-all">
                    Result: <code>{JSON.stringify(lastTaskRun.result)}</code>
                  </p>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </PageTransition>
  );
}
