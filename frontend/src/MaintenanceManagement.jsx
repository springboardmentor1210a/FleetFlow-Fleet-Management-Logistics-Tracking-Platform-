
import { useEffect, useState } from "react";

import { API } from "./config";

function MaintenanceManagement({ token }) {
  const [records, setRecords] = useState([]);
  const [alerts, setAlerts] = useState([]);
  const [vehicles, setVehicles] = useState([]);
  const [analytics, setAnalytics] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [editingId, setEditingId] = useState(null);
  const [inspections, setInspections] = useState([]);
  const [inspectionEditingId, setInspectionEditingId] = useState(null);
  const [inspectionFilter, setInspectionFilter] = useState("All");
  const [inspectionLoading, setInspectionLoading] = useState(false);

  const [inspectionForm, setInspectionForm] = useState({
    vehicle_id: "",
    inspection_type: "General Safety Inspection",
    inspection_date: "",
    next_due_date: "",
    result: "Pending",
    remarks: ""
  });

  const [form, setForm] = useState({
    vehicle_id: "",
    service_type: "Regular Service",
    description: "",
    scheduled_date: "",
    cost: "0",
    status: "Scheduled"
  });

  function toLocalDateTime(date) {
    const d = new Date(date);
    d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
    return d.toISOString().slice(0, 16);
  }

  async function request(path, options = {}) {
    const response = await fetch(`${API}${path}`, {
      ...options,
      headers: {
        ...(options.body ? { "Content-Type": "application/json" } : {}),
        Authorization: `Bearer ${token}`,
        ...options.headers
      }
    });

    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.detail || "Request failed");
    return data;
  }

  async function loadData() {
    try {
      const [
        maintenanceData,
        alertData,
        vehicleData,
        analyticsData,
        inspectionData
      ] = await Promise.all([
        request("/maintenance"),
        request("/maintenance/alerts"),
        request("/vehicles"),
        request("/analytics/maintenance"),
        request("/vehicle-inspections")
      ]);

      setRecords(maintenanceData);
      setAlerts(alertData);
      setVehicles(vehicleData);
      setAnalytics(analyticsData);
      setInspections(inspectionData);
    } catch (err) {
      setError(err.message);
    }
  }

  useEffect(() => {
    loadData();
  }, []);

  async function scheduleMaintenance(e) {
    e.preventDefault();
    setLoading(true);
    setError("");
    setNotice("");

    try {
      await request(
        editingId
          ? `/maintenance/${editingId}`
          : "/maintenance",
        {
          method: editingId ? "PUT" : "POST",
          body: JSON.stringify({
            ...form,
            vehicle_id: Number(form.vehicle_id),
            cost: Number(form.cost),
            scheduled_date: new Date(form.scheduled_date).toISOString()
          })
        }
      );

      setNotice(
        editingId
          ? "Maintenance record updated successfully."
          : "Maintenance scheduled successfully."
      );

      setEditingId(null);

      setForm({
        vehicle_id: "",
        service_type: "Regular Service",
        description: "",
        scheduled_date: "",
        cost: "0",
        status: "Scheduled"
      });

      await loadData();
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function updateStatus(id, status) {
    setError("");
    setNotice("");

    try {
      await request(`/maintenance/${id}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status })
      });

      setNotice("Maintenance status updated.");
      await loadData();
    } catch (err) {
      setError(err.message);
    }
  }

  function startEdit(record) {
    setEditingId(record.id);

    setForm({
      vehicle_id: String(record.vehicle_id),
      service_type: record.service_type,
      description: record.description || "",
      scheduled_date: toLocalDateTime(record.scheduled_date),
      cost: String(record.cost),
      status: record.status
    });

    setError("");
    setNotice("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function cancelEdit() {
    setEditingId(null);

    setForm({
      vehicle_id: "",
      service_type: "Regular Service",
      description: "",
      scheduled_date: "",
      cost: "0",
      status: "Scheduled"
    });

    setError("");
    setNotice("");
  }

  async function deleteMaintenance(id) {
    if (!window.confirm("Are you sure you want to delete this maintenance record?")) {
      return;
    }

    setError("");
    setNotice("");

    try {
      await request(`/maintenance/${id}`, {
        method: "DELETE"
      });

      if (editingId === id) {
        cancelEdit();
      }

      setNotice("Maintenance record deleted successfully.");
      await loadData();
    } catch (err) {
      setError(err.message);
    }
  }

  function resetInspectionForm() {
    setInspectionEditingId(null);
    setInspectionForm({
      vehicle_id: "",
      inspection_type: "General Safety Inspection",
      inspection_date: "",
      next_due_date: "",
      result: "Pending",
      remarks: ""
    });
  }

  async function saveInspection(e) {
    e.preventDefault();
    setInspectionLoading(true);
    setError("");
    setNotice("");

    try {
      const payload = {
        ...inspectionForm,
        vehicle_id: Number(inspectionForm.vehicle_id),
        inspection_date: new Date(inspectionForm.inspection_date).toISOString(),
        next_due_date: inspectionForm.next_due_date
          ? new Date(inspectionForm.next_due_date).toISOString()
          : null
      };

      await request(
        inspectionEditingId
          ? `/vehicle-inspections/${inspectionEditingId}`
          : "/vehicle-inspections",
        {
          method: inspectionEditingId ? "PUT" : "POST",
          body: JSON.stringify(payload)
        }
      );

      setNotice(
        inspectionEditingId
          ? "Inspection updated successfully."
          : "Inspection recorded successfully."
      );

      resetInspectionForm();
      await loadData();
    } catch (err) {
      setError(err.message);
    } finally {
      setInspectionLoading(false);
    }
  }

  function editInspection(record) {
    setInspectionEditingId(record.id);

    setInspectionForm({
      vehicle_id: String(record.vehicle_id),
      inspection_type: record.inspection_type,
      inspection_date: toLocalDateTime(record.inspection_date),
      next_due_date: record.next_due_date
        ? toLocalDateTime(record.next_due_date)
        : "",
      result: record.result,
      remarks: record.remarks || ""
    });

    setError("");
    setNotice("");
  }

  async function deleteInspection(id) {
    if (!window.confirm("Delete this inspection record?")) return;

    setError("");
    setNotice("");

    try {
      await request(`/vehicle-inspections/${id}`, {
        method: "DELETE"
      });

      if (inspectionEditingId === id) {
        resetInspectionForm();
      }

      setNotice("Inspection deleted successfully.");
      await loadData();
    } catch (err) {
      setError(err.message);
    }
  }

  const filteredInspections = inspections.filter(record =>
    inspectionFilter === "All" || record.result === inspectionFilter
  );

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const sevenDaysLater = new Date();
  sevenDaysLater.setDate(sevenDaysLater.getDate() + 7);
  sevenDaysLater.setHours(23, 59, 59, 999);

  const inspectionDueStats = inspections.reduce(
    (stats, record) => {
      if (record.next_due_date) {
        const dueDate = new Date(record.next_due_date);
        dueDate.setHours(0, 0, 0, 0);

        if (dueDate < today) {
          stats.overdue++;
        } else if (dueDate <= sevenDaysLater) {
          stats.dueSoon++;
        }
      }

      return stats;
    },
    {
      overdue: 0,
      dueSoon: 0,
      failed: inspections.filter(record => record.result === "Failed").length
    }
  );

  const inspectionAlerts = inspections
    .filter(record => {
      if (record.result === "Failed") return true;
      if (!record.next_due_date) return false;

      const dueDate = new Date(record.next_due_date);
      dueDate.setHours(0, 0, 0, 0);

      return dueDate <= sevenDaysLater;
    })
    .sort((a, b) =>
      new Date(a.next_due_date || 0) - new Date(b.next_due_date || 0)
    );
  return (
    <div className="maintenance-management-page">
      <div className="welcome-row">
        <div>
          <span className="eyebrow">FLEET OPERATIONS</span>
          <h1>Maintenance Management</h1>
          <p>Schedule vehicle servicing and monitor maintenance activities.</p>
        </div>
      </div>

      {error && <div className="alert error">{error}</div>}
      {notice && <div className="alert success">{notice}</div>}

      <div className="stats-grid">
        <Stat label="TOTAL RECORDS" value={records.length} />
        <Stat label="SCHEDULED" value={records.filter(r => r.status === "Scheduled").length} />
        <Stat label="IN PROGRESS" value={records.filter(r => r.status === "In Progress").length} />
        <Stat label="UPCOMING ALERTS" value={alerts.length} />
      </div>

      {analytics && (
        <>
          <div className="stats-grid">
            <Stat label="OVERDUE" value={analytics.overdue} />
            <Stat label="UPCOMING (7 DAYS)" value={analytics.upcoming} />
            <Stat label="COMPLETED" value={analytics.completed} />
            <Stat
              label="TOTAL MAINTENANCE COST"
              value={`₹${Number(analytics.total_maintenance_cost).toLocaleString("en-IN")}`}
            />
          </div>

          <div className="panel table-panel">
            <div className="panel-heading">
              <div>
                <span className="eyebrow">MAINTENANCE ANALYTICS</span>
                <h3>Service-wise Report</h3>
              </div>
            </div>

            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>SERVICE TYPE</th>
                    <th>RECORDS</th>
                    <th>TOTAL COST</th>
                  </tr>
                </thead>
                <tbody>
                  {analytics.service_breakdown.map(service => (
                    <tr key={service.service_type}>
                      <td>{service.service_type}</td>
                      <td>{service.records}</td>
                      <td>
                        ₹{Number(service.total_cost).toLocaleString("en-IN")}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="panel-heading">
              <h3>Status Breakdown</h3>
            </div>

            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>STATUS</th>
                    <th>RECORD COUNT</th>
                  </tr>
                </thead>
                <tbody>
                  {Object.entries(analytics.status_breakdown).map(
                    ([status, count]) => (
                      <tr key={status}>
                        <td>{status}</td>
                        <td>{count}</td>
                      </tr>
                    )
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
      {/* INSPECTION DUE ALERTS */}

      <div className="panel">
        <div className="panel-heading">
          <div>
            <span className="eyebrow">INSPECTION REMINDERS</span>
            <h3>Inspection Due Alerts</h3>
          </div>
        </div>

        {inspectionDueStats.overdue === 0 &&
          inspectionDueStats.dueSoon === 0 &&
          inspectionDueStats.failed === 0 ? (
          <p className="empty-table">No inspection alerts at the moment.</p>
        ) : (
          <div className="alert-list">
            {inspections
              .filter(record => {
                if (record.result === "Failed") return true;
                if (!record.next_due_date) return false;

                const dueDate = new Date(record.next_due_date);
                dueDate.setHours(0, 0, 0, 0);

                return dueDate <= sevenDaysLater;
              })
              .sort((a, b) =>
                new Date(a.next_due_date || 0) -
                new Date(b.next_due_date || 0)
              )
              .map(record => {
                const dueDate = record.next_due_date
                  ? new Date(record.next_due_date)
                  : null;

                const isOverdue = dueDate && dueDate < today;
                const isFailed = record.result === "Failed";

                return (
                  <div className="alert-item" key={record.id}>
                    <div>
                      <strong>
                        {vehicles.find(v => v.id === record.vehicle_id)
                          ?.registration_number || `Vehicle ${record.vehicle_id}`}
                      </strong>
                      <p>{record.inspection_type}</p>
                      <small>
                        {dueDate
                          ? `Next due: ${dueDate.toLocaleDateString()}`
                          : "No due date"}
                      </small>
                    </div>

                    <span className={
                      isFailed || isOverdue
                        ? "status-badge danger"
                        : "status-badge warning"
                    }>
                      {isFailed
                        ? "Failed"
                        : isOverdue
                          ? "Overdue"
                          : "Due Soon"}
                    </span>
                  </div>
                );
              })}
          </div>
        )}
      </div>
      <div className="maintenance-two-column maintenance-service-layout">
      <div className="form-panel">
        <div className="form-heading">
          <span className="eyebrow">SERVICE PLANNING</span>
          <h2>{editingId ? "Edit Maintenance" : "Schedule Maintenance"}</h2>
          <p>Create a maintenance record for a registered vehicle.</p>
        </div>

        <form className="vehicle-form" onSubmit={scheduleMaintenance}>
          <div className="form-grid">
            <div className="field">
              <label>Vehicle *</label>
              <select required value={form.vehicle_id}
                onChange={e => setForm({ ...form, vehicle_id: e.target.value })}>
                <option value="">Select vehicle</option>
                {vehicles.map(v => (
                  <option key={v.id} value={v.id}>
                    {v.registration_number}
                  </option>
                ))}
              </select>
            </div>

            <div className="field">
              <label>Service Type *</label>
              <select value={form.service_type}
                onChange={e => setForm({ ...form, service_type: e.target.value })}>
                <option>Regular Service</option>
                <option>Engine Repair</option>
                <option>Tyre Replacement</option>
                <option>Brake Inspection</option>
                <option>Battery Service</option>
                <option>Other</option>
              </select>
            </div>

            <div className="field">
              <label>Scheduled Date *</label>
              <input required type="datetime-local"
                value={form.scheduled_date}
                onChange={e => setForm({ ...form, scheduled_date: e.target.value })} />
            </div>

            <div className="field">
              <label>Estimated Cost (₹)</label>
              <input type="number" min="0" required value={form.cost}
                onChange={e => setForm({ ...form, cost: e.target.value })} />
            </div>

            <div className="field">
              <label>Initial Status</label>
              <select value={form.status}
                onChange={e => setForm({ ...form, status: e.target.value })}>
                <option>Scheduled</option>
                <option>In Progress</option>
              </select>
            </div>

            <div className="field">
              <label>Description</label>
              <input value={form.description}
                onChange={e => setForm({ ...form, description: e.target.value })}
                placeholder="Service details" />
            </div>
          </div>

          <div className="form-actions">
            <button className="primary-btn" disabled={loading}>
              {loading
                ? "Saving..."
                : editingId
                  ? "Update Maintenance"
                  : "Schedule Maintenance"}
            </button>

            {editingId && (
              <button
                type="button"
                className="edit-action"
                onClick={cancelEdit}
              >
                Cancel
              </button>
            )}
          </div>
        </form>
      </div>

      <div className="panel table-panel">
        <div className="panel-heading">
          <div>
            <span className="eyebrow">MAINTENANCE ALERTS</span>
            <h3>Upcoming Service</h3>
          </div>
        </div>

        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>VEHICLE ID</th>
                <th>SERVICE</th>
                <th>SCHEDULED DATE</th>
                <th>ALERT</th>
              </tr>
            </thead>
            <tbody>
              {alerts.length === 0 ? (
                <tr><td colSpan="4" className="empty-table">No upcoming maintenance alerts.</td></tr>
              ) : alerts.map(alert => (
                <tr key={alert.id}>
                  <td>{alert.vehicle_id}</td>
                  <td>{alert.service_type}</td>
                  <td>{new Date(alert.scheduled_date).toLocaleString()}</td>
                  <td>{alert.alert}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      </div>

      <div className="panel table-panel">
        <div className="panel-heading">
          <div>
            <span className="eyebrow">SERVICE HISTORY</span>
            <h3>Maintenance Records ({records.length})</h3>
          </div>
        </div>

        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>VEHICLE ID</th>
                <th>SERVICE TYPE</th>
                <th>SCHEDULED DATE</th>
                <th>COST</th>
                <th>STATUS</th>
                <th>UPDATE STATUS</th>
                <th>ACTIONS</th>
              </tr>
            </thead>
            <tbody>
              {records.length === 0 ? (
                <tr>
                  <td colSpan="7" className="empty-table">
                    No maintenance records found.
                  </td>
                </tr>
              ) : records.map(record => (
                <tr key={record.id}>
                  <td>{record.vehicle_id}</td>
                  <td>{record.service_type}</td>
                  <td>{new Date(record.scheduled_date).toLocaleDateString()}</td>
                  <td>₹{Number(record.cost).toLocaleString("en-IN")}</td>
                  <td>{record.status}</td>
                  <td>
                    <select
                      value={record.status}
                      onChange={e => updateStatus(record.id, e.target.value)}
                    >
                      <option>Scheduled</option>
                      <option>In Progress</option>
                      <option>Completed</option>
                      <option>Cancelled</option>
                    </select>
                  </td>

                  <td>
                    <button
                      type="button"
                      className="edit-action"
                      onClick={() => startEdit(record)}
                    >
                      Edit
                    </button>

                    <button
                      type="button"
                      className="delete-action"
                      onClick={() => deleteMaintenance(record.id)}
                    >
                      Delete
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* VEHICLE INSPECTION SUMMARY */}

      <div className="stats-grid">
        <div className="stat-card">
          <div className="stat-top">
            <span>Overdue Inspections</span>
          </div>
          <div className="stat-value">{inspectionDueStats.overdue}</div>
          <div className="stat-caption">Inspections past their due date</div>
        </div>

        <div className="stat-card">
          <div className="stat-top">
            <span>Due Within 7 Days</span>
          </div>
          <div className="stat-value">{inspectionDueStats.dueSoon}</div>
          <div className="stat-caption">Upcoming vehicle inspections</div>
        </div>

        <div className="stat-card">
          <div className="stat-top">
            <span>Failed Inspections</span>
          </div>
          <div className="stat-value">{inspectionDueStats.failed}</div>
          <div className="stat-caption">Inspections requiring attention</div>
        </div>
      </div>

      {/* INSPECTION ALERTS */}

      <div className="panel table-panel">
        <div className="panel-heading">
          <div>
            <span className="eyebrow">VEHICLE HEALTH ALERTS</span>
            <h3>Inspection Alerts ({inspectionAlerts.length})</h3>
          </div>
        </div>

        {inspectionAlerts.length === 0 ? (
          <p className="empty-table">No inspection alerts.</p>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>VEHICLE</th>
                  <th>INSPECTION</th>
                  <th>NEXT DUE</th>
                  <th>RESULT</th>
                  <th>ALERT</th>
                </tr>
              </thead>

              <tbody>
                {inspectionAlerts.map(record => {
                  const dueDate = record.next_due_date
                    ? new Date(record.next_due_date)
                    : null;

                  const isOverdue =
                    dueDate &&
                    dueDate.setHours(0, 0, 0, 0) < today.getTime();

                  const alertText =
                    record.result === "Failed"
                      ? "Failed Inspection"
                      : isOverdue
                        ? "Overdue"
                        : "Due Soon";

                  return (
                    <tr key={record.id}>
                      <td>
                        {vehicles.find(v => v.id === record.vehicle_id)
                          ?.registration_number || `Vehicle ${record.vehicle_id}`}
                      </td>
                      <td>{record.inspection_type}</td>
                      <td>
                        {record.next_due_date
                          ? new Date(record.next_due_date).toLocaleDateString()
                          : "-"}
                      </td>
                      <td>{record.result}</td>
                      <td>{alertText}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>



      {/* VEHICLE INSPECTION MANAGEMENT */}

      <div className="stats-grid">
        <div className="stat-card">
          <div className="stat-top">
            <span>Total Inspections</span>
          </div>
          <div className="stat-value">{inspections.length}</div>
          <div className="stat-caption">Recorded inspections</div>
        </div>

        <div className="stat-card">
          <div className="stat-top">
            <span>Overdue Inspections</span>
          </div>
          <div className="stat-value">{inspectionDueStats.overdue}</div>
          <div className="stat-caption">Past next due date</div>
        </div>

        <div className="stat-card">
          <div className="stat-top">
            <span>Due Soon</span>
          </div>
          <div className="stat-value">{inspectionDueStats.dueSoon}</div>
          <div className="stat-caption">Due within 7 days</div>
        </div>

        <div className="stat-card">
          <div className="stat-top">
            <span>Failed Inspections</span>
          </div>
          <div className="stat-value">{inspectionDueStats.failed}</div>
          <div className="stat-caption">Require attention</div>
        </div>
      </div>

      <div className="maintenance-two-column maintenance-inspection-layout">
      <div className="form-panel">
        <div className="form-heading">
          <span className="eyebrow">VEHICLE HEALTH</span>
          <h2>
            {inspectionEditingId ? "Edit Inspection" : "Record Vehicle Inspection"}
          </h2>
          <p>Record inspection results and schedule the next inspection.</p>
        </div>

        <form className="vehicle-form" onSubmit={saveInspection}>
          <div className="form-grid">
            <div className="field">
              <label>Vehicle *</label>
              <select
                required
                value={inspectionForm.vehicle_id}
                onChange={e =>
                  setInspectionForm({
                    ...inspectionForm,
                    vehicle_id: e.target.value
                  })
                }
              >
                <option value="">Select vehicle</option>
                {vehicles.map(v => (
                  <option key={v.id} value={v.id}>
                    {v.registration_number}
                  </option>
                ))}
              </select>
            </div>

            <div className="field">
              <label>Inspection Type *</label>
              <select
                required
                value={inspectionForm.inspection_type}
                onChange={e =>
                  setInspectionForm({
                    ...inspectionForm,
                    inspection_type: e.target.value
                  })
                }
              >
                <option>General Safety Inspection</option>
                <option>Brake Inspection</option>
                <option>Tyre Inspection</option>
                <option>Engine Inspection</option>
                <option>Battery Inspection</option>
                <option>Emission Inspection</option>
                <option>Other</option>
              </select>
            </div>

            <div className="field">
              <label>Inspection Date *</label>
              <input
                type="datetime-local"
                required
                value={inspectionForm.inspection_date}
                onChange={e =>
                  setInspectionForm({
                    ...inspectionForm,
                    inspection_date: e.target.value
                  })
                }
              />
            </div>

            <div className="field">
              <label>Next Due Date</label>
              <input
                type="datetime-local"
                value={inspectionForm.next_due_date}
                onChange={e =>
                  setInspectionForm({
                    ...inspectionForm,
                    next_due_date: e.target.value
                  })
                }
              />
            </div>

            <div className="field">
              <label>Inspection Result *</label>
              <select
                required
                value={inspectionForm.result}
                onChange={e =>
                  setInspectionForm({
                    ...inspectionForm,
                    result: e.target.value
                  })
                }
              >
                <option>Pending</option>
                <option>Passed</option>
                <option>Failed</option>
              </select>
            </div>

            <div className="field">
              <label>Remarks</label>
              <input
                value={inspectionForm.remarks}
                onChange={e =>
                  setInspectionForm({
                    ...inspectionForm,
                    remarks: e.target.value
                  })
                }
                placeholder="Inspection observations"
              />
            </div>
          </div>

          <div className="form-actions">
            <button className="primary-btn" disabled={inspectionLoading}>
              {inspectionLoading
                ? "Saving..."
                : inspectionEditingId
                  ? "Update Inspection"
                  : "Save Inspection"}
            </button>

            {inspectionEditingId && (
              <button
                type="button"
                className="edit-action"
                onClick={resetInspectionForm}
              >
                Cancel
              </button>
            )}
          </div>
        </form>
      </div>

      <div className="panel table-panel">
        <div className="panel-heading">
          <div>
            <span className="eyebrow">INSPECTION HISTORY</span>
            <h3>Vehicle Inspections ({filteredInspections.length})</h3>
          </div>

          <select
            value={inspectionFilter}
            onChange={e => setInspectionFilter(e.target.value)}
          >
            <option>All</option>
            <option>Pending</option>
            <option>Passed</option>
            <option>Failed</option>
          </select>
        </div>

        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>VEHICLE</th>
                <th>INSPECTION TYPE</th>
                <th>INSPECTION DATE</th>
                <th>NEXT DUE</th>
                <th>RESULT</th>
                <th>REMARKS</th>
                <th>ACTIONS</th>
              </tr>
            </thead>

            <tbody>
              {filteredInspections.length === 0 ? (
                <tr>
                  <td colSpan="7" className="empty-table">
                    No inspection records found.
                  </td>
                </tr>
              ) : (
                filteredInspections.map(record => (
                  <tr key={record.id}>
                    <td>
                      {vehicles.find(v => v.id === record.vehicle_id)
                        ?.registration_number || `Vehicle ${record.vehicle_id}`}
                    </td>
                    <td>{record.inspection_type}</td>
                    <td>
                      {new Date(record.inspection_date).toLocaleDateString()}
                    </td>
                    <td>
                      {record.next_due_date
                        ? new Date(record.next_due_date).toLocaleDateString()
                        : "-"}
                    </td>
                    <td>{record.result}</td>
                    <td>{record.remarks || "-"}</td>
                    <td>
                      <button
                        type="button"
                        className="edit-action"
                        onClick={() => editInspection(record)}
                      >
                        Edit
                      </button>

                      <button
                        type="button"
                        className="delete-action"
                        onClick={() => deleteInspection(record.id)}
                      >
                        Delete
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
      </div>
    </div>
  );
}

function Stat({ label, value }) {
  return (
    <div className="stat-card">
      <div className="stat-top"><span>{label}</span></div>
      <div className="stat-value">{value}</div>
      <div className="stat-caption">Maintenance records</div>
    </div>
  );
}

export default MaintenanceManagement;
