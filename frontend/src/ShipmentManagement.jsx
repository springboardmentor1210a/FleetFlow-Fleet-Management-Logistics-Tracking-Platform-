
import { useEffect, useMemo, useState } from "react";
import { API } from "./config";

function ShipmentManagement({ token, onCreated }) {
  const [vehicles, setVehicles] = useState([]);
  const [drivers, setDrivers] = useState([]);
  const [shipments, setShipments] = useState([]);
  const [trips, setTrips] = useState([]);
  const [loading, setLoading] = useState(false);
  const [initialLoading, setInitialLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [editingId, setEditingId] = useState(null);
  const [originalAssignments, setOriginalAssignments] = useState(null);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");

  const emptyForm = {
    description: "",
    pickup_location: "",
    delivery_location: "",
    vehicle_id: "",
    driver_name: "",
    scheduled_pickup: ""
  };

  const [form, setForm] = useState(emptyForm);

  async function request(url, options = {}) {
    const response = await fetch(`${API}${url}`, {
      ...options,
      headers: {
        Authorization: `Bearer ${token}`,
        ...(options.body ? { "Content-Type": "application/json" } : {})
      }
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.detail || "Request failed");
    }

    return data;
  }

  async function loadData() {
    const [vehicleData, driverData, shipmentData, tripData] =
      await Promise.all([
        request("/vehicles"),
        request("/drivers"),
        request("/shipments"),
        request("/trips")
      ]);

    setVehicles(vehicleData);
    setDrivers(driverData);
    setShipments(shipmentData);
    setTrips(tripData);
  }

  useEffect(() => {
    setInitialLoading(true);
    loadData()
      .catch(err => setError(err.message))
      .finally(() => setInitialLoading(false));
  }, [token]);

  const statuses = useMemo(() => {
    return [
      "All",
      ...new Set(shipments.map(s => s.status).filter(Boolean))
    ];
  }, [shipments]);

  const filteredShipments = useMemo(() => {
    const term = search.trim().toLowerCase();

    return shipments.filter(shipment => {
      const matchesSearch =
        !term ||
        shipment.tracking_number?.toLowerCase().includes(term) ||
        shipment.pickup_location?.toLowerCase().includes(term) ||
        shipment.delivery_location?.toLowerCase().includes(term);

      const matchesStatus =
        statusFilter === "All" ||
        shipment.status === statusFilter;

      return matchesSearch && matchesStatus;
    });
  }, [shipments, search, statusFilter]);

  function handleChange(e) {
    const { name, value } = e.target;

    setForm(previous => ({
      ...previous,
      [name]: value
    }));
  }

  function editShipment(shipment) {
    setEditingId(shipment.id);

    setOriginalAssignments({
      vehicle_id: shipment.vehicle_id ?? null,
      driver_name: shipment.driver_name || null
    });

    setForm({
      description: shipment.description || "",
      pickup_location: shipment.pickup_location || "",
      delivery_location: shipment.delivery_location || "",
      vehicle_id: shipment.vehicle_id
        ? String(shipment.vehicle_id)
        : "",
      driver_name: shipment.driver_name || "",
      scheduled_pickup: shipment.scheduled_pickup
        ? new Date(shipment.scheduled_pickup).toISOString().slice(0, 16)
        : ""
    });

    setError("");
    setSuccess("");

    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function submitShipment(e) {
    e.preventDefault();

    setLoading(true);
    setError("");
    setSuccess("");

    try {
      const payload = {
        description: form.description.trim(),
        pickup_location: form.pickup_location.trim(),
        delivery_location: form.delivery_location.trim(),
        scheduled_pickup: form.scheduled_pickup
          ? new Date(form.scheduled_pickup).toISOString()
          : null
      };

      const selectedVehicleId = form.vehicle_id
        ? Number(form.vehicle_id)
        : null;

      const selectedDriverName = form.driver_name || null;

      if (editingId !== null) {
        if (selectedVehicleId !== originalAssignments.vehicle_id) {
          payload.vehicle_id = selectedVehicleId;
        }

        if (selectedDriverName !== originalAssignments.driver_name) {
          payload.driver_name = selectedDriverName;
        }

        await request(`/shipments/${editingId}`, {
          method: "PATCH",
          body: JSON.stringify(payload)
        });

        setSuccess("Shipment updated successfully!");
      } else {
        payload.vehicle_id = selectedVehicleId;
        payload.driver_name = selectedDriverName;

        const data = await request("/shipments", {
          method: "POST",
          body: JSON.stringify(payload)
        });

        setSuccess(
          `Shipment created! Tracking Number: ${data.tracking_number}`
        );
      }

      setForm(emptyForm);
      setEditingId(null);
      setOriginalAssignments(null);

      await loadData();

      if (onCreated) {
        await onCreated();
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function deleteShipment(shipment) {
    const confirmed = window.confirm(
      `Are you sure you want to delete shipment ${shipment.tracking_number}?`
    );

    if (!confirmed) return;

    setError("");
    setSuccess("");

    try {
      await request(`/shipments/${shipment.id}`, {
        method: "DELETE"
      });

      setSuccess("Shipment deleted successfully!");

      if (editingId === shipment.id) {
        cancelEdit();
      }

      await loadData();

      if (onCreated) {
        await onCreated();
      }
    } catch (err) {
      setError(err.message);
    }
  }

  function cancelEdit() {
    setEditingId(null);
    setOriginalAssignments(null);
    setForm(emptyForm);
    setError("");
    setSuccess("");
  }

  function getVehicleName(shipment) {
    return vehicles.find(
      vehicle => vehicle.id === shipment.vehicle_id
    )?.registration_number || null;
  }

  return (
    <div className="form-panel">
      <div className="form-heading">
        <span className="eyebrow">SHIPMENT MANAGEMENT</span>
        <h1>
          {editingId !== null ? "Edit Shipment" : "Create Shipment"}
        </h1>
        <p>
          {editingId !== null
            ? "Update shipment details and assignments."
            : "Create shipments and assign available vehicles and drivers."}
        </p>
      </div>

      {error && <div className="alert error">{error}</div>}
      {success && <div className="alert success">{success}</div>}

      <form className="vehicle-form" onSubmit={submitShipment}>
        <div className="form-grid">
          <div className="field">
            <label>Shipment Description</label>
            <input
              name="description"
              value={form.description}
              onChange={handleChange}
              placeholder="Enter shipment description"
            />
          </div>

          <div className="field">
            <label>Pickup Location *</label>
            <input
              name="pickup_location"
              required
              value={form.pickup_location}
              onChange={handleChange}
              placeholder="e.g. Vijayawada"
            />
          </div>

          <div className="field">
            <label>Delivery Location *</label>
            <input
              name="delivery_location"
              required
              value={form.delivery_location}
              onChange={handleChange}
              placeholder="e.g. Hyderabad"
            />
          </div>

          <div className="field">
            <label>Assign Vehicle</label>
            <select
              name="vehicle_id"
              value={form.vehicle_id}
              onChange={handleChange}
            >
              <option value="">No vehicle assigned</option>

              {vehicles.map(vehicle => {
                const isCurrent =
                  String(vehicle.id) === form.vehicle_id;

                return (
                  <option
                    key={vehicle.id}
                    value={vehicle.id}
                    disabled={
                      vehicle.status !== "Available" && !isCurrent
                    }
                  >
                    {vehicle.registration_number} - {vehicle.status}
                    {isCurrent ? " (Current)" : ""}
                  </option>
                );
              })}
            </select>
          </div>

          <div className="field">
            <label>Assign Driver</label>
            <select
              name="driver_name"
              value={form.driver_name}
              onChange={handleChange}
            >
              <option value="">No driver assigned</option>

              {drivers.map(driver => {
                const isCurrent =
                  driver.full_name === form.driver_name;

                return (
                  <option
                    key={driver.id}
                    value={driver.full_name}
                    disabled={
                      driver.status !== "Available" && !isCurrent
                    }
                  >
                    {driver.full_name} - {driver.status}
                    {isCurrent ? " (Current)" : ""}
                  </option>
                );
              })}
            </select>
          </div>

          <div className="field">
            <label>Scheduled Pickup</label>
            <input
              type="datetime-local"
              name="scheduled_pickup"
              value={form.scheduled_pickup}
              onChange={handleChange}
            />
          </div>
        </div>

        <div className="form-actions">
          <button
            type="button"
            className="secondary-btn"
            onClick={cancelEdit}
          >
            {editingId !== null ? "Cancel Edit" : "Clear Form"}
          </button>

          <button
            type="submit"
            className="primary-btn"
            disabled={loading}
          >
            {loading
              ? "Saving..."
              : editingId !== null
                ? "Update Shipment"
                : "Create Shipment →"}
          </button>
        </div>
      </form>

      <div style={{ marginTop: "35px" }}>
        <div className="form-heading">
          <span className="eyebrow">SHIPMENT RECORDS</span>
          <h2>All Shipments</h2>
          <p>Search, filter and manage existing shipment records.</p>
        </div>

        <div
          className="form-grid"
          style={{ marginBottom: "20px", alignItems: "end" }}
        >
          <div className="field">
            <label>Search Shipments</label>
            <input
              type="search"
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Tracking number, pickup or delivery..."
            />
          </div>

          <div className="field">
            <label>Filter by Status</label>
            <select
              value={statusFilter}
              onChange={e => setStatusFilter(e.target.value)}
            >
              {statuses.map(status => (
                <option key={status} value={status}>
                  {status === "All" ? "All Statuses" : status}
                </option>
              ))}
            </select>
          </div>

          <div className="field">
            <button
              type="button"
              className="secondary-btn"
              onClick={() => {
                setSearch("");
                setStatusFilter("All");
              }}
            >
              Clear Filters
            </button>
          </div>
        </div>

        <p style={{ marginBottom: "12px" }}>
          Showing <strong>{filteredShipments.length}</strong> of{" "}
          <strong>{shipments.length}</strong> shipments
        </p>

        {initialLoading ? (
          <div className="alert">
            Loading shipment records...
          </div>
        ) : shipments.length === 0 ? (
          <div className="alert">
            No shipments have been created yet. Use the form above to create
            your first shipment.
          </div>
        ) : filteredShipments.length === 0 ? (
          <div className="alert">
            No shipments match your search or selected status. Try changing
            the search text or clearing the filters.
          </div>
        ) : (
          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse" }}>
              <thead>
                <tr>
                  <th>Tracking Number</th>
                  <th>Pickup</th>
                  <th>Delivery</th>
                  <th>Vehicle Assignment</th>
                  <th>Driver Assignment</th>
                  <th>Status</th>
                  <th>Trip</th>
                  <th>Actions</th>
                </tr>
              </thead>

              <tbody>
                {filteredShipments.map(shipment => {
                  const vehicleName = getVehicleName(shipment);
                  const hasVehicle = Boolean(shipment.vehicle_id);
                  const hasDriver = Boolean(shipment.driver_name);
                  const hasTrip = shipment.trip_id != null;

                  const linkedTrip = hasTrip
                    ? trips.find(trip => trip.id === shipment.trip_id)
                    : null;

                  const isScheduledTrip = linkedTrip?.status === "Scheduled";

                  const canEditShipment = !hasTrip || isScheduledTrip;

                  const canDeleteShipment =
                    (!hasTrip || isScheduledTrip) &&
                    shipment.status !== "Delivered";

                  return (
                    <tr key={shipment.id}>
                      <td>{shipment.tracking_number}</td>
                      <td>{shipment.pickup_location}</td>
                      <td>{shipment.delivery_location}</td>

                      <td>
                        {hasVehicle ? (
                          <span>
                            {vehicleName || `Vehicle #${shipment.vehicle_id}`}
                            <span style={{ display: "block", fontSize: "12px" }}>
                              Assigned
                            </span>
                          </span>
                        ) : (
                          <span>Unassigned</span>
                        )}
                      </td>

                      <td>
                        {hasDriver ? (
                          <span>
                            {shipment.driver_name}
                            <span style={{ display: "block", fontSize: "12px" }}>
                              Assigned
                            </span>
                          </span>
                        ) : (
                          <span>Unassigned</span>
                        )}
                      </td>

                      <td>{shipment.status || "Unknown"}</td>

                      <td>
                        {hasTrip ? `Trip #${shipment.trip_id}` : "Not assigned"}
                      </td>

                      <td style={{ whiteSpace: "nowrap" }}>
                        <button
                          type="button"
                          className="secondary-btn"
                          onClick={() => editShipment(shipment)}
                          disabled={!canEditShipment}
                          title={
                            !canEditShipment
                              ? "Only shipments outside active trips or in Scheduled trips can be edited"
                              : "Edit shipment"
                          }
                        >
                          Edit
                        </button>

                        {" "}

                        <button
                          type="button"
                          className="secondary-btn"
                          onClick={() => deleteShipment(shipment)}
                          disabled={!canDeleteShipment}
                          title={
                            shipment.status === "Delivered"
                              ? "Delivered shipments cannot be deleted"
                              : !canDeleteShipment
                                ? "Only shipments outside active trips or in Scheduled trips can be deleted"
                                : "Delete shipment"
                          }
                        >
                          Delete
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

export default ShipmentManagement;
