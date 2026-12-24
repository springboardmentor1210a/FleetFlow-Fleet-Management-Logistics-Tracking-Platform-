import React, { useEffect, useState } from "react";
import { Activity, LogIn, LogOut, Plus, Search, Users, X } from "lucide-react";
import apiClient from "../api/client";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import StatusBadge from "../components/StatusBadge";
import PageHeader from "../components/PageHeader";
import { AnimatedCounter, HoverCard, PageTransition } from "../components/MotionPrimitives";
import { canManageFleet, formatDateTime, INDIA_CITIES } from "../utils/indiaCities";

export default function DriversPage() {
  const { user } = useAuth();
  const { addToast } = useToast();

  const [drivers, setDrivers] = useState([]);
  const [summary, setSummary] = useState({});
  const [search, setSearch] = useState("");
  const [showAdd, setShowAdd] = useState(false);
  const [activityModal, setActivityModal] = useState(null);

  const [form, setForm] = useState({
    full_name: "",
    phone: "+91 98",
    email: "",
    license_number: "",
    license_type: "HMV",
    license_expiry: "2028-12-31",
    home_city: "Chennai",
    home_state: "Tamil Nadu",
  });

  const loadData = async () => {
    try {
      const q = search ? `?search=${encodeURIComponent(search)}` : "";
      const res = await apiClient.get(`/drivers${q}`);
      setDrivers(res.data.items);
      setSummary(res.data.summary);
    } catch {
      addToast("Failed to load drivers.", "error");
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleCreate = async (e) => {
    e.preventDefault();
    try {
      await apiClient.post("/drivers", form);
      addToast("Driver registered successfully!", "success");
      setShowAdd(false);
      setForm({ ...form, full_name: "", license_number: "", email: "" });
      loadData();
    } catch (err) {
      addToast(err.response?.data?.detail || "Could not register driver.", "error");
    }
  };

  const handleAttendance = async (driver, action) => {
    try {
      await apiClient.post(`/drivers/${driver.id}/attendance`, {
        action,
        city: driver.home_city,
        notes: `Recorded via FleetFlow Web Console`,
      });
      addToast(`${driver.full_name}: ${action.replace("_", " ")} recorded.`, "success");
      loadData();
    } catch {
      addToast("Failed to update attendance.", "error");
    }
  };

  const openActivity = async (driverId) => {
    try {
      const res = await apiClient.get(`/drivers/${driverId}/activity`);
      setActivityModal(res.data);
    } catch {
      addToast("Could not load driver activity.", "error");
    }
  };

  return (
    <PageTransition className="space-y-5">
      <PageHeader
        icon={Users}
        title="Driver Management & Attendance"
        subtitle="Register drivers, verify HMV/LMV licenses, monitor attendance & inspect safety analytics"
        actions={
          canManageFleet(user?.role) && (
            <button onClick={() => setShowAdd(true)} className="btn-violet px-4 py-2.5 rounded-full text-xs font-bold flex items-center gap-1.5">
              <Plus className="w-4 h-4" /> Register Driver
            </button>
          )
        }
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <HoverCard className="rounded-[22px] p-4">
          <p className="text-xs text-[#5A467A] font-semibold">Total Drivers</p>
          <p className="text-2xl font-extrabold text-[#251044] mt-1"><AnimatedCounter value={summary.total_drivers ?? 0} /></p>
        </HoverCard>
        <HoverCard className="rounded-[22px] p-4">
          <p className="text-xs text-[#5A467A] font-semibold">On Active Trips</p>
          <p className="text-2xl font-extrabold text-[#8547E8] mt-1"><AnimatedCounter value={summary.on_trip ?? 0} /></p>
        </HoverCard>
        <HoverCard className="rounded-[22px] p-4">
          <p className="text-xs text-[#5A467A] font-semibold">Checked In</p>
          <p className="text-2xl font-extrabold text-emerald-600 mt-1"><AnimatedCounter value={summary.checked_in ?? 0} /></p>
        </HoverCard>
        <HoverCard className="rounded-[22px] p-4">
          <p className="text-xs text-[#5A467A] font-semibold">Avg Safety Score</p>
          <p className="text-2xl font-extrabold text-[#251044] mt-1"><AnimatedCounter value={summary.avg_safety_score ?? 0} decimals={1} suffix="/100" /></p>
        </HoverCard>
      </div>

      <div className="lavender-card rounded-[22px] p-3.5 flex gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-[#8470A6] absolute left-3.5 top-2.5" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && loadData()}
            placeholder="Search driver name, ID (DRV-IN-...), license, or city..."
            className="w-full pl-9 pr-3 py-2 rounded-xl bg-[#F5F0FF] border border-[#E9DCFF] text-xs outline-none focus:border-[#8547E8]"
          />
        </div>
        <button onClick={loadData} className="btn-lavender-soft px-4 py-2 rounded-xl text-xs font-bold">Search</button>
      </div>

      <div className="lavender-card rounded-[26px] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#F5F0FF] border-b border-[#E9DCFF] text-[#5A467A] uppercase">
              <tr>
                <th className="py-3.5 px-4">Driver</th>
                <th className="py-3.5 px-4">License Details</th>
                <th className="py-3.5 px-4">Assigned Vehicle</th>
                <th className="py-3.5 px-4">Performance</th>
                <th className="py-3.5 px-4">Attendance</th>
                <th className="py-3.5 px-4">Duty Status</th>
                <th className="py-3.5 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F5F0FF]">
              {drivers.map((d) => (
                <tr key={d.id} className="hover:bg-[#F5F0FF]/60 transition">
                  <td className="py-3.5 px-4">
                    <p className="font-extrabold text-[#251044]">{d.full_name}</p>
                    <p className="text-[11px] text-[#8470A6]">{d.driver_code} • {d.home_city}, {d.home_state}</p>
                  </td>
                  <td className="py-3.5 px-4">
                    <p className="font-semibold text-[#251044]">{d.license_number}</p>
                    <p className="text-[11px] text-[#8470A6]">{d.license_type} • Exp {d.license_expiry}</p>
                  </td>
                  <td className="py-3.5 px-4">
                    {d.assigned_vehicle ? (
                      <span className="font-bold text-[#5424A8]">{d.assigned_vehicle.vehicle_code} ({d.assigned_vehicle.registration_number})</span>
                    ) : (
                      <span className="text-[#8470A6] italic">None</span>
                    )}
                  </td>
                  <td className="py-3.5 px-4">
                    <p className="font-bold text-[#251044]">Safety {d.safety_score}/100</p>
                    <p className="text-[11px] text-[#8470A6]">{d.total_trips} trips • {d.on_time_rate}% on-time</p>
                  </td>
                  <td className="py-3.5 px-4"><StatusBadge status={d.attendance_status} /></td>
                  <td className="py-3.5 px-4"><StatusBadge status={d.status} /></td>
                  <td className="py-3.5 px-4 text-right space-x-1.5 whitespace-nowrap">
                    {d.attendance_status !== "Checked In" ? (
                      <button onClick={() => handleAttendance(d, "CHECK_IN")} className="px-2.5 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 font-bold inline-flex items-center gap-1">
                        <LogIn className="w-3.5 h-3.5" /> Check In
                      </button>
                    ) : (
                      <button onClick={() => handleAttendance(d, "CHECK_OUT")} className="px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold inline-flex items-center gap-1">
                        <LogOut className="w-3.5 h-3.5" /> Check Out
                      </button>
                    )}
                    <button onClick={() => openActivity(d.id)} className="px-2.5 py-1.5 rounded-xl bg-[#E9DCFF] hover:bg-[#D5BCFF] text-[#5424A8] font-bold inline-flex items-center gap-1">
                      <Activity className="w-3.5 h-3.5" /> Logs
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {showAdd && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#251044]/40 backdrop-blur-sm">
          <div className="bg-white rounded-[28px] max-w-lg w-full p-6 border border-[#E9DCFF] shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-extrabold text-[#251044]">Register New Driver</h3>
              <button onClick={() => setShowAdd(false)}><X className="w-5 h-5 text-[#8470A6]" /></button>
            </div>
            <form onSubmit={handleCreate} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold block mb-1">Full Name</label>
                  <input required value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} className="w-full p-2.5 rounded-xl border border-[#E9DCFF]" />
                </div>
                <div>
                  <label className="font-bold block mb-1">Phone</label>
                  <input required value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="w-full p-2.5 rounded-xl border border-[#E9DCFF]" />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="font-bold block mb-1">License #</label>
                  <input required value={form.license_number} onChange={(e) => setForm({ ...form, license_number: e.target.value })} placeholder="TN-09-2022..." className="w-full p-2.5 rounded-xl border border-[#E9DCFF]" />
                </div>
                <div>
                  <label className="font-bold block mb-1">Type</label>
                  <select value={form.license_type} onChange={(e) => setForm({ ...form, license_type: e.target.value })} className="w-full p-2.5 rounded-xl border border-[#E9DCFF]">
                    <option>HMV</option>
                    <option>LMV-TR</option>
                    <option>TRANS</option>
                  </select>
                </div>
                <div>
                  <label className="font-bold block mb-1">Expiry</label>
                  <input type="date" required value={form.license_expiry} onChange={(e) => setForm({ ...form, license_expiry: e.target.value })} className="w-full p-2.5 rounded-xl border border-[#E9DCFF]" />
                </div>
              </div>
              <div>
                <label className="font-bold block mb-1">Home Hub (India)</label>
                <select
                  value={form.home_city}
                  onChange={(e) => {
                    const match = INDIA_CITIES.find((c) => c.city === e.target.value);
                    setForm({ ...form, home_city: e.target.value, home_state: match?.state || "Tamil Nadu" });
                  }}
                  className="w-full p-2.5 rounded-xl border border-[#E9DCFF]"
                >
                  {INDIA_CITIES.map((c) => <option key={c.city} value={c.city}>{c.city}, {c.state}</option>)}
                </select>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowAdd(false)} className="px-4 py-2 rounded-xl font-semibold text-[#5A467A]">Cancel</button>
                <button type="submit" className="btn-violet px-5 py-2 rounded-full font-bold">Register Driver</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {activityModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#251044]/40 backdrop-blur-sm">
          <div className="bg-white rounded-[28px] max-w-lg w-full p-6 border border-[#E9DCFF] shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-lg font-extrabold text-[#251044]">{activityModal.driver.full_name} Activity</h3>
                <p className="text-xs text-[#5A467A]">{activityModal.driver.driver_code} • {activityModal.driver.total_distance_km.toLocaleString()} km logged</p>
              </div>
              <button onClick={() => setActivityModal(null)}><X className="w-5 h-5 text-[#8470A6]" /></button>
            </div>
            <div className="space-y-4 max-h-80 overflow-y-auto text-xs">
              <div>
                <p className="font-bold text-[#251044] mb-2">Recent Attendance Logs</p>
                <div className="space-y-2">
                  {activityModal.attendance_logs.map((a) => (
                    <div key={a.id} className="p-2.5 rounded-xl bg-[#F5F0FF] border border-[#E9DCFF] flex justify-between">
                      <span><b>{a.action}</b> • {a.city}</span>
                      <span className="text-[#8470A6]">{formatDateTime(a.recorded_at)}</span>
                    </div>
                  ))}
                </div>
              </div>
              <div>
                <p className="font-bold text-[#251044] mb-2">Recent Trips</p>
                {activityModal.recent_trips.length === 0 ? (
                  <p className="text-[#8470A6]">No trips recorded yet.</p>
                ) : (
                  <div className="space-y-2">
                    {activityModal.recent_trips.map((t) => (
                      <div key={t.id} className="p-2.5 rounded-xl bg-white border border-[#E9DCFF] flex justify-between">
                        <span><b>{t.trip_code}</b> • {t.route} ({t.distance_km} km)</span>
                        <StatusBadge status={t.status} />
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </PageTransition>
  );
}
