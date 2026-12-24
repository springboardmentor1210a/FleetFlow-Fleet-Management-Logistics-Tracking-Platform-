import React, { useEffect, useState } from "react";
import { Fuel, Plus, Search, Truck, UserCheck, X } from "lucide-react";
import apiClient from "../api/client";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import StatusBadge from "../components/StatusBadge";
import PageHeader from "../components/PageHeader";
import { AnimatedCounter, HoverCard, PageTransition } from "../components/MotionPrimitives";
import { canDispatch, canManageFleet, INDIA_CITIES } from "../utils/indiaCities";

export default function FleetPage() {
  const { user } = useAuth();
  const { addToast } = useToast();

  const [vehicles, setVehicles] = useState([]);
  const [summary, setSummary] = useState({});
  const [drivers, setDrivers] = useState([]);
  const [trips, setTrips] = useState([]);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [loading, setLoading] = useState(true);

  const [showAddVehicle, setShowAddVehicle] = useState(false);
  const [assignTarget, setAssignTarget] = useState(null);
  const [selectedDriverId, setSelectedDriverId] = useState("");
  const [showFuelModal, setShowFuelModal] = useState(null);

  const [newVehicle, setNewVehicle] = useState({
    registration_number: "",
    make_model: "Tata Prima 5530.S",
    vehicle_type: "Container Truck",
    capacity_kg: 24000,
    fuel_type: "Diesel",
    fuel_efficiency_kmpl: 5.5,
    current_city: "Chennai",
    odometer_km: 12000,
  });

  const [fuelForm, setFuelForm] = useState({
    liters: 120,
    cost_inr: 11340,
    odometer_km: 85000,
    efficiency_kmpl: 5.4,
    station_city: "Chennai",
  });

  const loadData = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (search) params.set("search", search);
      if (statusFilter) params.set("status", statusFilter);
      const [vRes, dRes, tRes] = await Promise.all([
        apiClient.get(`/fleet/vehicles?${params.toString()}`),
        apiClient.get("/drivers?page_size=50"),
        apiClient.get("/fleet/trips"),
      ]);
      setVehicles(vRes.data.items);
      setSummary(vRes.data.summary);
      setDrivers(dRes.data.items);
      setTrips(tRes.data.items);
    } catch {
      addToast("Failed to load fleet data.", "error");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [statusFilter]);

  const handleRegisterVehicle = async (e) => {
    e.preventDefault();
    try {
      await apiClient.post("/fleet/vehicles", {
        ...newVehicle,
        capacity_kg: Number(newVehicle.capacity_kg),
        fuel_efficiency_kmpl: Number(newVehicle.fuel_efficiency_kmpl),
        odometer_km: Number(newVehicle.odometer_km),
      });
      addToast("Vehicle registered successfully!", "success");
      setShowAddVehicle(false);
      setNewVehicle({ ...newVehicle, registration_number: "" });
      loadData();
    } catch (err) {
      addToast(err.response?.data?.detail || "Could not register vehicle.", "error");
    }
  };

  const handleAssignDriver = async (e) => {
    e.preventDefault();
    try {
      await apiClient.post(`/fleet/vehicles/${assignTarget.id}/assign-driver`, {
        driver_id: selectedDriverId ? Number(selectedDriverId) : null,
      });
      addToast("Driver assignment updated.", "success");
      setAssignTarget(null);
      loadData();
    } catch (err) {
      addToast(err.response?.data?.detail || "Assignment failed.", "error");
    }
  };

  const handleAddFuel = async (e) => {
    e.preventDefault();
    try {
      await apiClient.post("/fleet/fuel-logs", {
        vehicle_id: showFuelModal.id,
        liters: Number(fuelForm.liters),
        cost_inr: Number(fuelForm.cost_inr),
        odometer_km: Number(fuelForm.odometer_km),
        efficiency_kmpl: Number(fuelForm.efficiency_kmpl),
        station_city: fuelForm.station_city,
      });
      addToast(`Fuel log recorded for ${showFuelModal.vehicle_code}`, "success");
      setShowFuelModal(null);
      loadData();
    } catch (err) {
      addToast(err.response?.data?.detail || "Failed to log fuel.", "error");
    }
  };

  return (
    <PageTransition className="space-y-5">
      <PageHeader
        icon={Truck}
        title="Fleet & Trip Management"
        subtitle="Register vehicles, monitor availability, assign Indian drivers, and log fuel refills"
        actions={
          canManageFleet(user?.role) && (
            <button
              onClick={() => setShowAddVehicle(true)}
              className="btn-violet px-4 py-2.5 rounded-full text-xs font-bold flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" /> Register Vehicle
            </button>
          )
        }
      />

      {/* KPI Strip */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <HoverCard className="rounded-[22px] p-4">
          <p className="text-xs font-semibold text-[#5A467A]">Total Fleet</p>
          <p className="text-2xl font-extrabold text-[#251044] mt-1">
            <AnimatedCounter value={summary.total_fleet ?? 0} />
          </p>
        </HoverCard>
        <HoverCard className="rounded-[22px] p-4">
          <p className="text-xs font-semibold text-[#5A467A]">In Transit</p>
          <p className="text-2xl font-extrabold text-[#8547E8] mt-1">
            <AnimatedCounter value={summary.in_transit ?? 0} />
          </p>
        </HoverCard>
        <HoverCard className="rounded-[22px] p-4">
          <p className="text-xs font-semibold text-[#5A467A]">Available</p>
          <p className="text-2xl font-extrabold text-emerald-600 mt-1">
            <AnimatedCounter value={summary.available ?? 0} />
          </p>
        </HoverCard>
        <HoverCard className="rounded-[22px] p-4">
          <p className="text-xs font-semibold text-[#5A467A]">Utilization Rate</p>
          <p className="text-2xl font-extrabold text-[#251044] mt-1">
            <AnimatedCounter value={summary.utilization_rate_pct ?? 0} decimals={1} suffix="%" />
          </p>
        </HoverCard>
      </div>

      {/* Search & Filter Bar */}
      <div className="lavender-card rounded-[22px] p-3.5 flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-[#8470A6] absolute left-3.5 top-2.5" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && loadData()}
            placeholder="Search by vehicle ID, plate (e.g. TN-09), city..."
            className="w-full pl-9 pr-3 py-2 rounded-xl bg-[#F5F0FF] border border-[#E9DCFF] text-xs outline-none focus:border-[#8547E8]"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-2 rounded-xl bg-[#F5F0FF] border border-[#E9DCFF] text-xs font-semibold outline-none text-[#251044]"
        >
          <option value="">All Statuses</option>
          <option value="Available">Available</option>
          <option value="In Transit">In Transit</option>
          <option value="Maintenance">Maintenance</option>
          <option value="Idle">Idle</option>
        </select>
        <button onClick={loadData} className="btn-lavender-soft px-4 py-2 rounded-xl text-xs font-bold">
          Search
        </button>
      </div>

      {/* Vehicles Table */}
      <div className="lavender-card rounded-[26px] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#F5F0FF] border-b border-[#E9DCFF] text-[#5A467A] uppercase tracking-wider">
              <tr>
                <th className="py-3.5 px-4">Vehicle</th>
                <th className="py-3.5 px-4">Type &amp; Fuel</th>
                <th className="py-3.5 px-4">Capacity</th>
                <th className="py-3.5 px-4">Assigned Driver</th>
                <th className="py-3.5 px-4">Location</th>
                <th className="py-3.5 px-4">Health</th>
                <th className="py-3.5 px-4">Status</th>
                <th className="py-3.5 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F5F0FF]">
              {loading ? (
                <tr><td colSpan={8} className="py-8 text-center text-[#8470A6]">Loading vehicles...</td></tr>
              ) : vehicles.length === 0 ? (
                <tr><td colSpan={8} className="py-8 text-center text-[#8470A6]">No vehicles match your filter.</td></tr>
              ) : (
                vehicles.map((v) => (
                  <tr key={v.id} className="hover:bg-[#F5F0FF]/60 transition">
                    <td className="py-3.5 px-4">
                      <p className="font-extrabold text-[#251044]">{v.vehicle_code}</p>
                      <p className="text-[11px] text-[#8470A6]">{v.registration_number} • {v.make_model}</p>
                    </td>
                    <td className="py-3.5 px-4">
                      <p className="font-semibold text-[#251044]">{v.vehicle_type}</p>
                      <p className="text-[11px] text-[#8470A6]">{v.fuel_type} ({v.fuel_efficiency_kmpl} km/L)</p>
                    </td>
                    <td className="py-3.5 px-4 font-semibold">{v.capacity_kg.toLocaleString()} kg</td>
                    <td className="py-3.5 px-4">
                      {v.assigned_driver_name ? (
                        <span className="font-bold text-[#5424A8]">{v.assigned_driver_name}</span>
                      ) : (
                        <span className="text-[#8470A6] italic">Unassigned</span>
                      )}
                    </td>
                    <td className="py-3.5 px-4">{v.current_city}, {v.current_state}</td>
                    <td className="py-3.5 px-4 font-extrabold text-[#251044]">{v.health_score}%</td>
                    <td className="py-3.5 px-4"><StatusBadge status={v.current_status} /></td>
                    <td className="py-3.5 px-4 text-right space-x-1.5 whitespace-nowrap">
                      {canDispatch(user?.role) && (
                        <button
                          onClick={() => {
                            setAssignTarget(v);
                            setSelectedDriverId(v.assigned_driver_id || "");
                          }}
                          className="px-2.5 py-1.5 rounded-xl bg-[#E9DCFF] hover:bg-[#D5BCFF] text-[#5424A8] font-bold inline-flex items-center gap-1 transition"
                        >
                          <UserCheck className="w-3.5 h-3.5" /> Assign
                        </button>
                      )}
                      <button
                        onClick={() => {
                          setShowFuelModal(v);
                          setFuelForm({ ...fuelForm, odometer_km: v.odometer_km + 400, station_city: v.current_city });
                        }}
                        className="px-2.5 py-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-800 font-bold inline-flex items-center gap-1 transition"
                      >
                        <Fuel className="w-3.5 h-3.5" /> Fuel
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Active Trips Strip */}
      <div className="lavender-card rounded-[26px] p-5">
        <h2 className="text-base font-extrabold text-[#251044] mb-3">Active &amp; Scheduled Trips ({trips.length})</h2>
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {trips.map((t) => (
            <div key={t.id} className="p-3.5 rounded-2xl bg-[#F5F0FF] border border-[#E9DCFF] text-xs">
              <div className="flex items-center justify-between">
                <span className="font-extrabold text-[#251044]">{t.trip_code}</span>
                <StatusBadge status={t.status} />
              </div>
              <p className="font-bold text-[#8547E8] mt-1">{t.origin_city} → {t.destination_city}</p>
              <p className="text-[#5A467A] mt-0.5">{t.vehicle_code} • Driver: {t.driver_name}</p>
              <p className="text-[11px] text-[#8470A6] mt-1">{t.route_strategy} • {t.planned_distance_km} km • Traffic: {t.traffic_level}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Modals */}
      {showAddVehicle && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#251044]/40 backdrop-blur-sm">
          <div className="bg-white rounded-[28px] max-w-lg w-full p-6 border border-[#E9DCFF] shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-extrabold text-[#251044]">Register New Vehicle</h3>
              <button onClick={() => setShowAddVehicle(false)}><X className="w-5 h-5 text-[#8470A6]" /></button>
            </div>
            <form onSubmit={handleRegisterVehicle} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold block mb-1">Registration Number</label>
                  <input required value={newVehicle.registration_number} onChange={(e) => setNewVehicle({ ...newVehicle, registration_number: e.target.value })} placeholder="TN-09-AB-1234" className="w-full p-2.5 rounded-xl border border-[#E9DCFF]" />
                </div>
                <div>
                  <label className="font-bold block mb-1">Make / Model</label>
                  <input required value={newVehicle.make_model} onChange={(e) => setNewVehicle({ ...newVehicle, make_model: e.target.value })} className="w-full p-2.5 rounded-xl border border-[#E9DCFF]" />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold block mb-1">Vehicle Type</label>
                  <select value={newVehicle.vehicle_type} onChange={(e) => setNewVehicle({ ...newVehicle, vehicle_type: e.target.value })} className="w-full p-2.5 rounded-xl border border-[#E9DCFF]">
                    <option>Container Truck</option>
                    <option>Heavy Truck</option>
                    <option>Refrigerated Van</option>
                    <option>Light Commercial</option>
                    <option>EV Cargo Van</option>
                  </select>
                </div>
                <div>
                  <label className="font-bold block mb-1">Fuel Type</label>
                  <select value={newVehicle.fuel_type} onChange={(e) => setNewVehicle({ ...newVehicle, fuel_type: e.target.value })} className="w-full p-2.5 rounded-xl border border-[#E9DCFF]">
                    <option>Diesel</option>
                    <option>CNG</option>
                    <option>Electric</option>
                    <option>Hybrid</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="font-bold block mb-1">Capacity (kg)</label>
                  <input type="number" required value={newVehicle.capacity_kg} onChange={(e) => setNewVehicle({ ...newVehicle, capacity_kg: e.target.value })} className="w-full p-2.5 rounded-xl border border-[#E9DCFF]" />
                </div>
                <div>
                  <label className="font-bold block mb-1">Avg km/L</label>
                  <input type="number" step="0.1" required value={newVehicle.fuel_efficiency_kmpl} onChange={(e) => setNewVehicle({ ...newVehicle, fuel_efficiency_kmpl: e.target.value })} className="w-full p-2.5 rounded-xl border border-[#E9DCFF]" />
                </div>
                <div>
                  <label className="font-bold block mb-1">India Base Hub</label>
                  <select value={newVehicle.current_city} onChange={(e) => setNewVehicle({ ...newVehicle, current_city: e.target.value })} className="w-full p-2.5 rounded-xl border border-[#E9DCFF]">
                    {INDIA_CITIES.map((c) => <option key={c.city} value={c.city}>{c.city}</option>)}
                  </select>
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-3">
                <button type="button" onClick={() => setShowAddVehicle(false)} className="px-4 py-2 rounded-xl font-semibold text-[#5A467A] hover:bg-[#F5F0FF]">Cancel</button>
                <button type="submit" className="btn-violet px-5 py-2 rounded-full font-bold">Register Vehicle</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {assignTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#251044]/40 backdrop-blur-sm">
          <div className="bg-white rounded-[28px] max-w-md w-full p-6 border border-[#E9DCFF] shadow-2xl">
            <h3 className="text-lg font-extrabold text-[#251044] mb-3">Assign Driver to {assignTarget.vehicle_code}</h3>
            <form onSubmit={handleAssignDriver} className="space-y-4 text-xs">
              <select value={selectedDriverId} onChange={(e) => setSelectedDriverId(e.target.value)} className="w-full p-3 rounded-xl border border-[#E9DCFF] font-medium">
                <option value="">-- Unassign Driver --</option>
                {drivers.map((d) => (
                  <option key={d.id} value={d.id}>{d.full_name} ({d.driver_code}) — {d.home_city} [{d.status}]</option>
                ))}
              </select>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setAssignTarget(null)} className="px-4 py-2 rounded-xl font-semibold text-[#5A467A]">Cancel</button>
                <button type="submit" className="btn-violet px-5 py-2 rounded-full font-bold">Save Assignment</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showFuelModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#251044]/40 backdrop-blur-sm">
          <div className="bg-white rounded-[28px] max-w-md w-full p-6 border border-[#E9DCFF] shadow-2xl">
            <h3 className="text-lg font-extrabold text-[#251044] mb-3">Record Fuel Refill — {showFuelModal.vehicle_code}</h3>
            <form onSubmit={handleAddFuel} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold block mb-1">Liters / Units</label>
                  <input type="number" step="0.1" required value={fuelForm.liters} onChange={(e) => setFuelForm({ ...fuelForm, liters: e.target.value })} className="w-full p-2.5 rounded-xl border border-[#E9DCFF]" />
                </div>
                <div>
                  <label className="font-bold block mb-1">Total Cost (₹ INR)</label>
                  <input type="number" required value={fuelForm.cost_inr} onChange={(e) => setFuelForm({ ...fuelForm, cost_inr: e.target.value })} className="w-full p-2.5 rounded-xl border border-[#E9DCFF]" />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold block mb-1">Odometer (km)</label>
                  <input type="number" required value={fuelForm.odometer_km} onChange={(e) => setFuelForm({ ...fuelForm, odometer_km: e.target.value })} className="w-full p-2.5 rounded-xl border border-[#E9DCFF]" />
                </div>
                <div>
                  <label className="font-bold block mb-1">Station City</label>
                  <select value={fuelForm.station_city} onChange={(e) => setFuelForm({ ...fuelForm, station_city: e.target.value })} className="w-full p-2.5 rounded-xl border border-[#E9DCFF]">
                    {INDIA_CITIES.map((c) => <option key={c.city} value={c.city}>{c.city}</option>)}
                  </select>
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowFuelModal(null)} className="px-4 py-2 rounded-xl font-semibold text-[#5A467A]">Cancel</button>
                <button type="submit" className="btn-violet px-5 py-2 rounded-full font-bold">Save Fuel Log</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </PageTransition>
  );
}
