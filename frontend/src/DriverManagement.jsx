
import { useEffect, useState } from "react";

import { API } from "./config";

function DriverManagement({ token, viewOnly = false }) {
  const [drivers, setDrivers] = useState([]);
  const [vehicles, setVehicles] = useState([]);
  const [form, setForm] = useState({
    full_name: "",
    license_number: "",
    phone: "",
    status: "Available"
  });
  const [selectedVehicles, setSelectedVehicles] = useState({});
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [loading, setLoading] = useState(false);
  const [editingDriver, setEditingDriver] = useState(null);

  const [attendance, setAttendance] = useState([]);
  const [attendanceDate, setAttendanceDate] = useState(
    new Date().toLocaleDateString("en-CA")
  );
  const [attendanceForm, setAttendanceForm] = useState({
    driver_id: "",
    attendance_date: new Date().toLocaleDateString("en-CA"),
    status: "Present",
    remarks: ""
  });
  const [attendanceLoading, setAttendanceLoading] = useState(false);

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
      if (viewOnly) {
        const driverData = await request("/drivers");
        setDrivers(driverData);
        return;
      }

      const [driverData, vehicleData, attendanceData] = await Promise.all([
        request("/drivers"),
        request("/vehicles"),
        request("/attendance")
      ]);

      setDrivers(driverData);
      setVehicles(vehicleData);
      setAttendance(attendanceData);
    } catch (err) {
      setError(err.message);
    }
  }

  useEffect(() => {
    loadData();
  }, [viewOnly]);

  async function addDriver(e) {
    e.preventDefault();
    setLoading(true);
    setError("");
    setNotice("");

    try {
      await request(
        editingDriver ? `/drivers/${editingDriver}` : "/drivers",
        {
          method: editingDriver ? "PUT" : "POST",
          body: JSON.stringify(form)
        }
      );

      setForm({
        full_name: "",
        license_number: "",
        phone: "",
        status: "Available"
      });

      setNotice(
        editingDriver
          ? "Driver details updated successfully."
          : "Driver registered successfully."
      );
      setEditingDriver(null);
      await loadData();
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function updateStatus(driverId, status) {
    try {
      await request(`/drivers/${driverId}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status })
      });
      setNotice("Driver status updated.");
      await loadData();
    } catch (err) {
      setError(err.message);
    }
  }

  function editDriver(driver) {
    setEditingDriver(driver.id);

    setForm({
      full_name: driver.full_name || "",
      license_number: driver.license_number || "",
      phone: driver.phone || "",
      status: driver.status || "Available"
    });

    setError("");
    setNotice("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function assignVehicle(driverId) {
    const vehicleId = selectedVehicles[driverId];
    if (!vehicleId) {
      setError("Select a vehicle first.");
      return;
    }

    try {
      await request(`/drivers/${driverId}/assign/${vehicleId}`, {
        method: "POST"
      });
      setNotice("Driver assigned to vehicle.");
      await loadData();
    } catch (err) {
      setError(err.message);
    }
  }
  async function loadAttendance() {
    try {
      const data = await request(
        `/attendance?attendance_date=${attendanceDate}`
      );
      setAttendance(data);
    } catch (err) {
      setError(err.message);
    }
  }

  async function markAttendance(e) {
    e.preventDefault();

    if (!attendanceForm.driver_id) {
      setError("Select a driver.");
      return;
    }

    setAttendanceLoading(true);
    setError("");
    setNotice("");

    try {
      await request("/attendance", {
        method: "POST",
        body: JSON.stringify({
          ...attendanceForm,
          driver_id: Number(attendanceForm.driver_id)
        })
      });

      setNotice("Attendance recorded successfully.");

      setAttendanceForm({
        driver_id: "",
        attendance_date: attendanceDate,
        status: "Present",
        remarks: ""
      });

      await loadAttendance();
    } catch (err) {
      setError(err.message);
    } finally {
      setAttendanceLoading(false);
    }
  }

  async function updateAttendance(attendanceId, action) {
    setError("");
    setNotice("");

    try {
      await request(`/attendance/${attendanceId}/${action}`, {
        method: "PATCH"
      });

      setNotice(
        action === "check-in"
          ? "Driver check-in recorded."
          : "Driver check-out recorded."
      );

      await loadAttendance();
    } catch (err) {
      setError(err.message);
    }
  }

  async function deleteDriver(driverId) {
    if (!window.confirm("Are you sure you want to delete this driver?")) {
      return;
    }

    try {
      await request(`/drivers/${driverId}`, {
        method: "DELETE"
      });

      setNotice("Driver deleted successfully.");
      await loadData();
    } catch (err) {
      setError(err.message);
    }
  }

  function cancelEdit() {
    setEditingDriver(null);
    setForm({
      full_name: "",
      license_number: "",
      phone: "",
      status: "Available"
    });
  }

  const attendanceSummary = {
    total: attendance.length,
    present: attendance.filter(
      record => record.status === "Present"
    ).length,
    absent: attendance.filter(
      record => record.status === "Absent"
    ).length,
    leave: attendance.filter(
      record => ["Leave", "Half Day"].includes(record.status)
    ).length,
    checkedIn: attendance.filter(
      record => record.check_in && !record.check_out
    ).length,
    completed: attendance.filter(
      record => record.check_in && record.check_out
    ).length
  };

  if (viewOnly) {
    return (
      <div className="driver-management-page">
        <div className="welcome-row">
          <div>
            <span className="eyebrow">FLEET DIRECTORY</span>
            <h1>Driver Directory</h1>
            <p>View registered driver details. Editing is restricted.</p>
          </div>
        </div>

        {error && <div className="alert error">{error}</div>}

        <div className="panel table-panel">
          <div className="panel-heading">
            <div>
              <span className="eyebrow">DRIVER INFORMATION</span>
              <h3>Registered Drivers ({drivers.length})</h3>
            </div>
          </div>

          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>NAME</th>
                  <th>LICENSE</th>
                  <th>PHONE</th>
                  <th>STATUS</th>
                </tr>
              </thead>
              <tbody>
                {drivers.length === 0 ? (
                  <tr>
                    <td colSpan="4" className="empty-table">
                      No drivers registered.
                    </td>
                  </tr>
                ) : drivers.map(driver => (
                  <tr key={driver.id}>
                    <td>{driver.full_name}</td>
                    <td>{driver.license_number}</td>
                    <td>{driver.phone}</td>
                    <td>{driver.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="driver-management-page">
      <div className="welcome-row">
        <div>
          <span className="eyebrow">FLEET OPERATIONS</span>
          <h1>Driver Management</h1>
          <p>Register drivers and manage their vehicle assignments.</p>
        </div>
      </div>

      {error && <div className="alert error">{error}</div>}
      {notice && <div className="alert success">{notice}</div>}

      <div className="form-panel">
        <div className="form-heading">
          <h2>{editingDriver ? "Edit Driver" : "Register Driver"}</h2>
          <p>
            {editingDriver
              ? "Update the driver's details."
              : "Add a driver to your fleet."}
          </p>
        </div>

        <form className="vehicle-form" onSubmit={addDriver}>
          <div className="form-grid">
            <div className="field">
              <label>Full Name</label>
              <input required value={form.full_name}
                onChange={e => setForm({ ...form, full_name: e.target.value })} />
            </div>

            <div className="field">
              <label>License Number</label>
              <input required value={form.license_number}
                onChange={e => setForm({ ...form, license_number: e.target.value.toUpperCase() })} />
            </div>

            <div className="field">
              <label>Phone Number</label>
              <input required value={form.phone}
                onChange={e => setForm({ ...form, phone: e.target.value })} />
            </div>
          </div>

          <div className="form-actions">
            <button className="primary-btn" disabled={loading}>
              {loading
                ? "Saving..."
                : editingDriver
                  ? "Update Driver"
                  : "Register Driver"}
            </button>

            {editingDriver && (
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
            <span className="eyebrow">DRIVER DIRECTORY</span>
            <h3>Registered Drivers ({drivers.length})</h3>
          </div>
        </div>

        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>NAME</th>
                <th>LICENSE</th>
                <th>PHONE</th>
                <th>STATUS</th>
                <th>UPDATE STATUS</th>
                <th>ASSIGN VEHICLE</th>
                <th>ACTIONS</th>
              </tr>
            </thead>
            <tbody>
              {drivers.length === 0 ? (
                <tr><td colSpan="7" className="empty-table">No drivers registered.</td></tr>
              ) : drivers.map(driver => (
                <tr key={driver.id}>
                  <td>{driver.full_name}</td>
                  <td>{driver.license_number}</td>
                  <td>{driver.phone}</td>
                  <td>{driver.status}</td>
                  <td>
                    <select value={driver.status}
                      onChange={e => updateStatus(driver.id, e.target.value)}>
                      <option>Available</option>
                      <option>Assigned</option>
                      <option>On Leave</option>
                    </select>
                  </td>
                  <td>
                    <div className="action-buttons">
                      <select
                        value={selectedVehicles[driver.id] || ""}
                        onChange={e => setSelectedVehicles({
                          ...selectedVehicles,
                          [driver.id]: e.target.value
                        })}
                      >
                        <option value="">Select vehicle</option>
                        {vehicles.filter(v => v.status !== "Maintenance").map(v => (
                          <option key={v.id} value={v.id}>
                            {v.registration_number}
                          </option>
                        ))}
                      </select>
                      <button className="edit-action"
                        onClick={() => assignVehicle(driver.id)}>
                        Assign
                      </button>
                    </div>
                  </td>
                  <td>
                    <div className="action-buttons">
                      <button
                        className="edit-action"
                        onClick={() => editDriver(driver)}
                      >
                        Edit
                      </button>
                      <button
                        className="delete-action"
                        onClick={() => deleteDriver(driver.id)}
                      >
                        Delete
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="form-panel" style={{ marginTop: "24px" }}>
        <div className="form-heading">
          <h2>Driver Attendance</h2>
          <p>Record attendance and manage daily check-in and check-out.</p>
        </div>

        <form className="vehicle-form" onSubmit={markAttendance}>
          <div className="form-grid">
            <div className="field">
              <label>Driver</label>
              <select
                required
                value={attendanceForm.driver_id}
                onChange={e => setAttendanceForm({
                  ...attendanceForm,
                  driver_id: e.target.value
                })}
              >
                <option value="">Select driver</option>
                {drivers.map(driver => (
                  <option key={driver.id} value={driver.id}>
                    {driver.full_name}
                  </option>
                ))}
              </select>
            </div>

            <div className="field">
              <label>Attendance Date</label>
              <input
                type="date"
                required
                value={attendanceForm.attendance_date}
                onChange={e => {
                  setAttendanceForm({
                    ...attendanceForm,
                    attendance_date: e.target.value
                  });
                }}
              />
            </div>

            <div className="field">
              <label>Status</label>
              <select
                value={attendanceForm.status}
                onChange={e => setAttendanceForm({
                  ...attendanceForm,
                  status: e.target.value
                })}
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
                value={attendanceForm.remarks}
                placeholder="Optional remarks"
                onChange={e => setAttendanceForm({
                  ...attendanceForm,
                  remarks: e.target.value
                })}
              />
            </div>
          </div>

          <div className="form-actions">
            <button
              className="primary-btn"
              disabled={attendanceLoading}
            >
              {attendanceLoading ? "Saving..." : "Record Attendance"}
            </button>
          </div>
        </form>
      </div>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))",
          gap: "14px",
          marginTop: "24px",
          marginBottom: "24px"
        }}
      >
        {[
          ["Total Records", attendanceSummary.total],
          ["Present", attendanceSummary.present],
          ["Absent", attendanceSummary.absent],
          ["Leave / Half Day", attendanceSummary.leave],
          ["Currently Checked In", attendanceSummary.checkedIn],
          ["Completed Shifts", attendanceSummary.completed]
        ].map(([label, value]) => (
          <div
            key={label}
            className="panel"
            style={{ padding: "18px" }}
          >
            <div style={{
              fontSize: "12px",
              opacity: 0.7,
              marginBottom: "10px"
            }}>
              {label}
            </div>
            <div style={{
              fontSize: "26px",
              fontWeight: 800
            }}>
              {value}
            </div>
          </div>
        ))}
      </div>

      <div className="panel table-panel" style={{ marginTop: "24px" }}>
        <div className="panel-heading">
          <div>
            <span className="eyebrow">DAILY RECORDS</span>
            <h3>Attendance Records ({attendance.length})</h3>
          </div>

          <div className="action-buttons">
            <input
              type="date"
              value={attendanceDate}
              onChange={e => setAttendanceDate(e.target.value)}
            />
            <button
              className="edit-action"
              onClick={loadAttendance}
            >
              Filter
            </button>
          </div>
        </div>

        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>DRIVER</th>
                <th>DATE</th>
                <th>STATUS</th>
                <th>CHECK IN</th>
                <th>CHECK OUT</th>
                <th>ACTIONS</th>
              </tr>
            </thead>

            <tbody>
              {attendance.length === 0 ? (
                <tr>
                  <td colSpan="6" className="empty-table">
                    No attendance records for this date.
                  </td>
                </tr>
              ) : attendance.map(record => (
                <tr key={record.id}>
                  <td>{record.driver_name}</td>
                  <td>{record.attendance_date}</td>
                  <td>{record.status}</td>
                  <td>
                    {record.check_in
                      ? new Date(record.check_in).toLocaleTimeString()
                      : "Not checked in"}
                  </td>
                  <td>
                    {record.check_out
                      ? new Date(record.check_out).toLocaleTimeString()
                      : "Not checked out"}
                  </td>
                  <td>
                    <div className="action-buttons">
                      {!record.check_in &&
                        !["Absent", "Leave"].includes(record.status) && (
                          <button
                            className="edit-action"
                            onClick={() => updateAttendance(
                              record.id,
                              "check-in"
                            )}
                          >
                            Check In
                          </button>
                        )}

                      {record.check_in && !record.check_out && (
                        <button
                          className="edit-action"
                          onClick={() => updateAttendance(
                            record.id,
                            "check-out"
                          )}
                        >
                          Check Out
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

export default DriverManagement;
