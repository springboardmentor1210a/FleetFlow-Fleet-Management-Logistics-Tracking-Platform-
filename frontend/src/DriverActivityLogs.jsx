
import { useEffect, useState } from "react";

import { API } from "./config";

export default function DriverActivityLogs({ token }) {
  const [logs, setLogs] = useState([]);
  const [drivers, setDrivers] = useState([]);
  const [driverId, setDriverId] = useState("");
  const [action, setAction] = useState("");
  const [description, setDescription] = useState("");
  const [filterDriver, setFilterDriver] = useState("");
  const [filterAction, setFilterAction] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const headers = {
    Authorization: `Bearer ${token}`,
    "Content-Type": "application/json",
  };

  async function loadData() {
    try {
      setError("");

      const params = new URLSearchParams();

      if (filterDriver) params.append("driver_id", filterDriver);
      if (filterAction) params.append("action", filterAction);

      const query = params.toString();
      const logsUrl = `${API}/driver-activity-logs${query ? `?${query}` : ""}`;

      const [logsRes, driversRes] = await Promise.all([
        fetch(logsUrl, { headers }),
        fetch(`${API}/drivers`, { headers }),
      ]);

      if (!logsRes.ok || !driversRes.ok) {
        throw new Error("Unable to load activity records.");
      }

      setLogs(await logsRes.json());
      setDrivers(await driversRes.json());
    } catch (err) {
      setError(err.message);
    }
  }

  useEffect(() => {
    loadData();
  }, [filterDriver, filterAction]);

  async function addLog(e) {
    e.preventDefault();
    setError("");
    setNotice("");

    if (!driverId || !action || !description.trim()) {
      setError("Please complete all fields.");
      return;
    }

    setLoading(true);

    try {
      const response = await fetch(`${API}/driver-activity-logs`, {
        method: "POST",
        headers,
        body: JSON.stringify({
          driver_id: Number(driverId),
          action,
          description: description.trim(),
        }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.detail || "Could not save activity.");
      }

      setNotice("Activity logged successfully.");
      setDriverId("");
      setAction("");
      setDescription("");
      await loadData();
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="driver-activity-logs-page">
      <div className="welcome-row">
        <div>
          <span className="eyebrow">DRIVER OPERATIONS</span>
          <h1>Driver Activity Logs</h1>
          <p>Record and monitor driver-related activities.</p>
        </div>
        <button className="secondary-btn" onClick={loadData}>
          Refresh
        </button>
      </div>

      {error && <div className="alert error">{error}</div>}
      {notice && <div className="alert success">{notice}</div>}

      <div className="stats-grid">
        <div className="stat-card">
          <div className="stat-top">
            <span>TOTAL ACTIVITIES</span>
            <div className="stat-icon">▤</div>
          </div>
          <div className="stat-value">{logs.length}</div>
          <div className="stat-caption">Recorded driver activities</div>
        </div>

        <div className="stat-card">
          <div className="stat-top">
            <span>DRIVERS TRACKED</span>
            <div className="stat-icon">♙</div>
          </div>
          <div className="stat-value">
            {new Set(logs.map(log => log.driver_id).filter(Boolean)).size}
          </div>
          <div className="stat-caption">Drivers with activity records</div>
        </div>
      </div>

      <div className="form-panel">
        <div className="form-heading">
          <span className="eyebrow">NEW RECORD</span>
          <h2>Record Activity</h2>
          <p>Add an activity entry for a driver.</p>
        </div>

        <form onSubmit={addLog}>
          <div className="form-grid">
            <div className="field">
              <label>Driver *</label>
              <select
                value={driverId}
                onChange={e => setDriverId(e.target.value)}
                required
              >
                <option value="">Select Driver</option>
                {drivers.map(driver => (
                  <option key={driver.id} value={driver.id}>
                    {driver.full_name}
                  </option>
                ))}
              </select>
            </div>

            <div className="field">
              <label>Activity Type *</label>
              <select
                value={action}
                onChange={e => setAction(e.target.value)}
                required
              >
                <option value="">Select Activity</option>
                <option value="Trip Started">Trip Started</option>
                <option value="Trip Completed">Trip Completed</option>
                <option value="Vehicle Assigned">Vehicle Assigned</option>
                <option value="Status Changed">Status Changed</option>
                <option value="Attendance">Attendance</option>
                <option value="Other">Other</option>
              </select>
            </div>

            <div className="field">
              <label>Description *</label>
              <input
                value={description}
                onChange={e => setDescription(e.target.value)}
                placeholder="Enter activity details"
                required
              />
            </div>
          </div>

          <div className="form-actions">
            <button
              className="primary-btn"
              type="submit"
              disabled={loading}
            >
              {loading ? "Saving..." : "Save Activity"}
            </button>
          </div>
        </form>
      </div>

      <div className="panel table-panel">
        <div className="panel-heading">
          <div>
            <span className="eyebrow">DRIVER HISTORY</span>
            <h3>Activity History ({logs.length})</h3>
          </div>
        </div>

        <div className="form-grid" style={{ padding: "16px 20px" }}>
          <div className="field">
            <label>Filter by Driver</label>
            <select
              value={filterDriver}
              onChange={e => setFilterDriver(e.target.value)}
            >
              <option value="">All Drivers</option>
              {drivers.map(driver => (
                <option key={driver.id} value={driver.id}>
                  {driver.full_name}
                </option>
              ))}
            </select>
          </div>

          <div className="field">
            <label>Filter by Activity</label>
            <select
              value={filterAction}
              onChange={e => setFilterAction(e.target.value)}
            >
              <option value="">All Activities</option>
              {[
                "Driver Registered",
                "Driver Updated",
                "Driver Deleted",
                "Status Changed",
                "Vehicle Assigned",
                "Attendance",
                "Check In",
                "Check Out",
                "Trip Started",
                "Trip Completed",
                "Other",
                "Test"
              ].map(item => (
                <option key={item} value={item}>{item}</option>
              ))}
            </select>
          </div>

          <div className="field" style={{ justifyContent: "end" }}>
            <label> </label>
            <button
              type="button"
              className="secondary-btn"
              onClick={() => {
                setFilterDriver("");
                setFilterAction("");
              }}
            >
              Clear Filters
            </button>
          </div>
        </div>

        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>DRIVER</th>
                <th>ACTIVITY</th>
                <th>DESCRIPTION</th>
                <th>PERFORMED BY</th>
                <th>DATE & TIME</th>
              </tr>
            </thead>
            <tbody>
              {logs.map(log => (
                <tr key={log.id}>
                  <td className="registration">{log.driver_name}</td>
                  <td>{log.action}</td>
                  <td>{log.description}</td>
                  <td>{log.performed_by || "—"}</td>
                  <td>
                    {log.created_at
                      ? new Date(log.created_at).toLocaleString()
                      : "—"}
                  </td>
                </tr>
              ))}

              {logs.length === 0 && (
                <tr>
                  <td colSpan="5" className="empty-table">
                    No activity records found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
