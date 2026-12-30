import React, { useCallback, useEffect, useMemo, useState } from "react";
import "./TripScheduling.css";

const API = "https://fleetflow-fleet-management-logistics.onrender.com";

const getHeaders = () => ({
  "Content-Type": "application/json",
  Authorization: `Bearer ${localStorage.getItem("access_token")}`,
});

const getArray = (data, key) => {
  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.[key])) return data[key];
  return [];
};

const formatDate = (value) => {
  if (!value) return "Not scheduled";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "Not scheduled";

  return date.toLocaleString();
};

const getStatus = (trip) =>
  trip.trip_status || trip.status || "Unknown";

const getStatusClass = (status) => {
  const value = String(status || "").toLowerCase();

  if (value.includes("complete") || value.includes("deliver")) {
    return "trip-status-completed";
  }

  if (value.includes("progress") || value.includes("transit")) {
    return "trip-status-progress";
  }

  if (value.includes("delay")) {
    return "trip-status-delayed";
  }

  if (value.includes("cancel")) {
    return "trip-status-cancelled";
  }

  return "trip-status-scheduled";
};

const emptyForm = {
  shipment_id: "",
  vehicle_id: "",
  driver_id: "",
  starting_location: "",
  destination: "",
  assignment_date: new Date().toISOString().slice(0, 10),
  planned_departure_at: "",
  expected_arrival_at: "",
  notes: "",
};

