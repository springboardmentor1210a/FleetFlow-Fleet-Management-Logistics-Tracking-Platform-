
import { useEffect, useMemo, useState } from "react";
import "./Maintenance.css";

const API_URL = "https://fleetflow-fleet-management-logistics.onrender.com";

const initialForm = {
  vehicle_id: "",
  maintenance_type: "Regular Service",
  description: "",
  service_date: "",
  scheduled_start_time: "",
  expected_completion: "",
  cost: "0",
  notes: "",
};

function normalizeRole(value) {
  if (value && typeof value === "object") {
    value = value.name || value.value || value.role || "";
  }

  return String(value || "")
    .trim()
    .toLowerCase()
    .replace(/^userrole\./, "")
    .replace(/[_-]/g, " ");
}

function getRoleFromUser(user) {
  return normalizeRole(
    user?.role ??
    user?.user_role ??
    user?.role_name ??
    user?.roles?.[0]
  );
}

function Maintenance() {
  const token = localStorage.getItem("access_token");

  const [role, setRole] = useState("");
  const [roleLoading, setRoleLoading] = useState(true);

  const [records, setRecords] = useState([]);
  const [vehicles, setVehicles] = useState([]);

  const [form, setForm] = useState(initialForm);
  const [editingId, setEditingId] = useState(null);
  const [showForm, setShowForm] = useState(false);

  const [loading, setLoading] = useState(false);
  const [reportLoading, setReportLoading] = useState(false);

  const [search, setSearch] = useState("");
  const [filterStatus, setFilterStatus] = useState("All");

  const [message, setMessage] = useState("");
  const [messageType, setMessageType] = useState("success");

  const [upcomingAlerts, setUpcomingAlerts] = useState([]);
  const [overdueAlerts, setOverdueAlerts] = useState([]);

  const [completionReport, setCompletionReport] = useState(null);
  const [costReport, setCostReport] = useState(null);
  const [vehicleHistory, setVehicleHistory] = useState(null);
  const [selectedHistoryVehicle, setSelectedHistoryVehicle] = useState("");

  const isAdministrator = role === "administrator";
  const isFleetManager = role === "fleet manager";
  const isDispatcher = role === "dispatcher";

  const canViewMaintenance =
    isAdministrator || isFleetManager || isDispatcher;

  const canManageMaintenance =
    isFleetManager || isDispatcher;

  const canViewDetailedReports =
    isAdministrator || isFleetManager;

  const headers = {
    Authorization: `Bearer ${token}`,
    "Content-Type": "application/json",
  };

  const showMessage = (text, type = "success") => {
    setMessage(text);
    setMessageType(type);

    window.setTimeout(() => {
      setMessage("");
    }, 4000);
  };

  const request = async (url, options = {}) => {
    if (!token) {
      throw new Error("Your login session has expired. Please log in again.");
    }

    const response = await fetch(`${API_URL}${url}`, {
      ...options,
      headers: {
        ...headers,
        ...options.headers,
      },
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      if (response.status === 401) {
        throw new Error("Session expired. Please log in again.");
      }

      if (response.status === 403) {
        throw new Error(
          data.detail || "Your account does not have permission for this action."
        );
      }

      throw new Error(
        data.detail || data.message || `Request failed (${response.status})`
      );
    }

    return data;
  };

  // Get the actual logged-in user's role from the backend.
  useEffect(() => {
    let cancelled = false;

    const loadCurrentUser = async () => {
      setRoleLoading(true);

      try {
        const user = await request("/auth/me");
        const actualRole = getRoleFromUser(user);

        if (!actualRole) {
          throw new Error(
            "The backend did not return a recognizable user role."
          );
        }

        if (!cancelled) {
          setRole(actualRole);
        }
      } catch (error) {
        if (!cancelled) {
          setRole("");
          showMessage(error.message, "error");
        }
      } finally {
        if (!cancelled) {
          setRoleLoading(false);
        }
      }
    };

    loadCurrentUser();

    return () => {
      cancelled = true;
    };
  }, []);

  const loadOperationalAlerts = async () => {
    const results = await Promise.allSettled([
      request("/maintenance-reports/upcoming?days=7"),
      request("/maintenance-reports/overdue"),
    ]);

    setUpcomingAlerts(
      results[0].status === "fulfilled"
        ? results[0].value.alerts || []
        : []
    );

    setOverdueAlerts(
      results[1].status === "fulfilled"
        ? results[1].value.alerts || []
        : []
    );
  };

  const loadDetailedReports = async (vehicleId) => {
    if (!canViewDetailedReports) return;

    const results = await Promise.allSettled([
      request("/maintenance-reports/completion"),
      request("/maintenance-reports/cost"),
    ]);

    setCompletionReport(
      results[0].status === "fulfilled" ? results[0].value : null
    );

    setCostReport(
      results[1].status === "fulfilled" ? results[1].value : null
    );

    if (vehicleId) {
      try {
        const history = await request(
          `/maintenance-reports/vehicle/${vehicleId}/history`
        );
        setVehicleHistory(history);
      } catch {
        setVehicleHistory(null);
      }
    } else {
      setVehicleHistory(null);
    }
  };

  const loadData = async () => {
    setReportLoading(true);

    try {
      const [maintenanceData, vehicleData] = await Promise.all([
        request("/maintenance/"),
        request("/vehicles/"),
      ]);

      const maintenanceList = Array.isArray(maintenanceData)
        ? maintenanceData
        : maintenanceData.maintenance || [];

      const vehicleList = Array.isArray(vehicleData)
        ? vehicleData
        : vehicleData.vehicles || [];

      setRecords(maintenanceList);
      setVehicles(vehicleList);

      const selectedExists = vehicleList.some(
        (vehicle) =>
          String(vehicle.id) === String(selectedHistoryVehicle)
      );

      const historyVehicleId = selectedExists
        ? String(selectedHistoryVehicle)
        : String(vehicleList[0]?.id || "");

      setSelectedHistoryVehicle(historyVehicleId);

      await loadOperationalAlerts();
      await loadDetailedReports(historyVehicleId);
    } catch (error) {
      showMessage(error.message, "error");
    } finally {
      setReportLoading(false);
    }
  };

  // Load maintenance only after verifying the backend role.
  useEffect(() => {
    if (roleLoading || !canViewMaintenance) return;

    loadData();

    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roleLoading, role]);

  const resetForm = () => {
    setForm(initialForm);
    setEditingId(null);
    setShowForm(false);
  };

  const openNewForm = () => {
    if (!canManageMaintenance) return;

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
  };

  const formatDate = (value) => {
    if (!value) return "-";

    const parts = String(value).split("T")[0].split("-");

    if (parts.length !== 3) return value;

    return `${parts[2]}-${parts[1]}-${parts[0]}`;
  };

  const formatDateTime = (value) => {
    if (!value) return "-";
    return String(value).replace("T", " ").slice(0, 16);
  };

  const refreshAllData = async () => {
    await loadData();
    showMessage("Maintenance data refreshed successfully.");
  };

  const handleSubmit = async (event) => {
    event.preventDefault();

    if (!canManageMaintenance) {
      showMessage("You cannot manage maintenance.", "error");
      return;
    }

    if (
      !form.vehicle_id ||
      !form.description.trim() ||
      !form.service_date ||
      !form.scheduled_start_time ||
      !form.expected_completion
    ) {
      showMessage("Please fill all required fields.", "error");
      return;
    }

    const payload = {
      ...form,
      vehicle_id: Number(form.vehicle_id),
      cost: Number(form.cost || 0),
    };

    setLoading(true);

    try {
      if (editingId) {
        await request(`/maintenance/${editingId}`, {
          method: "PUT",
          body: JSON.stringify({
            maintenance_type: payload.maintenance_type,
            description: payload.description,
            service_date: payload.service_date,
            scheduled_start_time: payload.scheduled_start_time,
            expected_completion: payload.expected_completion,
            cost: payload.cost,
            notes: payload.notes,
          }),
        });

        showMessage("Maintenance updated successfully.");
      } else {
        await request("/maintenance/", {
          method: "POST",
          body: JSON.stringify(payload),
        });

        showMessage("Maintenance scheduled successfully.");
      }

      resetForm();
      await loadData();
    } catch (error) {
      showMessage(error.message, "error");
    } finally {
      setLoading(false);
    }
  };

  const editRecord = (record) => {
    if (!canManageMaintenance) return;

    if (!["Scheduled", "In Progress"].includes(record.status)) {
      showMessage("This maintenance record cannot be edited.", "error");
      return;
    }

    setForm({
      vehicle_id: String(record.vehicle_id || ""),
      maintenance_type: record.maintenance_type || "Regular Service",
      description: record.description || "",
      service_date: record.service_date || "",
      scheduled_start_time: record.scheduled_start_time
        ? record.scheduled_start_time.slice(0, 5)
        : "",
      expected_completion: record.expected_completion
        ? record.expected_completion.slice(0, 16)
        : "",
      cost: String(record.cost ?? 0),
      notes: record.notes || "",
    });

    setEditingId(record.id);
    setShowForm(true);

    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const performAction = async (id, action) => {
    if (!canManageMaintenance) return;

    const confirmations = {
      start: "Start this maintenance?",
      complete: "Mark this maintenance as completed?",
      cancel: "Cancel this maintenance record?",
    };

    if (!window.confirm(confirmations[action])) return;

    const messages = {
      start: "Maintenance started successfully.",
      complete: "Maintenance completed successfully.",
      cancel: "Maintenance cancelled successfully.",
    };

    try {
      await request(`/maintenance/${id}/${action}`, {
        method: "PATCH",
      });

      showMessage(messages[action]);
      await loadData();
    } catch (error) {
      showMessage(error.message, "error");
    }
  };

  const handleHistoryVehicleChange = async (event) => {
    const vehicleId = event.target.value;

    setSelectedHistoryVehicle(vehicleId);

    if (vehicleId && canViewDetailedReports) {
      await loadDetailedReports(vehicleId);
    } else {
      setVehicleHistory(null);
    }
  };

  const filteredRecords = useMemo(() => {
    return records.filter((record) => {
      const searchText = [
        record.maintenance_number,
        record.vehicle_number,
        record.vehicle_type,
        record.assigned_driver,
        record.maintenance_type,
        record.description,
      ]
        .join(" ")
        .toLowerCase();

      const matchesSearch = searchText.includes(search.toLowerCase());

      const matchesStatus =
        filterStatus === "All" || record.status === filterStatus;

      return matchesSearch && matchesStatus;
    });
  }, [records, search, filterStatus]);

  const stats = {
    total: records.length,
    scheduled: records.filter((r) => r.status === "Scheduled").length,
    inProgress: records.filter((r) => r.status === "In Progress").length,
    completed: records.filter((r) => r.status === "Completed").length,
    underMaintenance: [
      ...new Set(
        records
          .filter((r) => r.status === "In Progress")
          .map((r) => r.vehicle_id)
      ),
    ].length,
  };

  if (roleLoading) {
    return (
      <div className="maintenance-page">
        <h2>Verifying your account permissions...</h2>
        <p>Please wait while we check your logged-in account.</p>
      </div>
    );
  }

  if (!token) {
    return (
      <div className="maintenance-page">
        <div className="maintenance-alert error">
          Your login session is missing. Please log in again.
        </div>
      </div>
    );
  }

  if (!canViewMaintenance) {
    return (
      <div className="maintenance-page">
        <div className="maintenance-alert error">
          You do not have permission to access Maintenance Management.
          <p>Detected account role: {role || "Not returned by backend"}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="maintenance-page">
      <div className="maintenance-header">
        <div>
          <h1>Maintenance Management</h1>
          <p>Schedule, monitor and manage vehicle maintenance.</p>
        </div>

        {canManageMaintenance && !showForm && (
          <button
            className="maintenance-add-button"
            onClick={openNewForm}
          >
            + Schedule Maintenance
          </button>
        )}
      </div>

      {message && (
        <div className={`maintenance-alert ${messageType}`}>
          {message}
        </div>
      )}

      <div className="maintenance-stats">
        <div className="maintenance-stat-card">
          <span>Total Maintenance</span>
          <h2>{stats.total}</h2>
        </div>

        <div className="maintenance-stat-card">
          <span>Scheduled</span>
          <h2>{stats.scheduled}</h2>
        </div>

        <div className="maintenance-stat-card">
          <span>In Progress</span>
          <h2>{stats.inProgress}</h2>
        </div>

        <div className="maintenance-stat-card">
          <span>Completed</span>
          <h2>{stats.completed}</h2>
        </div>

        <div className="maintenance-stat-card">
          <span>Vehicles Under Maintenance</span>
          <h2>{stats.underMaintenance}</h2>
        </div>
      </div>

      {/* ALERTS */}

      <div className="maintenance-reports-section">
        <div className="maintenance-reports-header">
          <div>
            <h2>Maintenance Alerts & Reports</h2>
            <p>Monitor upcoming and overdue maintenance.</p>
          </div>

          <button
            className="maintenance-refresh-button"
            onClick={refreshAllData}
            disabled={reportLoading}
          >
            {reportLoading ? "Refreshing..." : "Refresh Reports"}
          </button>
        </div>

        <div className="maintenance-report-grid">
          <div className="maintenance-report-card">
            <h3>Upcoming Maintenance</h3>
            <p>Scheduled maintenance within the next 7 days.</p>
            <div className="maintenance-report-number">
              {upcomingAlerts.length}
            </div>
            <span>Total Upcoming Alerts</span>

            <div className="maintenance-report-table-wrapper">
              <table className="maintenance-report-table">
                <thead>
                  <tr>
                    <th>Maintenance ID</th>
                    <th>Vehicle</th>
                    <th>Type</th>
                    <th>Service Date</th>
                  </tr>
                </thead>
                <tbody>
                  {upcomingAlerts.length === 0 ? (
                    <tr>
                      <td colSpan="4">No upcoming maintenance alerts.</td>
                    </tr>
                  ) : (
                    upcomingAlerts.map((item, index) => (
                      <tr key={item.maintenance_id || index}>
                        <td>{item.maintenance_number}</td>
                        <td>{item.vehicle_number}</td>
                        <td>{item.maintenance_type}</td>
                        <td>{formatDate(item.service_date)}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div className="maintenance-report-card">
            <h3>Overdue Maintenance</h3>
            <p>Maintenance activities past their scheduled date.</p>
            <div className="maintenance-report-number overdue">
              {overdueAlerts.length}
            </div>
            <span>Total Overdue Alerts</span>

            <div className="maintenance-report-table-wrapper">
              <table className="maintenance-report-table">
                <thead>
                  <tr>
                    <th>Maintenance ID</th>
                    <th>Vehicle</th>
                    <th>Type</th>
                    <th>Days Overdue</th>
                  </tr>
                </thead>
                <tbody>
                  {overdueAlerts.length === 0 ? (
                    <tr>
                      <td colSpan="4">No overdue maintenance alerts.</td>
                    </tr>
                  ) : (
                    overdueAlerts.map((item, index) => (
                      <tr key={item.maintenance_id || index}>
                        <td>{item.maintenance_number}</td>
                        <td>{item.vehicle_number}</td>
                        <td>{item.maintenance_type}</td>
                        <td>{item.days_overdue} days</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* DETAILED REPORTS */}

        {canViewDetailedReports && (
          <>
            <div className="maintenance-report-card maintenance-full-report">
              <h3>Maintenance Completion Report</h3>

              {completionReport ? (
                <>
                  <div className="maintenance-report-grid">
                    <div className="maintenance-report-metric">
                      <span>Total Records</span>
                      <strong>{completionReport.total_records}</strong>
                    </div>
                    <div className="maintenance-report-metric">
                      <span>Completed</span>
                      <strong>{completionReport.completed}</strong>
                    </div>
                    <div className="maintenance-report-metric">
                      <span>Scheduled</span>
                      <strong>{completionReport.scheduled}</strong>
                    </div>
                    <div className="maintenance-report-metric">
                      <span>In Progress</span>
                      <strong>{completionReport.in_progress}</strong>
                    </div>
                    <div className="maintenance-report-metric">
                      <span>Cancelled</span>
                      <strong>{completionReport.cancelled}</strong>
                    </div>
                    <div className="maintenance-report-metric">
                      <span>Completion Rate</span>
                      <strong>{completionReport.completion_rate}%</strong>
                    </div>
                  </div>

                  <h4>Completed Maintenance Details</h4>

                  <div className="maintenance-report-table-wrapper">
                    <table className="maintenance-report-table">
                      <thead>
                        <tr>
                          <th>Maintenance ID</th>
                          <th>Vehicle</th>
                          <th>Type</th>
                          <th>Service Date</th>
                          <th>Completed Date</th>
                          <th>Cost</th>
                        </tr>
                      </thead>
                      <tbody>
                        {(completionReport.completed_records || []).length === 0 ? (
                          <tr>
                            <td colSpan="6">No completed records.</td>
                          </tr>
                        ) : (
                          completionReport.completed_records.map((item, index) => (
                            <tr key={item.maintenance_number || index}>
                              <td>{item.maintenance_number}</td>
                              <td>{item.vehicle_number}</td>
                              <td>{item.maintenance_type}</td>
                              <td>{formatDate(item.service_date)}</td>
                              <td>{formatDate(item.actual_completion_date)}</td>
                              <td>₹{Number(item.cost || 0).toFixed(2)}</td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </>
              ) : (
                <p>No completion report data available.</p>
              )}
            </div>

            <div className="maintenance-report-card maintenance-full-report">
              <h3>Maintenance Cost Analysis</h3>

              {costReport ? (
                <>
                  <div className="maintenance-report-grid">
                    <div className="maintenance-report-metric">
                      <span>Completed Maintenance</span>
                      <strong>{costReport.total_completed_maintenance}</strong>
                    </div>
                    <div className="maintenance-report-metric">
                      <span>Total Cost</span>
                      <strong>
                        ₹{Number(costReport.total_maintenance_cost || 0).toLocaleString("en-IN")}
                      </strong>
                    </div>
                    <div className="maintenance-report-metric">
                      <span>Average Cost</span>
                      <strong>
                        ₹{Number(costReport.average_cost || 0).toLocaleString("en-IN")}
                      </strong>
                    </div>
                  </div>

                  <h4>Cost by Maintenance Type</h4>

                  <div className="maintenance-report-table-wrapper">
                    <table className="maintenance-report-table">
                      <thead>
                        <tr>
                          <th>Maintenance Type</th>
                          <th>Total Cost</th>
                        </tr>
                      </thead>
                      <tbody>
                        {(costReport.cost_by_maintenance_type || []).length === 0 ? (
                          <tr>
                            <td colSpan="2">No cost records found.</td>
                          </tr>
                        ) : (
                          costReport.cost_by_maintenance_type.map((item, index) => (
                            <tr key={item.maintenance_type || index}>
                              <td>{item.maintenance_type}</td>
                              <td>
                                ₹{Number(item.total_cost || 0).toLocaleString("en-IN")}
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </>
              ) : (
                <p>No cost report data available.</p>
              )}
            </div>

            <div className="maintenance-report-card maintenance-full-report">
              <div className="maintenance-history-heading">
                <div>
                  <h3>Vehicle-wise Maintenance History</h3>
                  <p>View maintenance history for a selected vehicle.</p>
                </div>

                <select
                  className="maintenance-history-select"
                  value={selectedHistoryVehicle}
                  onChange={handleHistoryVehicleChange}
                >
                  <option value="">Select Vehicle</option>
                  {vehicles.map((vehicle) => (
                    <option key={vehicle.id} value={vehicle.id}>
                      {vehicle.registration_number} - {vehicle.vehicle_type}
                    </option>
                  ))}
                </select>
              </div>

              {vehicleHistory && (
                <>
                  <div className="maintenance-report-grid">
                    <div className="maintenance-report-metric">
                      <span>Vehicle Number</span>
                      <strong>{vehicleHistory.vehicle_number}</strong>
                    </div>
                    <div className="maintenance-report-metric">
                      <span>Vehicle Type</span>
                      <strong>{vehicleHistory.vehicle_type}</strong>
                    </div>
                    <div className="maintenance-report-metric">
                      <span>Total Records</span>
                      <strong>{vehicleHistory.total_maintenance_records}</strong>
                    </div>
                    <div className="maintenance-report-metric">
                      <span>Total Cost</span>
                      <strong>
                        ₹{Number(vehicleHistory.total_maintenance_cost || 0).toLocaleString("en-IN")}
                      </strong>
                    </div>
                  </div>

                  <div className="maintenance-report-table-wrapper">
                    <table className="maintenance-report-table">
                      <thead>
                        <tr>
                          <th>Maintenance ID</th>
                          <th>Type</th>
                          <th>Description</th>
                          <th>Service Date</th>
                          <th>Expected Completion</th>
                          <th>Actual Completion</th>
                          <th>Cost</th>
                          <th>Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {(vehicleHistory.maintenance_history || []).length === 0 ? (
                          <tr>
                            <td colSpan="8">No maintenance history found.</td>
                          </tr>
                        ) : (
                          vehicleHistory.maintenance_history.map((item, index) => (
                            <tr key={item.maintenance_number || index}>
                              <td>{item.maintenance_number}</td>
                              <td>{item.maintenance_type}</td>
                              <td>{item.description}</td>
                              <td>{formatDate(item.service_date)}</td>
                              <td>{formatDateTime(item.expected_completion)}</td>
                              <td>{formatDate(item.actual_completion_date)}</td>
                              <td>₹{Number(item.cost || 0).toFixed(2)}</td>
                              <td>{item.status}</td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </div>
          </>
        )}
      </div>

      {/* ADD / EDIT FORM */}

      {showForm && canManageMaintenance && (
        <div className="maintenance-form-card">
          <h2>{editingId ? "Edit Maintenance" : "Schedule New Maintenance"}</h2>

          <form onSubmit={handleSubmit}>
            <div className="maintenance-form-grid">
              <div className="maintenance-field">
                <label>Vehicle *</label>
                <select
                  name="vehicle_id"
                  value={form.vehicle_id}
                  onChange={handleChange}
                  required
                  disabled={Boolean(editingId)}
                >
                  <option value="">Select Vehicle</option>
                  {vehicles.map((vehicle) => (
                    <option key={vehicle.id} value={vehicle.id}>
                      {vehicle.registration_number} - {vehicle.vehicle_type}
                    </option>
                  ))}
                </select>
              </div>

              <div className="maintenance-field">
                <label>Maintenance Type *</label>
                <select
                  name="maintenance_type"
                  value={form.maintenance_type}
                  onChange={handleChange}
                  required
                >
                  <option>Regular Service</option>
                  <option>Repair</option>
                  <option>Inspection</option>
                  <option>Tyre Replacement</option>
                  <option>Oil Change</option>
                  <option>Engine Service</option>
                  <option>Brake Service</option>
                  <option>Other</option>
                </select>
              </div>

              <div className="maintenance-field">
                <label>Service Date *</label>
                <input
                  type="date"
                  name="service_date"
                  value={form.service_date}
                  onChange={handleChange}
                  required
                />
              </div>

              <div className="maintenance-field">
                <label>Scheduled Start Time *</label>
                <input
                  type="time"
                  name="scheduled_start_time"
                  value={form.scheduled_start_time}
                  onChange={handleChange}
                  required
                />
              </div>

              <div className="maintenance-field">
                <label>Expected Completion *</label>
                <input
                  type="datetime-local"
                  name="expected_completion"
                  value={form.expected_completion}
                  onChange={handleChange}
                  required
                />
              </div>

              <div className="maintenance-field">
                <label>Maintenance Cost (₹)</label>
                <input
                  type="number"
                  name="cost"
                  min="0"
                  step="0.01"
                  value={form.cost}
                  onChange={handleChange}
                />
              </div>

              <div className="maintenance-field full-width">
                <label>Description *</label>
                <textarea
                  name="description"
                  value={form.description}
                  onChange={handleChange}
                  rows="3"
                  required
                  placeholder="Describe the maintenance work..."
                />
              </div>

              <div className="maintenance-field full-width">
                <label>Service Notes</label>
                <textarea
                  name="notes"
                  value={form.notes}
                  onChange={handleChange}
                  rows="3"
                  placeholder="Additional service notes..."
                />
              </div>
            </div>

            <div className="maintenance-form-actions">
              <button
                type="button"
                className="maintenance-cancel-button"
                onClick={resetForm}
              >
                Cancel
              </button>

              <button
                type="submit"
                className="maintenance-save-button"
                disabled={loading}
              >
                {loading
                  ? "Saving..."
                  : editingId
                    ? "Update Maintenance"
                    : "Schedule Maintenance"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MAINTENANCE RECORDS */}

      <div className="maintenance-table-card">
        <div className="maintenance-table-heading">
          <div>
            <h2>Maintenance Records</h2>
            <p>View and manage vehicle maintenance activities.</p>
          </div>

          <div className="maintenance-filters">
            <input
              type="text"
              className="maintenance-search"
              placeholder="Search maintenance..."
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />

            <select
              className="maintenance-status-filter"
              value={filterStatus}
              onChange={(event) => setFilterStatus(event.target.value)}
            >
              <option value="All">All Statuses</option>
              <option value="Scheduled">Scheduled</option>
              <option value="In Progress">In Progress</option>
              <option value="Completed">Completed</option>
              <option value="Cancelled">Cancelled</option>
            </select>
          </div>
        </div>

        <div className="maintenance-table-wrapper">
          <table className="maintenance-table">
            <thead>
              <tr>
                <th>Maintenance ID</th>
                <th>Vehicle ID</th>
                <th>Registration</th>
                <th>Vehicle Type</th>
                <th>Assigned Driver</th>
                <th>Assignment Status</th>
                <th>Maintenance Type</th>
                <th>Service Date</th>
                <th>Expected Completion</th>
                <th>Cost</th>
                <th>Vehicle Status</th>
                <th>Maintenance Status</th>
                <th>Actions</th>
              </tr>
            </thead>

            <tbody>
              {filteredRecords.length === 0 ? (
                <tr>
                  <td colSpan="13" className="maintenance-empty">
                    No maintenance records found.
                  </td>
                </tr>
              ) : (
                filteredRecords.map((record) => {
                  const status = String(record.status || "");

                  return (
                    <tr key={record.id}>
                      <td>{record.maintenance_number}</td>
                      <td>{record.vehicle_id}</td>
                      <td>{record.vehicle_number}</td>
                      <td>{record.vehicle_type}</td>
                      <td>{record.assigned_driver}</td>
                      <td>{record.assignment_status}</td>
                      <td>{record.maintenance_type}</td>
                      <td>{formatDate(record.service_date)}</td>
                      <td>{formatDateTime(record.expected_completion)}</td>
                      <td>₹{Number(record.cost || 0).toFixed(2)}</td>
                      <td>{record.vehicle_status}</td>

                      <td>
                        <span
                          className={`maintenance-status ${status
                            .toLowerCase()
                            .replace(/\s+/g, "-")}`}
                        >
                          {status || "Unknown"}
                        </span>
                      </td>

                      <td>
                        <div className="maintenance-action-cell">
                          {canManageMaintenance && status === "Scheduled" && (
                            <>
                              <button
                                className="maintenance-edit-button"
                                onClick={() => editRecord(record)}
                              >
                                Edit
                              </button>

                              <button
                                className="maintenance-start-button"
                                onClick={() => performAction(record.id, "start")}
                              >
                                Start
                              </button>

                              <button
                                className="maintenance-delete-button"
                                onClick={() => performAction(record.id, "cancel")}
                              >
                                Cancel
                              </button>
                            </>
                          )}

                          {canManageMaintenance && status === "In Progress" && (
                            <>
                              <button
                                className="maintenance-edit-button"
                                onClick={() => editRecord(record)}
                              >
                                Edit
                              </button>

                              <button
                                className="maintenance-complete-button"
                                onClick={() => performAction(record.id, "complete")}
                              >
                                Complete
                              </button>

                              <button
                                className="maintenance-delete-button"
                                onClick={() => performAction(record.id, "cancel")}
                              >
                                Cancel
                              </button>
                            </>
                          )}

                          {["Completed", "Cancelled"].includes(status) && (
                            <span className="maintenance-closed-label">
                              Closed
                            </span>
                          )}

                          {!canManageMaintenance &&
                            !["Completed", "Cancelled"].includes(status) && (
                              <span className="maintenance-closed-label">
                                View Only
                              </span>
                            )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        <div className="maintenance-table-footer">
          Showing {filteredRecords.length} of {records.length} maintenance records
        </div>
      </div>
    </div>
  );
}

export default Maintenance;
