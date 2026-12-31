
import { useEffect, useState, useCallback } from "react";
import { API } from "./config";

function BackgroundJobs({ token, user }) {
  const [status, setStatus] = useState(null);
  const [history, setHistory] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState("");
  const [lastUpdated, setLastUpdated] = useState(null);

  const canRunMaintenance = user?.role === "Fleet Manager";

  const apiRequest = async (path, options = {}) => {
    const response = await fetch(`${API}${path}`, {
      ...options,
      headers: {
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...options.headers
      }
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      throw new Error(data.detail || `Request failed (${response.status})`);
    }

    return data;
  };

  const loadData = useCallback(async (showLoader = false) => {
    try {
      if (showLoader) setLoading(true);
      setError("");

      const [statusData, historyData] = await Promise.all([
        apiRequest("/background-jobs/status"),
        apiRequest("/background-jobs/history")
      ]);

      setStatus(statusData);
      setHistory(
        Array.isArray(historyData)
          ? historyData
          : historyData.jobs || []
      );
      setTotal(
        Array.isArray(historyData)
          ? historyData.length
          : historyData.total ?? 0
      );

      setLastUpdated(new Date());
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    loadData(true);

    const interval = setInterval(() => {
      loadData();
    }, 15000);

    return () => clearInterval(interval);
  }, [loadData]);

  async function runMaintenanceCheck() {
    try {
      setRunning(true);
      setError("");

      await apiRequest("/background-jobs/run-maintenance-check", {
        method: "POST"
      });

      for (let i = 0; i < 15; i++) {
        await new Promise(resolve => setTimeout(resolve, 2000));

        const historyData = await apiRequest("/background-jobs/history");
        const jobs = Array.isArray(historyData)
          ? historyData
          : historyData.jobs || [];

        setHistory(jobs);
        setTotal(
          Array.isArray(historyData)
            ? jobs.length
            : historyData.total ?? jobs.length
        );

        const latest = jobs[0];

        if (
          latest &&
          ["SUCCESS", "FAILURE"].includes(
            String(latest.status).toUpperCase()
          )
        ) {
          break;
        }
      }

      await loadData();
    } catch (err) {
      setError(err.message);
    } finally {
      setRunning(false);
    }
  }

  function parseResult(result) {
    if (!result) return null;

    try {
      return typeof result === "string"
        ? JSON.parse(result)
        : result;
    } catch {
      return null;
    }
  }

  function formatDate(value) {
    if (!value) return "-";

    const date = new Date(value);

    return Number.isNaN(date.getTime())
      ? "-"
      : date.toLocaleString();
  }

  function getTaskLabel(name) {
    if (name?.includes("check_maintenance_alerts")) {
      return "Maintenance Alerts";
    }

    if (name?.includes("check_vehicle_inspection_alerts")) {
      return "Vehicle Inspection Alerts";
    }

    if (name?.includes("check_shipment_alerts")) {
      return "Shipment Alerts";
    }

    return name || "Background Task";
  }

  function renderResult(item) {
    const result = parseResult(item.result);

    if (String(item.status).toUpperCase() === "FAILURE") {
      return (
        <span className="job-result-error">
          {item.result || "Task failed"}
        </span>
      );
    }

    if (!result) return "-";

    return (
      <div className="job-result">
        <span>Records checked: {result.total_records_checked ?? "-"}</span>
        <span>Alerts: {result.total_alerts ?? "-"}</span>
        <span>
          Notifications created: {result.notifications_created ?? "-"}
        </span>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="panel">
        Loading background job information...
      </div>
    );
  }

  const successful = history.filter(
    item => String(item.status).toUpperCase() === "SUCCESS"
  ).length;

  const failed = history.filter(
    item => String(item.status).toUpperCase() === "FAILURE"
  ).length;

  const pending = history.filter(
    item => ["PENDING", "STARTED", "RUNNING"].includes(
      String(item.status).toUpperCase()
    )
  ).length;

  return (
    <div className="analytics-page background-jobs-page">
      <div className="welcome-row">
        <div>
          <span className="eyebrow">SYSTEM AUTOMATION</span>
          <h1>Background Jobs</h1>
          <p>
            Monitor automated maintenance, inspection and shipment alerts.
          </p>
          <small>
            Last updated: {lastUpdated?.toLocaleTimeString() || "-"}
          </small>
        </div>

        <button
          className="secondary-btn"
          onClick={() => loadData()}
        >
          Refresh
        </button>
      </div>

      {error && <div className="alert error">{error}</div>}

      <div className="stats-grid">
        <div className="stat-card">
          <span className="eyebrow">CELERY WORKER</span>
          <h2>{status?.worker_status || "UNKNOWN"}</h2>
        </div>

        <div className="stat-card">
          <span className="eyebrow">BEAT SCHEDULER</span>
          <h2>{status?.beat_status || "UNKNOWN"}</h2>
          <p>
            Configured interval: {status?.schedule_hours ?? "-"} hours
          </p>
        </div>

        <div className="stat-card">
          <span className="eyebrow">TOTAL EXECUTIONS</span>
          <h2>{status?.total_executions ?? total}</h2>
        </div>

        <div className="stat-card">
          <span className="eyebrow">SUCCESSFUL</span>
          <h2>{successful}</h2>
        </div>

        <div className="stat-card">
          <span className="eyebrow">FAILED</span>
          <h2>{failed}</h2>
        </div>

        <div className="stat-card">
          <span className="eyebrow">IN PROGRESS</span>
          <h2>{pending}</h2>
        </div>
      </div>

      <div className="panel">
        <div className="welcome-row">
          <div>
            <h2>Scheduled Background Tasks</h2>
            <p>Automated jobs managed by Celery Beat.</p>
          </div>
        </div>

        <div className="job-task-grid">
          <div className="job-task-card">
            <h3>Maintenance Alerts</h3>
            <p>Identifies upcoming and overdue vehicle maintenance.</p>
            <span>Schedule: Daily</span>
          </div>

          <div className="job-task-card">
            <h3>Vehicle Inspection Alerts</h3>
            <p>Identifies inspections that are due or overdue.</p>
            <span>Schedule: Daily</span>
          </div>

          <div className="job-task-card">
            <h3>Shipment Alerts</h3>
            <p>Identifies shipments approaching or exceeding delivery ETA.</p>
            <span>Schedule: Hourly</span>
          </div>
        </div>
      </div>

      {canRunMaintenance && (
        <div className="panel">
          <div className="welcome-row">
            <div>
              <h2>Manual Maintenance Check</h2>
              <p>
                Manually trigger the maintenance alert background task.
              </p>
            </div>

            <button
              className="primary-btn"
              onClick={runMaintenanceCheck}
              disabled={
                running ||
                status?.worker_status !== "ONLINE"
              }
            >
              {running ? "Running..." : "Run Maintenance Check"}
            </button>
          </div>

          {status?.worker_status !== "ONLINE" && (
            <p className="alert error">
              Celery worker is offline. Start the worker first.
            </p>
          )}
        </div>
      )}

      <div className="panel">
        <div className="welcome-row">
          <div>
            <h2>Execution History</h2>
            <p>Latest background task executions.</p>
          </div>

          <span className="eyebrow">
            {history.length} RECORDS
          </span>
        </div>

        {history.length === 0 ? (
          <p>No background task executions found.</p>
        ) : (
          <div style={{ overflowX: "auto" }}>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Task</th>
                  <th>Status</th>
                  <th>Started</th>
                  <th>Completed</th>
                  <th>Result</th>
                </tr>
              </thead>

              <tbody>
                {history.map(item => (
                  <tr key={item.id}>
                    <td>
                      <strong>{getTaskLabel(item.task_name)}</strong>
                      <br />
                      <small>{item.task_id}</small>
                    </td>

                    <td>
                      <span
                        className={`job-status job-status-${String(
                          item.status
                        ).toLowerCase()}`}
                      >
                        {item.status}
                      </span>
                    </td>

                    <td>{formatDate(item.started_at)}</td>
                    <td>{formatDate(item.completed_at)}</td>
                    <td>{renderResult(item)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

export default BackgroundJobs;
