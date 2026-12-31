
import { useCallback, useEffect, useState } from "react";
import { API } from "./config";

function getLocalDate() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).formatToParts(new Date());

  const values = {};

  parts.forEach(part => {
    values[part.type] = part.value;
  });

  return `${values.year}-${values.month}-${values.day}`;
}
function formatTime(value) {
  if (!value) return "—";

  // Backend stores naive timestamps representing IST.
  const normalized = value.endsWith("Z") || /[+-]\d{2}:\d{2}$/.test(value)
    ? value
    : `${value}+05:30`;

  return new Date(normalized).toLocaleTimeString("en-IN", {
    timeZone: "Asia/Kolkata",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true
  });
}

function formatDate(value) {
  if (!value) return "—";

  const date = new Date(`${value}T00:00:00+05:30`);

  return date.toLocaleDateString("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "short",
    year: "numeric"
  });
}

function DriverAttendance({ token, isDriver = false }) {
  const [drivers, setDrivers] = useState([]);
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [selectedDate, setSelectedDate] = useState(getLocalDate());
  const [editingId, setEditingId] = useState(null);
  const [editForm, setEditForm] = useState({
    status: "Present",
    remarks: ""
  });

  const [form, setForm] = useState({
    driver_id: "",
    status: "Present",
    remarks: ""
  });

  const request = useCallback(async (path, options = {}) => {
    const response = await fetch(`${API}${path}`, {
      ...options,
      headers: {
        ...(options.body ? { "Content-Type": "application/json" } : {}),
        Authorization: `Bearer ${token}`,
        ...options.headers
      }
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      throw new Error(data.detail || data.message || "Request failed");
    }

    return data;
  }, [token]);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      if (isDriver) {
        const data = await request("/driver/attendance");
        setRecords(Array.isArray(data) ? data : []);
      } else {
        const [driverData, attendanceData] = await Promise.all([
          request("/drivers"),
          request(`/attendance?attendance_date=${selectedDate}`)
        ]);

        setDrivers(Array.isArray(driverData) ? driverData : []);
        setRecords(Array.isArray(attendanceData) ? attendanceData : []);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [isDriver, request, selectedDate]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function addAttendance(e) {
    e.preventDefault();
    setError("");
    setNotice("");
    setSaving(true);

    try {
      await request("/attendance", {
        method: "POST",
        body: JSON.stringify({
          driver_id: Number(form.driver_id),
          attendance_date: selectedDate,
          status: form.status,
          remarks: form.remarks.trim() || null
        })
      });

      setNotice("Attendance recorded successfully.");
      setForm({
        driver_id: "",
        status: "Present",
        remarks: ""
      });

      await loadData();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function updateManagerAttendance(id, action) {
    setError("");
    setNotice("");
    setSaving(true);

    try {
      await request(`/attendance/${id}/${action}`, {
        method: "PATCH"
      });

      setNotice(
        action === "check-in"
          ? "Driver checked in successfully."
          : "Driver checked out successfully."
      );

      await loadData();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  function startEditing(record) {
    setEditingId(record.id);
    setEditForm({
      status: record.status,
      remarks: record.remarks || ""
    });
    setError("");
    setNotice("");
  }

  function cancelEditing() {
    setEditingId(null);
    setEditForm({
      status: "Present",
      remarks: ""
    });
  }

  async function saveAttendanceCorrection(id) {
    setError("");
    setNotice("");
    setSaving(true);

    try {
      await request(`/attendance/${id}`, {
        method: "PATCH",
        body: JSON.stringify({
          status: editForm.status,
          remarks: editForm.remarks.trim() || null
        })
      });

      setNotice("Attendance corrected successfully.");
      cancelEditing();
      await loadData();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function updateDriverAttendance(action) {
    setError("");
    setNotice("");
    setSaving(true);

    try {
      await request(`/driver/attendance/${action}`, {
        method: "POST"
      });

      setNotice(
        action === "check-in"
          ? "Your check-in was recorded successfully."
          : "Your check-out was recorded successfully."
      );

      await loadData();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  const present = records.filter(r => r.status === "Present").length;
  const absent = records.filter(r => r.status === "Absent").length;
  const halfDay = records.filter(r => r.status === "Half Day").length;
  const leave = records.filter(r => r.status === "Leave").length;

  const today = getLocalDate();

  const todayRecord = records.find(
    record => record.attendance_date === today
  );

  const statusClass = status =>
    String(status || "").toLowerCase().replace(/\s+/g, "-");

  return (
    <div className="attendance-page">
      <div className="welcome-row">
        <div>
          <span className="eyebrow">
            {isDriver ? "MY WORK RECORDS" : "DRIVER OPERATIONS"}
          </span>

          <h1>{isDriver ? "My Attendance" : "Driver Attendance"}</h1>

          <p>
            {isDriver
              ? "Manage your daily check-in and check-out and view your attendance history."
              : "Record daily attendance and monitor driver check-in and check-out."}
          </p>
        </div>
      </div>

      {error && <div className="alert error">{error}</div>}
      {notice && <div className="alert success">{notice}</div>}

      {isDriver ? (
        <>
          <div className="stats-grid">
            <div className="stat-card">
              <div className="stat-top"><span>PRESENT</span></div>
              <div className="stat-value">{present}</div>
            </div>

            <div className="stat-card">
              <div className="stat-top"><span>HALF DAY</span></div>
              <div className="stat-value">{halfDay}</div>
            </div>

            <div className="stat-card">
              <div className="stat-top"><span>ON LEAVE</span></div>
              <div className="stat-value">{leave}</div>
            </div>

            <div className="stat-card">
              <div className="stat-top"><span>TOTAL RECORDS</span></div>
              <div className="stat-value">{records.length}</div>
            </div>
          </div>

          <div className="panel" style={{ padding: "22px", marginBottom: "20px" }}>
            <span className="eyebrow">TODAY'S ATTENDANCE</span>
            <h3>{formatDate(today)}</h3>

            <div style={{
              display: "flex",
              flexWrap: "wrap",
              gap: "12px",
              marginTop: "18px"
            }}>
              <div>
                <span className="eyebrow">CHECK IN</span>
                <h3>{formatTime(todayRecord?.check_in)}</h3>
              </div>

              <div>
                <span className="eyebrow">CHECK OUT</span>
                <h3>{formatTime(todayRecord?.check_out)}</h3>
              </div>

              <div>
                <span className="eyebrow">STATUS</span>
                <h3>{todayRecord?.status || "Not checked in"}</h3>
              </div>
            </div>

            <div style={{
              display: "flex",
              flexWrap: "wrap",
              gap: "10px",
              marginTop: "20px"
            }}>
              {!todayRecord?.check_in ? (
                <button
                  className="primary-btn"
                  disabled={saving || loading}
                  onClick={() => updateDriverAttendance("check-in")}
                >
                  {saving ? "Please wait..." : "Check In"}
                </button>
              ) : !todayRecord?.check_out ? (
                <button
                  className="primary-btn"
                  disabled={saving || loading}
                  onClick={() => updateDriverAttendance("check-out")}
                >
                  {saving ? "Please wait..." : "Check Out"}
                </button>
              ) : (
                <span className="status-badge present">
                  Attendance completed
                </span>
              )}
            </div>
          </div>
        </>
      ) : (
        <>
          <div className="stats-grid">
            <div className="stat-card">
              <div className="stat-top"><span>PRESENT</span></div>
              <div className="stat-value">{present}</div>
            </div>

            <div className="stat-card">
              <div className="stat-top"><span>ABSENT</span></div>
              <div className="stat-value">{absent}</div>
            </div>

            <div className="stat-card">
              <div className="stat-top"><span>HALF DAY</span></div>
              <div className="stat-value">{halfDay}</div>
            </div>

            <div className="stat-card">
              <div className="stat-top"><span>ON LEAVE</span></div>
              <div className="stat-value">{leave}</div>
            </div>
          </div>

          <div className="panel" style={{ padding: "20px", marginBottom: "20px" }}>
            <h3>Record Attendance</h3>

            <form onSubmit={addAttendance} className="vehicle-form">
              <div className="form-grid">
                <div className="field">
                  <label>Driver</label>
                  <select
                    required
                    value={form.driver_id}
                    onChange={e =>
                      setForm({ ...form, driver_id: e.target.value })
                    }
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
                  <label>Attendance Status</label>
                  <select
                    value={form.status}
                    onChange={e =>
                      setForm({ ...form, status: e.target.value })
                    }
                  >
                    <option>Present</option>
                    <option>Absent</option>
                    <option>Half Day</option>
                    <option>Leave</option>
                  </select>
                </div>

                <div className="field">
                  <label>Remarks</label>
                  <input
                    value={form.remarks}
                    onChange={e =>
                      setForm({ ...form, remarks: e.target.value })
                    }
                    maxLength={255}
                    placeholder="Optional remarks"
                  />
                </div>
              </div>

              <div className="form-actions">
                <button
                  className="primary-btn"
                  disabled={saving || loading || !drivers.length}
                >
                  {saving ? "Saving..." : "Save Attendance"}
                </button>
              </div>
            </form>
          </div>
        </>
      )}

      <div className="panel table-panel">
        <div className="panel-heading">
          <div>
            <span className="eyebrow">ATTENDANCE HISTORY</span>
            <h3>{isDriver ? "My Records" : "Daily Records"}</h3>
          </div>

          {isDriver ? (
            <span className="status-badge present">
              Latest 90 records
            </span>
          ) : (
            <input
              type="date"
              value={selectedDate}
              onChange={e => setSelectedDate(e.target.value)}
            />
          )}
        </div>

        {loading ? (
          <p style={{ padding: "20px" }}>Loading attendance...</p>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  {!isDriver && <th>DRIVER</th>}
                  <th>DATE</th>
                  <th>STATUS</th>
                  <th>CHECK IN</th>
                  <th>CHECK OUT</th>
                  <th>REMARKS</th>
                  {!isDriver && <th>ACTIONS</th>}
                </tr>
              </thead>


              <tbody>
                {records.length === 0 ? (
                  <tr>
                    <td
                      colSpan={isDriver ? 5 : 7}
                      className="empty-table"
                    >
                      No attendance records found.
                    </td>
                  </tr>
                ) : (
                  records.map(record => (
                    <tr key={record.id}>
                      {!isDriver && <td>{record.driver_name}</td>}

                      <td>{formatDate(record.attendance_date)}</td>

                      <td>
                        {editingId === record.id && !isDriver ? (
                          <select
                            value={editForm.status}
                            onChange={e =>
                              setEditForm({
                                ...editForm,
                                status: e.target.value
                              })
                            }
                            disabled={saving}
                          >
                            <option>Present</option>
                            <option>Absent</option>
                            <option>Half Day</option>
                            <option>Leave</option>
                          </select>
                        ) : (
                          <span className={`status-badge ${statusClass(record.status)}`}>
                            {record.status}
                          </span>
                        )}
                      </td>

                      <td>{formatTime(record.check_in)}</td>
                      <td>{formatTime(record.check_out)}</td>

                      <td>
                        {editingId === record.id && !isDriver ? (
                          <input
                            value={editForm.remarks}
                            onChange={e =>
                              setEditForm({
                                ...editForm,
                                remarks: e.target.value
                              })
                            }
                            maxLength={255}
                            placeholder="Optional remarks"
                            disabled={saving}
                          />
                        ) : (
                          record.remarks || "—"
                        )}
                      </td>

                      {!isDriver && (
                        <td>
                          {editingId === record.id ? (
                            <div style={{
                              display: "flex",
                              gap: "8px",
                              flexWrap: "wrap"
                            }}>
                              <button
                                className="edit-action"
                                disabled={saving}
                                onClick={() => saveAttendanceCorrection(record.id)}
                              >
                                {saving ? "Saving..." : "Save"}
                              </button>

                              <button
                                className="edit-action"
                                disabled={saving}
                                onClick={cancelEditing}
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <div style={{
                              display: "flex",
                              gap: "8px",
                              flexWrap: "wrap"
                            }}>
                              {(record.status === "Present" ||
                                record.status === "Half Day") && (
                                  !record.check_in ? (
                                    <button
                                      className="edit-action"
                                      disabled={saving}
                                      onClick={() =>
                                        updateManagerAttendance(record.id, "check-in")
                                      }
                                    >
                                      Check In
                                    </button>
                                  ) : !record.check_out ? (
                                    <button
                                      className="edit-action"
                                      disabled={saving}
                                      onClick={() =>
                                        updateManagerAttendance(record.id, "check-out")
                                      }
                                    >
                                      Check Out
                                    </button>
                                  ) : (
                                    <span>Completed</span>
                                  )
                                )}

                              <button
                                className="edit-action"
                                disabled={saving}
                                onClick={() => startEditing(record)}
                              >
                                Edit
                              </button>
                            </div>
                          )}
                        </td>
                      )}
                    </tr>
                  ))
                )}
              </tbody>

            </table>
          </div>
        )}
      </div>
    </div>
  );
}

export default DriverAttendance;
