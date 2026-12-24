import React, { useEffect, useState } from "react";
import { BellRing, CheckCircle2, Plus, Wrench, X } from "lucide-react";
import apiClient from "../api/client";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import StatusBadge from "../components/StatusBadge";
import PageHeader from "../components/PageHeader";
import { AnimatedCounter, HoverCard, PageTransition } from "../components/MotionPrimitives";
import { canDispatch, formatINR } from "../utils/indiaCities";

const CATEGORIES = ["Oil Change", "Tire Replacement", "Engine Service", "Brake Service", "General Inspection"];

export default function MaintenancePage() {
  const { user } = useAuth();
  const { addToast } = useToast();

  const [records, setRecords] = useState([]);
  const [summary, setSummary] = useState({});
  const [healthReports, setHealthReports] = useState([]);
  const [vehicles, setVehicles] = useState([]);
  const [categoryFilter, setCategoryFilter] = useState("");
  const [tab, setTab] = useState("tickets");
  const [showCreate, setShowCreate] = useState(false);

  const [form, setForm] = useState({
    vehicle_id: "",
    category: "Oil Change",
    severity: "Routine",
    scheduled_date: new Date().toISOString().slice(0, 10),
    cost_inr: 4500,
    service_center: "FleetFlow Hub Service Bay, Chennai",
    technician_notes: "",
  });

  const loadData = async () => {
    try {
      const params = categoryFilter ? `?category=${encodeURIComponent(categoryFilter)}` : "";
      const [mRes, hRes, vRes] = await Promise.all([
        apiClient.get(`/maintenance${params}`),
        apiClient.get("/maintenance/health-reports"),
        apiClient.get("/fleet/vehicles?page_size=50"),
      ]);
      setRecords(mRes.data.items);
      setSummary(mRes.data.summary);
      setHealthReports(hRes.data.items);
      setVehicles(vRes.data.items);
      if (!form.vehicle_id && vRes.data.items[0]) {
        setForm((f) => ({ ...f, vehicle_id: vRes.data.items[0].id }));
      }
    } catch {
      addToast("Failed to load maintenance data.", "error");
    }
  };

  useEffect(() => {
    loadData();
  }, [categoryFilter]);

  const handleSchedule = async (e) => {
    e.preventDefault();
    try {
      await apiClient.post("/maintenance", {
        ...form,
        vehicle_id: Number(form.vehicle_id),
        cost_inr: Number(form.cost_inr),
      });
      addToast("Maintenance ticket scheduled!", "success");
      setShowCreate(false);
      loadData();
    } catch (err) {
      addToast(err.response?.data?.detail || "Scheduling failed.", "error");
    }
  };

  const handleComplete = async (id) => {
    try {
      await apiClient.patch(`/maintenance/${id}`, { status: "Completed", inspection_passed: true });
      addToast("Maintenance marked Completed & vehicle health restored.", "success");
      loadData();
    } catch {
      addToast("Could not update maintenance status.", "error");
    }
  };

  const handleScanReminders = async () => {
    try {
      const res = await apiClient.post("/maintenance/scan-reminders");
      if (res.data.queued) {
        addToast(`Maintenance reminder scan queued via Celery (${res.data.task_id?.slice(0, 8)}...).`, "info");
      } else {
        addToast(`Reminder scan completed (${res.data.alerts_generated ?? 0} alert(s) triggered).`, "info");
      }
    } catch {
      addToast("Reminder scan requires Manager/Admin role.", "warning");
    }
  };

  return (
    <PageTransition className="space-y-5">
      <PageHeader
        icon={Wrench}
        title="Vehicle Maintenance & Inspections"
        subtitle="Schedule services, track inspection health reports & automate maintenance reminders"
        actions={
          <>
            {["Administrator", "Fleet Manager"].includes(user?.role) && (
              <button onClick={handleScanReminders} className="btn-lavender-soft px-4 py-2.5 rounded-full text-xs font-bold flex items-center gap-1.5 border border-[#D5BCFF]">
                <BellRing className="w-4 h-4" /> Scan Reminders
              </button>
            )}
            {canDispatch(user?.role) && (
              <button onClick={() => setShowCreate(true)} className="btn-violet px-4 py-2.5 rounded-full text-xs font-bold flex items-center gap-1.5">
                <Plus className="w-4 h-4" /> Schedule Service
              </button>
            )}
          </>
        }
      />

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <HoverCard className="rounded-[22px] p-4">
          <p className="text-xs text-[#5A467A] font-semibold">Scheduled</p>
          <p className="text-2xl font-extrabold text-[#251044] mt-1"><AnimatedCounter value={summary.scheduled ?? 0} /></p>
        </HoverCard>
        <HoverCard className="rounded-[22px] p-4">
          <p className="text-xs text-[#5A467A] font-semibold">Overdue</p>
          <p className="text-2xl font-extrabold text-rose-600 mt-1"><AnimatedCounter value={summary.overdue ?? 0} /></p>
        </HoverCard>
        <HoverCard className="rounded-[22px] p-4">
          <p className="text-xs text-[#5A467A] font-semibold">Completed</p>
          <p className="text-2xl font-extrabold text-emerald-600 mt-1"><AnimatedCounter value={summary.completed ?? 0} /></p>
        </HoverCard>
        <HoverCard className="rounded-[22px] p-4">
          <p className="text-xs text-[#5A467A] font-semibold">Total Service Spend</p>
          <p className="text-2xl font-extrabold text-[#251044] mt-1">{formatINR(summary.total_cost_inr)}</p>
        </HoverCard>
      </div>

      {/* Tabs + Category Filter */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="bg-white/90 border border-[#E9DCFF] p-1 rounded-full flex gap-1 shadow-sm">
          <button onClick={() => setTab("tickets")} className={`px-4 py-2 rounded-full text-xs font-bold transition ${tab === "tickets" ? "bg-[#8547E8] text-white" : "text-[#5A467A]"}`}>
            Service Schedule &amp; History
          </button>
          <button onClick={() => setTab("health")} className={`px-4 py-2 rounded-full text-xs font-bold transition ${tab === "health" ? "bg-[#8547E8] text-white" : "text-[#5A467A]"}`}>
            Vehicle Health Reports
          </button>
        </div>

        {tab === "tickets" && (
          <select value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)} className="px-4 py-2 rounded-full bg-white border border-[#E9DCFF] text-xs font-bold text-[#251044]">
            <option value="">All Categories</option>
            {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        )}
      </div>

      {tab === "tickets" ? (
        <div className="lavender-card rounded-[26px] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F5F0FF] border-b border-[#E9DCFF] text-[#5A467A] uppercase">
                <tr>
                  <th className="py-3.5 px-4">Ticket</th>
                  <th className="py-3.5 px-4">Vehicle</th>
                  <th className="py-3.5 px-4">Category &amp; Severity</th>
                  <th className="py-3.5 px-4">Scheduled Date</th>
                  <th className="py-3.5 px-4">Service Center</th>
                  <th className="py-3.5 px-4">Cost</th>
                  <th className="py-3.5 px-4">Status</th>
                  <th className="py-3.5 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F5F0FF]">
                {records.map((r) => (
                  <tr key={r.id} className="hover:bg-[#F5F0FF]/60 transition">
                    <td className="py-3.5 px-4 font-extrabold text-[#251044]">{r.maintenance_code}</td>
                    <td className="py-3.5 px-4">
                      <p className="font-bold text-[#251044]">{r.vehicle_code}</p>
                      <p className="text-[11px] text-[#8470A6]">{r.registration_number}</p>
                    </td>
                    <td className="py-3.5 px-4">
                      <p className="font-semibold text-[#251044]">{r.category}</p>
                      <p className="text-[11px] text-[#8470A6]">{r.severity}</p>
                    </td>
                    <td className="py-3.5 px-4">{r.scheduled_date}</td>
                    <td className="py-3.5 px-4 max-w-[200px] truncate">{r.service_center}</td>
                    <td className="py-3.5 px-4 font-bold">{formatINR(r.cost_inr)}</td>
                    <td className="py-3.5 px-4"><StatusBadge status={r.status} /></td>
                    <td className="py-3.5 px-4 text-right">
                      {r.status !== "Completed" && ["Administrator", "Fleet Manager"].includes(user?.role) && (
                        <button
                          onClick={() => handleComplete(r.id)}
                          className="px-3 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 font-bold inline-flex items-center gap-1"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" /> Complete
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {healthReports.map((h) => (
            <HoverCard key={h.vehicle_id} className="rounded-[26px] p-5">
              <div className="flex items-center justify-between mb-2">
                <span className="font-extrabold text-[#251044] text-sm">{h.vehicle_code}</span>
                <StatusBadge status={h.condition === "Optimal" ? "Healthy" : h.condition === "Watch" ? "Recommended" : "Critical"} />
              </div>
              <p className="text-xs text-[#5A467A]">{h.registration_number} • {h.vehicle_type}</p>
              <div className="mt-3">
                <div className="flex justify-between text-xs font-bold mb-1">
                  <span>Composite Health</span>
                  <span>{h.health_score}/100</span>
                </div>
                <div className="w-full h-2 bg-[#E9DCFF] rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full ${h.health_score >= 85 ? "bg-emerald-500" : h.health_score >= 75 ? "bg-amber-500" : "bg-rose-500"}`}
                    style={{ width: `${h.health_score}%` }}
                  />
                </div>
              </div>
              <p className="text-[11px] text-[#8470A6] mt-3">
                Odometer: {h.odometer_km.toLocaleString()} km • Since last service: {h.km_since_service.toLocaleString()} km
              </p>
            </HoverCard>
          ))}
        </div>
      )}

      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#251044]/40 backdrop-blur-sm">
          <div className="bg-white rounded-[28px] max-w-lg w-full p-6 border border-[#E9DCFF] shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-extrabold text-[#251044]">Schedule Vehicle Maintenance</h3>
              <button onClick={() => setShowCreate(false)}><X className="w-5 h-5 text-[#8470A6]" /></button>
            </div>
            <form onSubmit={handleSchedule} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold block mb-1">Vehicle</label>
                  <select value={form.vehicle_id} onChange={(e) => setForm({ ...form, vehicle_id: e.target.value })} className="w-full p-2.5 rounded-xl border border-[#E9DCFF]">
                    {vehicles.map((v) => <option key={v.id} value={v.id}>{v.vehicle_code} ({v.registration_number})</option>)}
                  </select>
                </div>
                <div>
                  <label className="font-bold block mb-1">Category</label>
                  <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} className="w-full p-2.5 rounded-xl border border-[#E9DCFF]">
                    {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="font-bold block mb-1">Severity</label>
                  <select value={form.severity} onChange={(e) => setForm({ ...form, severity: e.target.value })} className="w-full p-2.5 rounded-xl border border-[#E9DCFF]">
                    <option>Routine</option>
                    <option>Recommended</option>
                    <option>Urgent</option>
                    <option>Critical</option>
                  </select>
                </div>
                <div>
                  <label className="font-bold block mb-1">Scheduled Date</label>
                  <input type="date" required value={form.scheduled_date} onChange={(e) => setForm({ ...form, scheduled_date: e.target.value })} className="w-full p-2.5 rounded-xl border border-[#E9DCFF]" />
                </div>
                <div>
                  <label className="font-bold block mb-1">Est. Cost (₹)</label>
                  <input type="number" required value={form.cost_inr} onChange={(e) => setForm({ ...form, cost_inr: e.target.value })} className="w-full p-2.5 rounded-xl border border-[#E9DCFF]" />
                </div>
              </div>
              <div>
                <label className="font-bold block mb-1">Service Center</label>
                <input required value={form.service_center} onChange={(e) => setForm({ ...form, service_center: e.target.value })} className="w-full p-2.5 rounded-xl border border-[#E9DCFF]" />
              </div>
              <div>
                <label className="font-bold block mb-1">Technician Notes</label>
                <textarea rows={2} value={form.technician_notes} onChange={(e) => setForm({ ...form, technician_notes: e.target.value })} className="w-full p-2.5 rounded-xl border border-[#E9DCFF]" />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowCreate(false)} className="px-4 py-2 rounded-xl font-semibold text-[#5A467A]">Cancel</button>
                <button type="submit" className="btn-violet px-5 py-2 rounded-full font-bold">Schedule Ticket</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </PageTransition>
  );
}