function TripScheduling() {
  const [assignments, setAssignments] = useState([]);
  const [shipments, setShipments] = useState([]);
  const [vehicles, setVehicles] = useState([]);
  const [drivers, setDrivers] = useState([]);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [showForm, setShowForm] = useState(false);
  const [editingTrip, setEditingTrip] = useState(null);
  const [selectedTrip, setSelectedTrip] = useState(null);

  const [search, setSearch] = useState("");
  const [filterStatus, setFilterStatus] = useState("All");

  const [form, setForm] = useState(emptyForm);

  const request = async (url, options = {}) => {
    const response = await fetch(`${API}${url}`, {
      ...options,
      headers: {
        ...getHeaders(),
        ...options.headers,
      },
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      throw new Error(
        data.detail || data.message || "Something went wrong."
      );
    }

    return data;
  };

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const [
        assignmentData,
        shipmentData,
        vehicleData,
        driverData,
      ] = await Promise.all([
        request("/assignments/"),
        request("/shipments/"),
        request("/vehicles/"),
        request("/drivers/"),
      ]);

      setAssignments(getArray(assignmentData, "assignments"));
      setShipments(getArray(shipmentData, "shipments"));
      setVehicles(getArray(vehicleData, "vehicles"));
      setDrivers(getArray(driverData, "drivers"));
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const getShipment = (trip) =>
    shipments.find(
      (shipment) => Number(shipment.assignment_id) === Number(trip.id)
    );

  const getVehicle = (trip) =>
    vehicles.find(
      (vehicle) => Number(vehicle.id) === Number(trip.vehicle_id)
    );

  const getDriver = (trip) =>
    drivers.find(
      (driver) => Number(driver.id) === Number(trip.driver_id)
    );

  const unassignedShipments = useMemo(
    () => shipments.filter((shipment) => !shipment.assignment_id),
    [shipments]
  );

  const scheduledCount = assignments.filter(
    (trip) =>
      trip.status === "Active" &&
      trip.trip_status === "Assigned"
  ).length;

  const inProgressCount = assignments.filter(
    (trip) =>
      trip.status === "In Progress" ||
      trip.trip_status === "In Transit"
  ).length;

  const completedCount = assignments.filter(
    (trip) =>
      trip.status === "Completed" ||
      trip.trip_status === "Delivered"
  ).length;

  const delayedCount = assignments.filter(
    (trip) =>
      trip.trip_status === "Delayed" ||
      trip.status === "Delayed"
  ).length;

  const filteredTrips = useMemo(() => {
    return assignments.filter((trip) => {
      const shipment = getShipment(trip);
      const vehicle = getVehicle(trip);
      const driver = getDriver(trip);

      const searchable = [
        trip.id,
        shipment?.tracking_number,
        vehicle?.registration_number,
        vehicle?.vehicle_number,
        trip.vehicle_number,
        driver?.full_name,
        trip.driver_name,
        trip.starting_location,
        trip.destination,
      ]
        .join(" ")
        .toLowerCase();

      const matchesSearch = searchable.includes(
        search.toLowerCase()
      );

      const status = getStatus(trip);

      let matchesStatus = true;

      if (filterStatus === "Scheduled") {
        matchesStatus =
          trip.status === "Active" &&
          trip.trip_status === "Assigned";
      } else if (filterStatus === "In Progress") {
        matchesStatus =
          trip.status === "In Progress" ||
          trip.trip_status === "In Transit";
      } else if (filterStatus === "Completed") {
        matchesStatus =
          trip.status === "Completed" ||
          trip.trip_status === "Delivered";
      } else if (filterStatus === "Delayed") {
        matchesStatus = status === "Delayed";
      } else if (filterStatus === "Cancelled") {
        matchesStatus =
          trip.status === "Cancelled" ||
          trip.trip_status === "Cancelled";
      }

      return matchesSearch && matchesStatus;
    });
  }, [assignments, shipments, vehicles, drivers, search, filterStatus]);

  const statCards = [
    {
      title: "Total Trips",
      value: assignments.length,
      icon: "🚚",
      color: "blue",
      description: "All registered trips",
    },
    {
      title: "Scheduled",
      value: scheduledCount,
      icon: "📅",
      color: "orange",
      description: "Trips awaiting departure",
    },
    {
      title: "In Progress",
      value: inProgressCount,
      icon: "🛣️",
      color: "purple",
      description: "Currently on the road",
    },
    {
      title: "Completed",
      value: completedCount,
      icon: "✓",
      color: "green",
      description: "Successfully delivered",
    },
    {
      title: "Delayed",
      value: delayedCount,
      icon: "⏱️",
      color: "red",
      description: "Trips requiring attention",
    },
    {
      title: "Unassigned Shipments",
      value: unassignedShipments.length,
      icon: "📦",
      color: "teal",
      description: "Waiting for scheduling",
    },
  ];

  const openCreateForm = (shipment = null) => {
    setEditingTrip(null);

    setForm({
      ...emptyForm,
      shipment_id: shipment ? String(shipment.id) : "",
      starting_location: shipment?.starting_location || "",
      destination: shipment?.destination || "",
    });

    setShowForm(true);
    setError("");
    setSuccess("");
  };

  const openEditForm = (trip) => {
    const shipment = getShipment(trip);

    setEditingTrip(trip);

    setForm({
      shipment_id: shipment?.id || "",
      vehicle_id: trip.vehicle_id || "",
      driver_id: trip.driver_id || "",
      starting_location: trip.starting_location || "",
      destination: trip.destination || "",
      assignment_date:
        trip.assignment_date ||
        new Date().toISOString().slice(0, 10),
      planned_departure_at: trip.planned_departure_at
        ? trip.planned_departure_at.slice(0, 16)
        : "",
      expected_arrival_at: trip.expected_arrival_at
        ? trip.expected_arrival_at.slice(0, 16)
        : "",
      notes: trip.notes || "",
    });

    setShowForm(true);
    setError("");
    setSuccess("");
  };

  const handleChange = (event) => {
    const { name, value } = event.target;

    setForm((previous) => ({
      ...previous,
      [name]: value,
    }));
  };

  const saveTrip = async (event) => {
    event.preventDefault();

    setError("");
    setSuccess("");

    if (!form.vehicle_id || !form.driver_id) {
      setError("Please select both a vehicle and a driver.");
      return;
    }

    if (!form.starting_location.trim() || !form.destination.trim()) {
      setError("Please enter the starting location and destination.");
      return;
    }

    if (
      form.planned_departure_at &&
      form.expected_arrival_at &&
      new Date(form.expected_arrival_at) <=
        new Date(form.planned_departure_at)
    ) {
      setError("Expected arrival must be later than departure.");
      return;
    }

    if (!editingTrip && !form.shipment_id) {
      setError("Please select a shipment.");
      return;
    }

    const payload = {
      vehicle_id: Number(form.vehicle_id),
      driver_id: Number(form.driver_id),
      assignment_date: form.assignment_date,
      starting_location: form.starting_location.trim(),
      destination: form.destination.trim(),
      planned_departure_at: form.planned_departure_at
        ? new Date(form.planned_departure_at).toISOString()
        : null,
      expected_arrival_at: form.expected_arrival_at
        ? new Date(form.expected_arrival_at).toISOString()
        : null,
      notes: form.notes || null,
    };

    setSaving(true);

    try {
      if (editingTrip) {
        await request(`/assignments/${editingTrip.id}`, {
          method: "PUT",
          body: JSON.stringify(payload),
        });

        setSuccess("Trip updated successfully.");
      } else {
        const created = await request("/assignments/", {
          method: "POST",
          body: JSON.stringify(payload),
        });

        const assignmentId =
          created.assignment_id || created.id;

        if (!assignmentId) {
          throw new Error("The assignment ID was not returned.");
        }

        try {
          await request(`/shipments/${form.shipment_id}`, {
            method: "PUT",
            body: JSON.stringify({
              assignment_id: assignmentId,
            }),
          });
        } catch (shipmentError) {
          throw new Error(
            `Trip ${assignmentId} was created, but shipment linking failed: ${shipmentError.message}`
          );
        }

        setSuccess("Trip scheduled successfully.");
      }

      setShowForm(false);
      setEditingTrip(null);

      await loadData();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const performAction = async (trip, action) => {
    const messages = {
      "in-transit": "Are you sure you want to start this trip?",
      complete: "Are you sure you want to complete this trip?",
      cancel: "Are you sure you want to cancel this trip?",
    };

    if (!window.confirm(messages[action])) return;

    setError("");
    setSuccess("");

    try {
      await request(`/assignments/${trip.id}/${action}`, {
        method: "PATCH",
      });

      setSuccess("Trip status updated successfully.");

      setSelectedTrip(null);

      await loadData();
    } catch (err) {
      setError(err.message);
    }
  };

  const isTerminal = (trip) =>
    ["Completed", "Cancelled"].includes(trip.status) ||
    ["Delivered", "Cancelled"].includes(trip.trip_status);

  return (
    <div className="trip-page">

      {/* PAGE HEADER */}

      <div className="trip-page-header">
        <div>
          <div className="trip-breadcrumb">
            Fleet Management <span>/</span> Trip Scheduling
          </div>

          <h1>Trip Scheduling</h1>

          <p>
            Plan, assign and monitor your fleet trips from one place.
          </p>
        </div>

        <div className="trip-header-actions">
          <button
            className="trip-refresh-btn"
            onClick={loadData}
            disabled={loading}
          >
            ↻ {loading ? "Refreshing..." : "Refresh"}
          </button>

          <button
            className="trip-primary-btn"
            onClick={() => openCreateForm()}
          >
            + Schedule Trip
          </button>
        </div>
      </div>

      {/* ALERTS */}

      {error && (
        <div className="trip-alert trip-alert-error">
          <span>⚠</span>
          <p>{error}</p>
          <button onClick={() => setError("")}>×</button>
        </div>
      )}

      {success && (
        <div className="trip-alert trip-alert-success">
          <span>✓</span>
          <p>{success}</p>
          <button onClick={() => setSuccess("")}>×</button>
        </div>
      )}

      {/* OVERVIEW */}

      <section className="trip-overview-section">
        <div className="trip-section-heading">
          <div>
            <h2>Trip Overview</h2>
            <p>Current summary of your fleet trips.</p>
          </div>
        </div>

        <div className="trip-stats-grid">
          {statCards.map((card) => (
            <div
              className={`trip-stat-card trip-stat-${card.color}`}
              key={card.title}
            >
              <div className="trip-stat-top">
                <div className="trip-stat-icon">
                  {card.icon}
                </div>

                <span className="trip-stat-label">
                  {card.title}
                </span>
              </div>

              <h3>{loading ? "..." : card.value}</h3>

              <p>{card.description}</p>
            </div>
          ))}
        </div>
      </section>

      {/* UNASSIGNED SHIPMENTS */}

      <section className="trip-panel">
        <div className="trip-panel-header">
          <div>
            <h2>Unassigned Shipments</h2>
            <p>
              Shipments that are waiting to be assigned to a trip.
            </p>
          </div>

          <span className="trip-count-badge">
            {unassignedShipments.length} Pending
          </span>
        </div>

        {loading ? (
          <div className="trip-empty-state">
            Loading shipments...
          </div>
        ) : unassignedShipments.length === 0 ? (
          <div className="trip-empty-state">
            <div className="trip-empty-icon">📦</div>
            <h3>No unassigned shipments</h3>
            <p>All currently visible shipments have been assigned.</p>
          </div>
        ) : (
          <div className="trip-table-wrapper">
            <table className="trip-table">
              <thead>
                <tr>
                  <th>Tracking Number</th>
                  <th>Shipment</th>
                  <th>Destination</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>

              <tbody>
                {unassignedShipments.map((shipment) => (
                  <tr key={shipment.id}>
                    <td>
                      <strong>
                        {shipment.tracking_number ||
                          `Shipment #${shipment.id}`}
                      </strong>
                    </td>

                    <td>
                      {shipment.description || "Standard Shipment"}
                    </td>

                    <td>
                      {shipment.destination || "Not specified"}
                    </td>

                    <td>
                      <span
                        className={`trip-status ${getStatusClass(
                          shipment.status
                        )}`}
                      >
                        {shipment.status || "Created"}
                      </span>
                    </td>

                    <td>
                      <button
                        className="trip-link-btn"
                        onClick={() => openCreateForm(shipment)}
                      >
                        Assign Trip →
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* ALL TRIPS */}

      <section className="trip-panel">
        <div className="trip-panel-header trip-all-header">
          <div>
            <h2>All Trips</h2>
            <p>View and manage your scheduled fleet trips.</p>
          </div>

          <div className="trip-filter-controls">
            <input
              type="search"
              placeholder="Search trips..."
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />

            <select
              value={filterStatus}
              onChange={(event) => setFilterStatus(event.target.value)}
            >
              <option value="All">All Statuses</option>
              <option value="Scheduled">Scheduled</option>
              <option value="In Progress">In Progress</option>
              <option value="Completed">Completed</option>
              <option value="Delayed">Delayed</option>
              <option value="Cancelled">Cancelled</option>
            </select>
          </div>
        </div>

        {loading ? (
          <div className="trip-empty-state">
            Loading trips...
          </div>
        ) : filteredTrips.length === 0 ? (
          <div className="trip-empty-state">
            <div className="trip-empty-icon">🚚</div>
            <h3>No trips found</h3>
            <p>
              Try changing your search or schedule a new trip.
            </p>
          </div>
        ) : (
          <div className="trip-table-wrapper">
            <table className="trip-table trip-main-table">
              <thead>
                <tr>
                  <th>Trip ID</th>
                  <th>Shipment</th>
                  <th>Vehicle</th>
                  <th>Driver</th>
                  <th>Route</th>
                  <th>Departure</th>
                  <th>Arrival</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>

              <tbody>
                {filteredTrips.map((trip) => {
                  const shipment = getShipment(trip);
                  const vehicle = getVehicle(trip);
                  const driver = getDriver(trip);

                  const terminal = isTerminal(trip);

                  return (
                    <tr key={trip.id}>
                      <td>
                        <strong className="trip-id">
                          TRIP-{String(trip.id).padStart(3, "0")}
                        </strong>
                      </td>

                      <td>
                        {shipment?.tracking_number ||
                          `Shipment #${shipment?.id || "—"}`}
                      </td>

                      <td>
                        {vehicle?.registration_number ||
                          vehicle?.vehicle_number ||
                          trip.vehicle_number ||
                          `Vehicle #${trip.vehicle_id}`}
                      </td>

                      <td>
                        {driver?.full_name ||
                          trip.driver_name ||
                          `Driver #${trip.driver_id}`}
                      </td>

                      <td>
                        <div className="trip-route-cell">
                          <span>{trip.starting_location || "—"}</span>
                          <span className="trip-route-arrow">→</span>
                          <span>{trip.destination || "—"}</span>
                        </div>
                      </td>

                      <td>
                        {formatDate(trip.planned_departure_at)}
                      </td>

                      <td>
                        {formatDate(trip.expected_arrival_at)}
                      </td>

                      <td>
                        <span
                          className={`trip-status ${getStatusClass(
                            getStatus(trip)
                          )}`}
                        >
                          {getStatus(trip)}
                        </span>
                      </td>

                      <td>
                        <div className="trip-action-group">
                          <button
                            className="trip-action-view"
                            onClick={() => setSelectedTrip(trip)}
                          >
                            View
                          </button>

                          {!terminal && (
                            <button
                              className="trip-action-edit"
                              onClick={() => openEditForm(trip)}
                            >
                              Edit
                            </button>
                          )}

                          {trip.status === "Active" && (
                            <button
                              className="trip-action-start"
                              onClick={() =>
                                performAction(trip, "in-transit")
                              }
                            >
                              Start
                            </button>
                          )}

                          {trip.status === "In Progress" && (
                            <button
                              className="trip-action-complete"
                              onClick={() =>
                                performAction(trip, "complete")
                              }
                            >
                              Complete
                            </button>
                          )}

                          {!terminal && (
                            <button
                              className="trip-action-cancel"
                              onClick={() =>
                                performAction(trip, "cancel")
                              }
                            >
                              Cancel
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        <div className="trip-table-footer">
          Showing {filteredTrips.length} of {assignments.length} trips
        </div>
      </section>

      {/* SCHEDULE / EDIT MODAL */}

      {showForm && (
        <div
          className="trip-modal-overlay"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !saving) {
              setShowForm(false);
            }
          }}
        >
          <div className="trip-modal">
            <div className="trip-modal-header">
              <div>
                <span className="trip-modal-eyebrow">
                  FLEET OPERATIONS
                </span>

                <h2>
                  {editingTrip ? "Edit Trip" : "Schedule New Trip"}
                </h2>

                <p>
                  Enter the required information to manage this trip.
                </p>
              </div>

              <button
                className="trip-modal-close"
                onClick={() => setShowForm(false)}
                disabled={saving}
              >
                ×
              </button>
            </div>

            <form onSubmit={saveTrip}>
              <div className="trip-form-grid">

                {!editingTrip && (
                  <div className="trip-form-field trip-field-full">
                    <label>Shipment *</label>

                    <select
                      name="shipment_id"
                      value={form.shipment_id}
                      onChange={handleChange}
                      required
                    >
                      <option value="">Select Shipment</option>

                      {unassignedShipments.map((shipment) => (
                        <option
                          key={shipment.id}
                          value={shipment.id}
                        >
                          {shipment.tracking_number ||
                            `Shipment #${shipment.id}`}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div className="trip-form-field">
                  <label>Vehicle *</label>

                  <select
                    name="vehicle_id"
                    value={form.vehicle_id}
                    onChange={handleChange}
                    required
                  >
                    <option value="">Select Vehicle</option>

                    {vehicles.map((vehicle) => (
                      <option key={vehicle.id} value={vehicle.id}>
                        {vehicle.registration_number ||
                          vehicle.vehicle_number ||
                          `Vehicle #${vehicle.id}`}
                        {" — "}
                        {vehicle.vehicle_type || ""}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="trip-form-field">
                  <label>Driver *</label>

                  <select
                    name="driver_id"
                    value={form.driver_id}
                    onChange={handleChange}
                    required
                  >
                    <option value="">Select Driver</option>

                    {drivers.map((driver) => (
                      <option key={driver.id} value={driver.id}>
                        {driver.full_name || `Driver #${driver.id}`}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="trip-form-field">
                  <label>Starting Location *</label>

                  <input
                    name="starting_location"
                    value={form.starting_location}
                    onChange={handleChange}
                    placeholder="Enter starting location"
                    minLength={2}
                    required
                  />
                </div>

                <div className="trip-form-field">
                  <label>Destination *</label>

                  <input
                    name="destination"
                    value={form.destination}
                    onChange={handleChange}
                    placeholder="Enter destination"
                    minLength={2}
                    required
                  />
                </div>

                <div className="trip-form-field">
                  <label>Assignment Date *</label>

                  <input
                    type="date"
                    name="assignment_date"
                    value={form.assignment_date}
                    onChange={handleChange}
                    required
                  />
                </div>

                <div className="trip-form-field">
                  <label>Planned Departure</label>

                  <input
                    type="datetime-local"
                    name="planned_departure_at"
                    value={form.planned_departure_at}
                    onChange={handleChange}
                  />
                </div>

                <div className="trip-form-field">
                  <label>Expected Arrival</label>

                  <input
                    type="datetime-local"
                    name="expected_arrival_at"
                    value={form.expected_arrival_at}
                    onChange={handleChange}
                  />
                </div>

                <div className="trip-form-field trip-field-full">
                  <label>Additional Notes</label>

                  <textarea
                    name="notes"
                    value={form.notes}
                    onChange={handleChange}
                    rows="3"
                    placeholder="Enter any additional trip information..."
                  />
                </div>
              </div>

              <div className="trip-modal-footer">
                <button
                  type="button"
                  className="trip-secondary-btn"
                  onClick={() => setShowForm(false)}
                  disabled={saving}
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  className="trip-primary-btn"
                  disabled={saving}
                >
                  {saving
                    ? "Saving..."
                    : editingTrip
                    ? "Save Changes"
                    : "Schedule Trip"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* TRIP DETAILS MODAL */}

      {selectedTrip && (
        <div
          className="trip-modal-overlay"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              setSelectedTrip(null);
            }
          }}
        >
          <div className="trip-modal trip-details-modal">
            <div className="trip-modal-header">
              <div>
                <span className="trip-modal-eyebrow">
                  TRIP INFORMATION
                </span>

                <h2>
                  TRIP-{String(selectedTrip.id).padStart(3, "0")}
                </h2>

                <p>Complete information about this trip.</p>
              </div>

              <button
                className="trip-modal-close"
                onClick={() => setSelectedTrip(null)}
              >
                ×
              </button>
            </div>

            <div className="trip-details-status">
              <span
                className={`trip-status ${getStatusClass(
                  getStatus(selectedTrip)
                )}`}
              >
                {getStatus(selectedTrip)}
              </span>
            </div>

            <div className="trip-details-grid">
              <Detail
                label="Shipment"
                value={
                  getShipment(selectedTrip)?.tracking_number ||
                  `Shipment #${getShipment(selectedTrip)?.id || "—"}`
                }
              />

              <Detail
                label="Vehicle"
                value={
                  getVehicle(selectedTrip)?.registration_number ||
                  getVehicle(selectedTrip)?.vehicle_number ||
                  selectedTrip.vehicle_number ||
                  `Vehicle #${selectedTrip.vehicle_id}`
                }
              />

              <Detail
                label="Driver"
                value={
                  getDriver(selectedTrip)?.full_name ||
                  selectedTrip.driver_name ||
                  `Driver #${selectedTrip.driver_id}`
                }
              />

              <Detail
                label="Starting Location"
                value={selectedTrip.starting_location}
              />

              <Detail
                label="Destination"
                value={selectedTrip.destination}
              />

              <Detail
                label="Assignment Date"
                value={selectedTrip.assignment_date}
              />

              <Detail
                label="Departure"
                value={formatDate(selectedTrip.planned_departure_at)}
              />

              <Detail
                label="Expected Arrival"
                value={formatDate(selectedTrip.expected_arrival_at)}
              />

              <Detail
                label="Assignment Status"
                value={selectedTrip.status}
              />

              <Detail
                label="Trip Status"
                value={selectedTrip.trip_status}
              />

              <Detail
                label="Notes"
                value={selectedTrip.notes || "No additional notes"}
              />
            </div>

            <div className="trip-modal-footer">
              <button
                className="trip-secondary-btn"
                onClick={() => setSelectedTrip(null)}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}

function Detail({ label, value }) {
  return (
    <div className="trip-detail-item">
      <span>{label}</span>
      <strong>{value || "Not available"}</strong>
    </div>
  );
}

export default TripScheduling;