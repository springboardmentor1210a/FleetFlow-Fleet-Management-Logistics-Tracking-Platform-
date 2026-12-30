
import { useEffect, useMemo, useState } from "react";
import "./FuelMonitoring.css";

const API_URL = "https://fleetflow-fleet-management-logistics.onrender.com";

const initialForm = {
  vehicle_id: "",
  assignment_id: "",
  fuel_date: "",
  fuel_type: "Diesel",
  quantity: "",
  cost: "",
  odometer_reading: "",
  fuel_station: "",
  notes: "",
};

function FuelMonitoring() {
  const [records, setRecords] = useState([]);
  const [vehicles, setVehicles] = useState([]);
  const [assignments, setAssignments] = useState([]);

  const [overview, setOverview] = useState(null);
  const [vehiclePerformance, setVehiclePerformance] = useState([]);
  const [monthlyTrends, setMonthlyTrends] = useState([]);

  const [form, setForm] = useState(initialForm);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null);

  const [loading, setLoading] = useState(false);
  const [reportLoading, setReportLoading] = useState(false);

  const [search, setSearch] = useState("");
  const [filterVehicle, setFilterVehicle] = useState("All");

  const [message, setMessage] = useState("");
  const [messageType, setMessageType] = useState("success");

  const token = localStorage.getItem("access_token");

  const headers = {
    Authorization: `Bearer ${token}`,
    "Content-Type": "application/json",
  };

  const showMessage = (text, type = "success") => {
    setMessage(text);
    setMessageType(type);

    setTimeout(() => {
      setMessage("");
    }, 4000);
  };

  const request = async (url, options = {}) => {
    const response = await fetch(`${API_URL}${url}`, {
      ...options,
      headers: {
        ...headers,
        ...options.headers,
      },
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      throw new Error(
        data.detail || data.message || "Something went wrong"
      );
    }

    return data;
  };

  const loadData = async () => {
    setReportLoading(true);

    try {
      const [
        fuelData,
        vehicleData,
        assignmentData,
        overviewData,
        performanceData,
        trendsData,
      ] = await Promise.all([
        request("/fuel/"),
        request("/vehicles/"),
        request("/assignments/"),
        request("/fuel-analytics/overview"),
        request("/fuel-analytics/vehicle-performance"),
        request("/fuel-analytics/monthly-trends"),
      ]);

      setRecords(fuelData.fuel_records || []);

      const vehicleList = Array.isArray(vehicleData)
        ? vehicleData
        : vehicleData.vehicles || [];

      setVehicles(vehicleList);

      const assignmentList = Array.isArray(assignmentData)
        ? assignmentData
        : assignmentData.assignments || [];

      setAssignments(assignmentList);

      setOverview(overviewData);

      setVehiclePerformance(
        performanceData.vehicle_fuel_performance || []
      );

      setMonthlyTrends(
        trendsData.monthly_fuel_trends || []
      );
    } catch (error) {
      showMessage(error.message, "error");
    } finally {
      setReportLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    // Load dashboard data when the page opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const resetForm = () => {
    setForm(initialForm);
    setEditingId(null);
    setShowForm(false);
  };

  const openAddForm = () => {
    if (showForm) {
      resetForm();
      return;
    }

    setForm(initialForm);
    setEditingId(null);
    setShowForm(true);
  };

  const handleChange = (event) => {
    const { name, value } = event.target;

    setForm((previous) => ({
      ...previous,
      [name]: value,
    }));

    // Clear assignment if the selected vehicle changes.
    if (name === "vehicle_id") {
      setForm((previous) => ({
        ...previous,
        vehicle_id: value,
        assignment_id: "",
      }));
    }
  };

  const handleEdit = (record) => {
    setEditingId(record.id);

    setForm({
      vehicle_id: String(record.vehicle_id),
      assignment_id: record.assignment_id
        ? String(record.assignment_id)
        : "",
      fuel_date: record.fuel_date || "",
      fuel_type: record.fuel_type || "Diesel",
      quantity: String(record.quantity ?? ""),
      cost: String(record.cost ?? ""),
      odometer_reading: String(record.odometer_reading ?? ""),
      fuel_station: record.fuel_station || "",
      notes: record.notes || "",
    });

    setShowForm(true);

    window.scrollTo({
      top: 0,
      behavior: "smooth",
    });
  };

  const handleSubmit = async (event) => {
    event.preventDefault();

    if (
      !form.vehicle_id ||
      !form.fuel_date ||
      !form.fuel_type ||
      !form.quantity ||
      form.cost === "" ||
      form.odometer_reading === ""
    ) {
      showMessage("Please fill all required fields.", "error");
      return;
    }

    const payload = {
      vehicle_id: Number(form.vehicle_id),
      assignment_id: form.assignment_id
        ? Number(form.assignment_id)
        : null,
      fuel_date: form.fuel_date,
      fuel_type: form.fuel_type,
      quantity: Number(form.quantity),
      cost: Number(form.cost),
      odometer_reading: Number(form.odometer_reading),
      fuel_station: form.fuel_station || null,
      notes: form.notes || null,
    };

    setLoading(true);

    try {
      if (editingId !== null) {
        await request(`/fuel/${editingId}`, {
          method: "PUT",
          body: JSON.stringify(payload),
        });

        showMessage("Fuel record updated successfully.");
      } else {
        await request("/fuel/", {
          method: "POST",
          body: JSON.stringify(payload),
        });

        showMessage("Fuel record added successfully.");
      }

      resetForm();
      await loadData();
    } catch (error) {
      showMessage(error.message, "error");
    } finally {
      setLoading(false);
    }
  };

  const refreshData = async () => {
    await loadData();
    showMessage("Fuel monitoring data refreshed successfully.");
  };

  const filteredRecords = useMemo(() => {
    return records.filter((record) => {
      const vehicle = vehicles.find(
        (item) => item.id === record.vehicle_id
      );

      const registration = vehicle?.registration_number || "";

      const matchesSearch = [
        record.id,
        registration,
        record.fuel_type,
        record.fuel_station,
        record.notes,
      ]
        .join(" ")
        .toLowerCase()
        .includes(search.toLowerCase());

      const matchesVehicle =
        filterVehicle === "All" ||
        String(record.vehicle_id) === filterVehicle;

      return matchesSearch && matchesVehicle;
    });
  }, [records, vehicles, search, filterVehicle]);

  const getRegistration = (vehicleId) => {
    const vehicle = vehicles.find(
      (item) => item.id === vehicleId
    );

    return vehicle?.registration_number || `Vehicle ${vehicleId}`;
  };

  const formatDate = (value) => {
    if (!value) return "-";

    const [year, month, day] = value.split("-");

    return `${day}-${month}-${year}`;
  };

  const formatNumber = (value) => {
    return Number(value || 0).toLocaleString("en-IN", {
      maximumFractionDigits: 2,
    });
  };

  return (
    <div className="fuel-page">

      {/* Header */}
      <div className="fuel-header">
        <div>
          <h1>Fuel Monitoring & Analytics</h1>
          <p>
            Monitor fuel consumption, expenditure and vehicle-wise
            fuel performance.
          </p>
        </div>

        <div className="fuel-header-actions">
          <button
            className="fuel-refresh-button"
            onClick={refreshData}
            disabled={reportLoading}
          >
            {reportLoading ? "Refreshing..." : "Refresh"}
          </button>

          <button
            className="fuel-add-button"
            onClick={openAddForm}
          >
            {showForm ? "Close Form" : "+ Add Fuel Record"}
          </button>
        </div>
      </div>

      {message && (
        <div className={`fuel-alert ${messageType}`}>
          {message}
        </div>
      )}

      {/* Summary Cards */}
      <div className="fuel-stats">
        <div className="fuel-stat-card">
          <span>Total Fuel Records</span>
          <h2>{overview?.total_fuel_records ?? 0}</h2>
        </div>

        <div className="fuel-stat-card">
          <span>Vehicles Refueled</span>
          <h2>{overview?.vehicles_refueled ?? 0}</h2>
        </div>

        <div className="fuel-stat-card">
          <span>Total Fuel Consumed</span>
          <h2>
            {formatNumber(overview?.total_fuel_consumed_litres)} L
          </h2>
        </div>

        <div className="fuel-stat-card">
          <span>Total Fuel Expenditure</span>
          <h2>
            ₹{formatNumber(overview?.total_fuel_expenditure)}
          </h2>
        </div>

        <div className="fuel-stat-card">
          <span>Average Cost Per Litre</span>
          <h2>
            ₹{formatNumber(overview?.average_cost_per_litre)}
          </h2>
        </div>
      </div>

      {/* Add or Edit Fuel Record Form */}
      {showForm && (
        <div className="fuel-form-card">
          <h2>
            {editingId !== null
              ? `Edit Fuel Record FUEL-${editingId}`
              : "Add New Fuel Record"}
          </h2>

          <form onSubmit={handleSubmit}>
            <div className="fuel-form-grid">

              <div className="fuel-field">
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
                      {vehicle.registration_number} - {vehicle.vehicle_type}
                    </option>
                  ))}
                </select>
              </div>

              <div className="fuel-field">
                <label>Assignment (Optional)</label>

                <select
                  name="assignment_id"
                  value={form.assignment_id}
                  onChange={handleChange}
                >
                  <option value="">No Assignment</option>

                  {assignments
                    .filter(
                      (assignment) =>
                        !form.vehicle_id ||
                        String(assignment.vehicle_id) ===
                          String(form.vehicle_id)
                    )
                    .map((assignment) => (
                      <option
                        key={assignment.id}
                        value={assignment.id}
                      >
                        Assignment #{assignment.id}
                      </option>
                    ))}
                </select>
              </div>

              <div className="fuel-field">
                <label>Fuel Date *</label>

                <input
                  type="date"
                  name="fuel_date"
                  value={form.fuel_date}
                  onChange={handleChange}
                  required
                />
              </div>

              <div className="fuel-field">
                <label>Fuel Type *</label>

                <select
                  name="fuel_type"
                  value={form.fuel_type}
                  onChange={handleChange}
                  required
                >
                  <option>Diesel</option>
                  <option>Petrol</option>
                  <option>CNG</option>
                  <option>Electric</option>
                  <option>Other</option>
                </select>
              </div>

              <div className="fuel-field">
                <label>Quantity (Litres) *</label>

                <input
                  type="number"
                  name="quantity"
                  min="0.01"
                  step="0.01"
                  value={form.quantity}
                  onChange={handleChange}
                  placeholder="Enter fuel quantity"
                  required
                />
              </div>

              <div className="fuel-field">
                <label>Fuel Cost *</label>

                <input
                  type="number"
                  name="cost"
                  min="0"
                  step="0.01"
                  value={form.cost}
                  onChange={handleChange}
                  placeholder="Enter total cost"
                  required
                />
              </div>

              <div className="fuel-field">
                <label>Odometer Reading (km) *</label>

                <input
                  type="number"
                  name="odometer_reading"
                  min="0"
                  step="0.01"
                  value={form.odometer_reading}
                  onChange={handleChange}
                  placeholder="Enter odometer reading"
                  required
                />
              </div>

              <div className="fuel-field">
                <label>Fuel Station</label>

                <input
                  type="text"
                  name="fuel_station"
                  value={form.fuel_station}
                  onChange={handleChange}
                  placeholder="Enter fuel station name"
                />
              </div>

              <div className="fuel-field full-width">
                <label>Notes</label>

                <textarea
                  name="notes"
                  value={form.notes}
                  onChange={handleChange}
                  placeholder="Additional fuel details..."
                  rows="3"
                />
              </div>

            </div>

            <div className="fuel-form-actions">
              <button
                type="button"
                className="fuel-cancel-button"
                onClick={resetForm}
              >
                {editingId !== null ? "Cancel Edit" : "Cancel"}
              </button>

              <button
                type="submit"
                className="fuel-save-button"
                disabled={loading}
              >
                {loading
                  ? editingId !== null
                    ? "Updating..."
                    : "Saving..."
                  : editingId !== null
                    ? "Update Fuel Record"
                    : "Save Fuel Record"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Fuel Records History */}
      <div className="fuel-table-card">
        <div className="fuel-section-heading">
          <div>
            <h2>Fuel Records History</h2>
            <p>View all recorded vehicle refueling activities.</p>
          </div>

          <div className="fuel-filters">
            <input
              type="text"
              placeholder="Search fuel records..."
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />

            <select
              value={filterVehicle}
              onChange={(event) => setFilterVehicle(event.target.value)}
            >
              <option value="All">All Vehicles</option>

              {vehicles.map((vehicle) => (
                <option key={vehicle.id} value={vehicle.id}>
                  {vehicle.registration_number}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="fuel-table-wrapper">
          <table className="fuel-table">
            <thead>
              <tr>
                <th>Record ID</th>
                <th>Vehicle</th>
                <th>Assignment ID</th>
                <th>Fuel Date</th>
                <th>Fuel Type</th>
                <th>Quantity (L)</th>
                <th>Cost</th>
                <th>Odometer (km)</th>
                <th>Fuel Station</th>
                <th>Notes</th>
                <th>Action</th>
              </tr>
            </thead>

            <tbody>
              {filteredRecords.length === 0 ? (
                <tr>
                  <td colSpan="11" className="fuel-empty">
                    No fuel records found.
                  </td>
                </tr>
              ) : (
                filteredRecords.map((record) => (
                  <tr key={record.id}>
                    <td>FUEL-{record.id}</td>
                    <td>{getRegistration(record.vehicle_id)}</td>
                    <td>{record.assignment_id ?? "-"}</td>
                    <td>{formatDate(record.fuel_date)}</td>
                    <td>{record.fuel_type}</td>
                    <td>{formatNumber(record.quantity)}</td>
                    <td>₹{formatNumber(record.cost)}</td>
                    <td>{formatNumber(record.odometer_reading)}</td>
                    <td>{record.fuel_station || "-"}</td>
                    <td>{record.notes || "-"}</td>
                    <td>
                      <button
                        type="button"
                        className="fuel-edit-button"
                        onClick={() => handleEdit(record)}
                      >
                        Edit
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="fuel-table-footer">
          Showing {filteredRecords.length} of {records.length} fuel records
        </div>
      </div>

      {/* Vehicle-wise Fuel Performance */}
      <div className="fuel-table-card">
        <div className="fuel-section-heading">
          <div>
            <h2>Vehicle-wise Fuel Performance</h2>
            <p>
              Compare fuel consumption, expenditure and estimated
              fuel efficiency.
            </p>
          </div>
        </div>

        <div className="fuel-table-wrapper">
          <table className="fuel-table">
            <thead>
              <tr>
                <th>Vehicle ID</th>
                <th>Registration Number</th>
                <th>Vehicle Type</th>
                <th>Fuel Type</th>
                <th>Total Records</th>
                <th>Fuel Quantity (L)</th>
                <th>Total Cost</th>
                <th>Latest Odometer</th>
                <th>Estimated Distance (km)</th>
                <th>Estimated Efficiency (km/L)</th>
              </tr>
            </thead>

            <tbody>
              {vehiclePerformance.length === 0 ? (
                <tr>
                  <td colSpan="10" className="fuel-empty">
                    No vehicle fuel performance data available.
                  </td>
                </tr>
              ) : (
                vehiclePerformance.map((vehicle) => (
                  <tr key={vehicle.vehicle_id}>
                    <td>{vehicle.vehicle_id}</td>
                    <td>{vehicle.registration_number}</td>
                    <td>{vehicle.vehicle_type}</td>
                    <td>{vehicle.fuel_type}</td>
                    <td>{vehicle.total_fuel_records}</td>
                    <td>
                      {formatNumber(vehicle.total_fuel_quantity_litres)}
                    </td>
                    <td>
                      ₹{formatNumber(vehicle.total_fuel_cost)}
                    </td>
                    <td>
                      {vehicle.latest_odometer_reading == null
                        ? "-"
                        : formatNumber(vehicle.latest_odometer_reading)}
                    </td>
                    <td>
                      {vehicle.estimated_distance_km == null
                        ? "Insufficient data"
                        : formatNumber(vehicle.estimated_distance_km)}
                    </td>
                    <td>
                      {vehicle.estimated_fuel_efficiency_km_per_litre == null
                        ? "Insufficient data"
                        : formatNumber(
                            vehicle.estimated_fuel_efficiency_km_per_litre
                          )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Monthly Fuel Trends */}
      <div className="fuel-table-card">
        <div className="fuel-section-heading">
          <div>
            <h2>Monthly Fuel Consumption Trends</h2>
            <p>
              Track monthly fuel usage and expenditure.
            </p>
          </div>
        </div>

        <div className="fuel-table-wrapper">
          <table className="fuel-table">
            <thead>
              <tr>
                <th>Month</th>
                <th>Total Fuel Records</th>
                <th>Fuel Consumed (L)</th>
                <th>Fuel Expenditure</th>
              </tr>
            </thead>

            <tbody>
              {monthlyTrends.length === 0 ? (
                <tr>
                  <td colSpan="4" className="fuel-empty">
                    No monthly fuel trends available.
                  </td>
                </tr>
              ) : (
                monthlyTrends.map((item) => (
                  <tr key={item.month}>
                    <td>{item.month}</td>
                    <td>{item.total_fuel_records}</td>
                    <td>
                      {formatNumber(item.total_fuel_quantity_litres)}
                    </td>
                    <td>
                      ₹{formatNumber(item.total_fuel_expenditure)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

    </div>
  );
}

export default FuelMonitoring;
 