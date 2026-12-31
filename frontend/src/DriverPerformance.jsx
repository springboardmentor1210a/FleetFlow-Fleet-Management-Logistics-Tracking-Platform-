
import { useEffect, useState } from "react";
import { API } from "./config";

export default function DriverPerformance({ token }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  async function loadPerformance() {
    setLoading(true);
    setError("");

    try {
      const response = await fetch(`${API}/driver/performance`, {
        headers: {
          Authorization: `Bearer ${token}`
        }
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          result.detail || "Unable to load performance."
        );
      }

      setData(result);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadPerformance();
  }, [token]);

  if (loading) {
    return <div className="panel">Loading your performance...</div>;
  }

  if (error) {
    return <div className="alert error">{error}</div>;
  }

  if (!data) return null;

  const metrics = [
    ["TOTAL TRIPS", data.total_trips],
    ["COMPLETED TRIPS", data.completed_trips],
    ["CANCELLED TRIPS", data.cancelled_trips],
    ["COMPLETED DELIVERIES", data.completed_deliveries],
    ["DELAYED DELIVERIES", data.delayed_deliveries],
    ["TRIP COMPLETION RATE", `${data.trip_completion_rate}%`]
  ];

  return (
    <div className="driver-dashboard">
      <div className="welcome-row">
        <div>
          <span className="eyebrow">DRIVER PORTAL</span>
          <h1>My Performance</h1>
          <p>Review your trip and delivery performance.</p>
        </div>

        <button
          className="secondary-btn"
          onClick={loadPerformance}
        >
          Refresh
        </button>
      </div>

      <div className="stats-grid">
        {metrics.map(([label, value]) => (
          <div className="stat-card" key={label}>
            <div className="stat-top">
              <span>{label}</span>
            </div>
            <div className="stat-value">{value ?? 0}</div>
          </div>
        ))}
      </div>

      <div className="panel table-panel">
        <div className="panel-heading">
          <div>
            <span className="eyebrow">DRIVER HISTORY</span>
            <h3>My Activity History</h3>
          </div>
          <span className="status-badge present">
            {data.activity_history.length} RECORDS
          </span>
        </div>

        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>ACTIVITY</th>
                <th>DESCRIPTION</th>
                <th>PERFORMED BY</th>
                <th>DATE & TIME</th>
              </tr>
            </thead>

            <tbody>
              {data.activity_history.map(log => (
                <tr key={log.id}>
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

              {data.activity_history.length === 0 && (
                <tr>
                  <td colSpan="4" className="empty-table">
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
