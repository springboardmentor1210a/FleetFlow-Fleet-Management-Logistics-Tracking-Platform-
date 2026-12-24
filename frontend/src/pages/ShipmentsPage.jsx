import React, { useEffect, useState } from "react";
import { Clock, Eye, Package, Plus, Search, Truck, X } from "lucide-react";
import apiClient from "../api/client";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import StatusBadge from "../components/StatusBadge";
import PageHeader from "../components/PageHeader";
import { PageTransition } from "../components/MotionPrimitives";
import { canDispatch, formatDateTime, formatINR, INDIA_CITIES } from "../utils/indiaCities";

const STATUS_OPTIONS = ["Created", "Assigned", "In Transit", "Delayed", "Delivered", "Cancelled"];

export default function ShipmentsPage() {
  const { user } = useAuth();
  const { addToast } = useToast();

  const [shipments, setShipments] = useState([]);
  const [summary, setSummary] = useState({});
  const [vehicles, setVehicles] = useState([]);
  const [drivers, setDrivers] = useState([]);
  const [statusFilter, setStatusFilter] = useState("");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);

  const [showCreate, setShowCreate] = useState(false);
  const [detailShipment, setDetailShipment] = useState(null);
  const [assignShipment, setAssignShipment] = useState(null);
  const [assignForm, setAssignForm] = useState({ vehicle_id: "", driver_id: "" });
  const [statusModal, setStatusModal] = useState(null);
  const [statusUpdateForm, setStatusUpdateForm] = useState({ status: "In Transit", location_city: "Chennai", notes: "" });

  const [createForm, setCreateForm] = useState({
    customer_name: "",
    cargo_description: "",
    weight_kg: 4500,
    priority: "Express",
    pickup_city: "Chennai",
    delivery_city: "Bengaluru",
    route_strategy: "Fastest Route",
  });

  const loadData = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (statusFilter) params.set("status", statusFilter);
      if (search) params.set("search", search);
      const [sRes, vRes, dRes] = await Promise.all([
        apiClient.get(`/shipments?${params.toString()}`),
        apiClient.get("/fleet/vehicles?page_size=50"),
        apiClient.get("/drivers?page_size=50"),
      ]);
      setShipments(sRes.data.items);
      setSummary(sRes.data.summary);
      setVehicles(vRes.data.items);
      setDrivers(dRes.data.items);
    } catch {
      addToast("Failed to load shipments.", "error");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [statusFilter]);

  const handleCreate = async (e) => {
    e.preventDefault();
    try {
      const res = await apiClient.post("/shipments", {
        ...createForm,
        weight_kg: Number(createForm.weight_kg),
      });
      addToast(`Shipment ${res.data.tracking_number} created!`, "success");
      setShowCreate(false);
      setCreateForm({ ...createForm, customer_name: "", cargo_description: "" });
      loadData();
    } catch (err) {
      addToast(err.response?.data?.detail || "Could not create shipment.", "error");
    }
  };

  const handleAssign = async (e) => {
    e.preventDefault();
    try {
      await apiClient.post(`/shipments/${assignShipment.id}/assign`, {
        vehicle_id: Number(assignForm.vehicle_id),
        driver_id: Number(assignForm.driver_id),
      });
      addToast(`Vehicle & Driver assigned to ${assignShipment.tracking_number}`, "success");
      setAssignShipment(null);
      loadData();
    } catch (err) {
      addToast(err.response?.data?.detail || "Assignment failed.", "error");
    }
  };

  const handleStatusUpdate = async (e) => {
    e.preventDefault();
    try {
      await apiClient.patch(`/shipments/${statusModal.id}/status`, statusUpdateForm);
      addToast(`${statusModal.tracking_number} updated to ${statusUpdateForm.status}`, "success");
      setStatusModal(null);
      loadData();
    } catch (err) {
      addToast(err.response?.data?.detail || "Status update failed.", "error");
    }
  };

  return (
    <PageTransition className="space-y-5">
      <PageHeader
        icon={Package}
        title="Shipment Tracking & Dispatch"
        subtitle="Track deliveries across Indian hubs, update statuses, monitor ETAs & inspect timelines"
        actions={
          canDispatch(user?.role) && (
            <button onClick={() => setShowCreate(true)} className="btn-violet px-4 py-2.5 rounded-full text-xs font-bold flex items-center gap-1.5">
              <Plus className="w-4 h-4" /> Create Shipment
            </button>
          )
        }
      />

      {/* Status Filter Pills */}
      <div className="flex flex-wrap gap-2">
        <button
          onClick={() => setStatusFilter("")}
          className={`px-3.5 py-1.5 rounded-full text-xs font-bold border transition ${
            statusFilter === "" ? "bg-[#8547E8] text-white border-[#8547E8] shadow-sm" : "bg-white text-[#5A467A] border-[#E9DCFF] hover:bg-[#F5F0FF]"
          }`}
        >
          All ({Object.values(summary).reduce((a, b) => a + b, 0)})
        </button>
        {STATUS_OPTIONS.map((st) => (
          <button
            key={st}
            onClick={() => setStatusFilter(st)}
            className={`px-3.5 py-1.5 rounded-full text-xs font-bold border transition ${
              statusFilter === st ? "bg-[#8547E8] text-white border-[#8547E8] shadow-sm" : "bg-white text-[#5A467A] border-[#E9DCFF] hover:bg-[#F5F0FF]"
            }`}
          >
            {st} ({summary[st] ?? 0})
          </button>
        ))}
      </div>

      {/* Search */}
      <div className="lavender-card rounded-[22px] p-3.5 flex gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-[#8470A6] absolute left-3.5 top-2.5" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && loadData()}
            placeholder="Search tracking # (FF-IN-...), customer, cargo, or city..."
            className="w-full pl-9 pr-3 py-2 rounded-xl bg-[#F5F0FF] border border-[#E9DCFF] text-xs outline-none focus:border-[#8547E8]"
          />
        </div>
        <button onClick={loadData} className="btn-lavender-soft px-4 py-2 rounded-xl text-xs font-bold">
          Search
        </button>
      </div>

      {/* Shipments Table */}
      <div className="lavender-card rounded-[26px] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#F5F0FF] border-b border-[#E9DCFF] text-[#5A467A] uppercase">
              <tr>
                <th className="py-3.5 px-4">Tracking #</th>
                <th className="py-3.5 px-4">Corridor</th>
                <th className="py-3.5 px-4">Cargo &amp; Customer</th>
                <th className="py-3.5 px-4">Progress</th>
                <th className="py-3.5 px-4">ETA &amp; Cost</th>
                <th className="py-3.5 px-4">Status</th>
                <th className="py-3.5 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F5F0FF]">
              {loading ? (
                <tr><td colSpan={7} className="py-8 text-center text-[#8470A6]">Loading shipments...</td></tr>
              ) : shipments.length === 0 ? (
                <tr><td colSpan={7} className="py-8 text-center text-[#8470A6]">No shipments found.</td></tr>
              ) : (
                shipments.map((s) => (
                  <tr key={s.id} className="hover:bg-[#F5F0FF]/60 transition">
                    <td className="py-3.5 px-4">
                      <p className="font-extrabold text-[#251044]">{s.tracking_number}</p>
                      <span className="text-[10px] px-2 py-0.5 rounded-full bg-[#E9DCFF] text-[#5424A8] font-bold">{s.priority}</span>
                    </td>
                    <td className="py-3.5 px-4">
                      <p className="font-bold text-[#251044]">{s.pickup_city} → {s.delivery_city}</p>
                      <p className="text-[11px] text-[#8470A6]">{s.distance_km} km • {s.route_strategy}</p>
                    </td>
                    <td className="py-3.5 px-4">
                      <p className="font-semibold text-[#251044]">{s.customer_name}</p>
                      <p className="text-[11px] text-[#8470A6] truncate max-w-[190px]">{s.cargo_description} ({s.weight_kg} kg)</p>
                    </td>
                    <td className="py-3.5 px-4 min-w-[130px]">
                      <div className="flex justify-between text-[11px] font-bold mb-1">
                        <span>{s.vehicle_code || "Unassigned"}</span>
                        <span>{s.progress_pct}%</span>
                      </div>
                      <div className="w-full h-1.5 bg-[#E9DCFF] rounded-full overflow-hidden">
                        <div className="h-full bg-gradient-to-r from-[#A879F5] to-[#5424A8] rounded-full" style={{ width: `${s.progress_pct}%` }} />
                      </div>
                    </td>
                    <td className="py-3.5 px-4">
                      <p className="font-semibold text-[#251044]">{formatDateTime(s.eta)}</p>
                      <p className="text-[11px] text-[#8470A6]">{formatINR(s.estimated_cost_inr)}</p>
                    </td>
                    <td className="py-3.5 px-4"><StatusBadge status={s.status} /></td>
                    <td className="py-3.5 px-4 text-right space-x-1.5 whitespace-nowrap">
                      <button
                        onClick={() => setDetailShipment(s)}
                        className="px-2.5 py-1.5 rounded-xl bg-[#F5F0FF] hover:bg-[#E9DCFF] text-[#251044] font-bold inline-flex items-center gap-1"
                      >
                        <Eye className="w-3.5 h-3.5" /> Timeline
                      </button>
                      {canDispatch(user?.role) && !s.vehicle_id && (
                        <button
                          onClick={() => {
                            setAssignShipment(s);
                            setAssignForm({
                              vehicle_id: vehicles[0]?.id || "",
                              driver_id: drivers[0]?.id || "",
                            });
                          }}
                          className="px-2.5 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-bold inline-flex items-center gap-1"
                        >
                          <Truck className="w-3.5 h-3.5" /> Assign
                        </button>
                      )}
                      <button
                        onClick={() => {
                          setStatusModal(s);
                          setStatusUpdateForm({ status: s.status, location_city: s.pickup_city, notes: "" });
                        }}
                        className="px-2.5 py-1.5 rounded-xl bg-[#E9DCFF] hover:bg-[#D5BCFF] text-[#5424A8] font-bold"
                      >
                        Update
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create Shipment Modal */}
      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#251044]/40 backdrop-blur-sm">
          <div className="bg-white rounded-[28px] max-w-lg w-full p-6 border border-[#E9DCFF] shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-extrabold text-[#251044]">Create India Shipment</h3>
              <button onClick={() => setShowCreate(false)}><X className="w-5 h-5 text-[#8470A6]" /></button>
            </div>
            <form onSubmit={handleCreate} className="space-y-3 text-xs">
              <div>
                <label className="font-bold block mb-1">Customer / Enterprise Name</label>
                <input required value={createForm.customer_name} onChange={(e) => setCreateForm({ ...createForm, customer_name: e.target.value })} placeholder="TVS Supply Chain Solutions" className="w-full p-2.5 rounded-xl border border-[#E9DCFF]" />
              </div>
              <div>
                <label className="font-bold block mb-1">Cargo Description</label>
                <input required value={createForm.cargo_description} onChange={(e) => setCreateForm({ ...createForm, cargo_description: e.target.value })} placeholder="EV Battery Packs (12 Pallets)" className="w-full p-2.5 rounded-xl border border-[#E9DCFF]" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold block mb-1">Pickup City (India)</label>
                  <select value={createForm.pickup_city} onChange={(e) => setCreateForm({ ...createForm, pickup_city: e.target.value })} className="w-full p-2.5 rounded-xl border border-[#E9DCFF]">
                    {INDIA_CITIES.map((c) => <option key={c.city} value={c.city}>{c.city} ({c.state})</option>)}
                  </select>
                </div>
                <div>
                  <label className="font-bold block mb-1">Delivery City (India)</label>
                  <select value={createForm.delivery_city} onChange={(e) => setCreateForm({ ...createForm, delivery_city: e.target.value })} className="w-full p-2.5 rounded-xl border border-[#E9DCFF]">
                    {INDIA_CITIES.map((c) => <option key={c.city} value={c.city}>{c.city} ({c.state})</option>)}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="font-bold block mb-1">Weight (kg)</label>
                  <input type="number" required value={createForm.weight_kg} onChange={(e) => setCreateForm({ ...createForm, weight_kg: e.target.value })} className="w-full p-2.5 rounded-xl border border-[#E9DCFF]" />
                </div>
                <div>
                  <label className="font-bold block mb-1">Priority</label>
                  <select value={createForm.priority} onChange={(e) => setCreateForm({ ...createForm, priority: e.target.value })} className="w-full p-2.5 rounded-xl border border-[#E9DCFF]">
                    <option>Standard</option>
                    <option>Express</option>
                    <option>Critical</option>
                  </select>
                </div>
                <div>
                  <label className="font-bold block mb-1">Route Strategy</label>
                  <select value={createForm.route_strategy} onChange={(e) => setCreateForm({ ...createForm, route_strategy: e.target.value })} className="w-full p-2.5 rounded-xl border border-[#E9DCFF]">
                    <option>Fastest Route</option>
                    <option>Shortest Route</option>
                    <option>Traffic Avoidance</option>
                    <option>Fuel-Efficient Route</option>
                  </select>
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-3">
                <button type="button" onClick={() => setShowCreate(false)} className="px-4 py-2 rounded-xl font-semibold text-[#5A467A]">Cancel</button>
                <button type="submit" className="btn-violet px-5 py-2 rounded-full font-bold">Book Shipment</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Assign Vehicle & Driver Modal */}
      {assignShipment && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#251044]/40 backdrop-blur-sm">
          <div className="bg-white rounded-[28px] max-w-md w-full p-6 border border-[#E9DCFF] shadow-2xl">
            <h3 className="text-lg font-extrabold text-[#251044] mb-3">Assign Dispatch — {assignShipment.tracking_number}</h3>
            <form onSubmit={handleAssign} className="space-y-3 text-xs">
              <div>
                <label className="font-bold block mb-1">Vehicle</label>
                <select value={assignForm.vehicle_id} onChange={(e) => setAssignForm({ ...assignForm, vehicle_id: e.target.value })} className="w-full p-2.5 rounded-xl border border-[#E9DCFF]">
                  {vehicles.map((v) => <option key={v.id} value={v.id}>{v.vehicle_code} ({v.current_city} • {v.current_status})</option>)}
                </select>
              </div>
              <div>
                <label className="font-bold block mb-1">Driver</label>
                <select value={assignForm.driver_id} onChange={(e) => setAssignForm({ ...assignForm, driver_id: e.target.value })} className="w-full p-2.5 rounded-xl border border-[#E9DCFF]">
                  {drivers.map((d) => <option key={d.id} value={d.id}>{d.full_name} ({d.home_city} • {d.status})</option>)}
                </select>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setAssignShipment(null)} className="px-4 py-2 rounded-xl font-semibold text-[#5A467A]">Cancel</button>
                <button type="submit" className="btn-violet px-5 py-2 rounded-full font-bold">Confirm Dispatch</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Status Update Modal */}
      {statusModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#251044]/40 backdrop-blur-sm">
          <div className="bg-white rounded-[28px] max-w-md w-full p-6 border border-[#E9DCFF] shadow-2xl">
            <h3 className="text-lg font-extrabold text-[#251044] mb-3">Update Status — {statusModal.tracking_number}</h3>
            <form onSubmit={handleStatusUpdate} className="space-y-3 text-xs">
              <div>
                <label className="font-bold block mb-1">New Status</label>
                <select value={statusUpdateForm.status} onChange={(e) => setStatusUpdateForm({ ...statusUpdateForm, status: e.target.value })} className="w-full p-2.5 rounded-xl border border-[#E9DCFF]">
                  {STATUS_OPTIONS.map((st) => <option key={st} value={st}>{st}</option>)}
                </select>
              </div>
              <div>
                <label className="font-bold block mb-1">Checkpoint City</label>
                <select value={statusUpdateForm.location_city} onChange={(e) => setStatusUpdateForm({ ...statusUpdateForm, location_city: e.target.value })} className="w-full p-2.5 rounded-xl border border-[#E9DCFF]">
                  {INDIA_CITIES.map((c) => <option key={c.city} value={c.city}>{c.city}</option>)}
                </select>
              </div>
              <div>
                <label className="font-bold block mb-1">Notes / Delay Reason</label>
                <input value={statusUpdateForm.notes} onChange={(e) => setStatusUpdateForm({ ...statusUpdateForm, notes: e.target.value })} placeholder="Arrived at highway hub..." className="w-full p-2.5 rounded-xl border border-[#E9DCFF]" />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setStatusModal(null)} className="px-4 py-2 rounded-xl font-semibold text-[#5A467A]">Cancel</button>
                <button type="submit" className="btn-violet px-5 py-2 rounded-full font-bold">Save Status</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Timeline History Modal */}
      {detailShipment && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#251044]/40 backdrop-blur-sm">
          <div className="bg-white rounded-[28px] max-w-lg w-full p-6 border border-[#E9DCFF] shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-lg font-extrabold text-[#251044]">{detailShipment.tracking_number} Timeline</h3>
                <p className="text-xs text-[#5A467A]">{detailShipment.pickup_city} → {detailShipment.delivery_city}</p>
              </div>
              <button onClick={() => setDetailShipment(null)}><X className="w-5 h-5 text-[#8470A6]" /></button>
            </div>
            <div className="space-y-3 max-h-80 overflow-y-auto">
              {(detailShipment.events || []).map((ev) => (
                <div key={ev.id} className="p-3 rounded-2xl bg-[#F5F0FF] border border-[#E9DCFF] flex items-start gap-3 text-xs">
                  <Clock className="w-4 h-4 text-[#8547E8] shrink-0 mt-0.5" />
                  <div>
                    <div className="flex items-center gap-2">
                      <StatusBadge status={ev.status} />
                      <span className="font-bold text-[#251044]">{ev.location_city}, {ev.location_state}</span>
                    </div>
                    <p className="text-[#5A467A] mt-1">{ev.notes}</p>
                    <p className="text-[10px] text-[#8470A6] mt-1">{formatDateTime(ev.recorded_at)}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </PageTransition>
  );
}
