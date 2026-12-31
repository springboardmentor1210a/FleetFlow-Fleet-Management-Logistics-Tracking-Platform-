
import { useEffect, useState } from "react";

import { API } from "./config";

const currency = value =>
  `₹${Number(value || 0).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  })}`;

const quantity = value =>
  `${Number(value || 0).toLocaleString("en-IN", {
    maximumFractionDigits: 2
  })} L`;

function FuelManagement({ token }) {
  const [records, setRecords] = useState([]);
  const [vehicles, setVehicles] = useState([]);
  const [analytics, setAnalytics] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const [form, setForm] = useState({
    vehicle_id: "",
    fuel_quantity: "",
    fuel_cost: "",
    odometer_reading: "",
    filled_at: "",
    is_full_tank: false
  });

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
      const [fuelData, vehicleData, analyticsData] = await Promise.all([
        request("/fuel"),
        request("/vehicles"),
        request("/analytics/fuel")
      ]);

      setRecords(fuelData);
      setVehicles(vehicleData);
      setAnalytics(analyticsData);
      setError("");
    } catch (err) {
      setError(err.message);
    }
  }

  useEffect(() => {
    loadData();
  }, []);

  async function addFuelRecord(e) {
    e.preventDefault();
    setLoading(true);
    setError("");
    setNotice("");

    try {
      const payload = {
        vehicle_id: Number(form.vehicle_id),
        fuel_quantity: Number(form.fuel_quantity),
        fuel_cost: Number(form.fuel_cost),
        odometer_reading: Number(form.odometer_reading),
        is_full_tank: form.is_full_tank
      };
      if (form.filled_at) {
        payload.filled_at = new Date(form.filled_at).toISOString();
      }

      await request("/fuel", {
        method: "POST",
        body: JSON.stringify(payload)
      });

      setNotice("Fuel record added successfully.");

      setForm({
        vehicle_id: "",
        fuel_quantity: "",
        fuel_cost: "",
        odometer_reading: "",
        filled_at: "",
        is_full_tank: false
      });

      await loadData();
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  const vehicleNames = Object.fromEntries(
    vehicles.map(vehicle => [
      vehicle.id,
      vehicle.registration_number
    ])
  );

  const vehicleBreakdown = analytics?.vehicle_breakdown || [];
  const monthlyTrend = analytics?.monthly_trend || [];

  return (
    <div className="fuel-management-page">
      <div className="welcome-row">
        <div>
          <span className="eyebrow">FLEET OPERATIONS</span>
          <h1>Fuel Management</h1>
          <p>Record refuelling activity and monitor fuel expenses.</p>
        </div>
      </div>

      {error && <div className="alert error">{error}</div>}
      {notice && <div className="alert success">{notice}</div>}

      <div className="stats-grid">
        <Stat
          label="FUEL RECORDS"
          value={analytics?.total_records ?? 0}
        />
        <Stat
          label="TOTAL FUEL"
          value={quantity(analytics?.total_fuel_quantity)}
        />
        <Stat
          label="TOTAL FUEL COST"
          value={currency(analytics?.total_fuel_cost)}
        />
        <Stat
          label="AVERAGE COST / LITRE"
          value={currency(analytics?.average_cost_per_litre)}
        />
      </div>

      <div className="form-panel">
        <div className="form-heading">
          <span className="eyebrow">FUEL MONITORING</span>
          <h2>Add Fuel Record</h2>
          <p>Enter the details from a vehicle refuelling event.</p>
        </div>

        <form className="vehicle-form" onSubmit={addFuelRecord}>
          <div className="form-grid">
            <div className="field">
              <label>Vehicle *</label>
              <select
                required
                value={form.vehicle_id}
                onChange={e =>
                  setForm({ ...form, vehicle_id: e.target.value })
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
              <label>Fuel Quantity (Litres) *</label>
              <input
                required
                type="number"
                min="0.01"
                step="0.01"
                value={form.fuel_quantity}
                onChange={e =>
                  setForm({ ...form, fuel_quantity: e.target.value })
                }
                placeholder="e.g. 40"
              />
            </div>

            <div className="field">
              <label>Total Fuel Cost (₹) *</label>
              <input
                required
                type="number"
                min="0"
                step="0.01"
                value={form.fuel_cost}
                onChange={e =>
                  setForm({ ...form, fuel_cost: e.target.value })
                }
                placeholder="e.g. 4200"
              />
            </div>

            <div className="field">
              <label>Odometer Reading (km) *</label>
              <input
                required
                type="number"
                min="0"
                step="0.1"
                value={form.odometer_reading}
                onChange={e =>
                  setForm({ ...form, odometer_reading: e.target.value })
                }
                placeholder="e.g. 12500"
              />
            </div>

            <div className="field">
              <label>Refuelling Date & Time</label>
              <input
                type="datetime-local"
                value={form.filled_at}
                onChange={e =>
                  setForm({ ...form, filled_at: e.target.value })
                }
              />
            </div>

            <div className="field">
              <label>
                <input
                  type="checkbox"
                  checked={form.is_full_tank}
                  onChange={e =>
                    setForm({
                      ...form,
                      is_full_tank: e.target.checked
                    })
                  }
                />
                {" "}Tank filled completely
              </label>
              <small>
                Mark this only when the tank is filled to full capacity.
                Record every refuelling event for reliable mileage calculation.
              </small>
            </div>

          </div>

          <div className="form-actions">
            <button className="primary-btn" disabled={loading}>
              {loading ? "Saving..." : "Save Fuel Record"}
            </button>
          </div>
        </form>
      </div>

      <div className="panel table-panel">
        <div className="panel-heading">
          <div>
            <span className="eyebrow">VEHICLE ANALYTICS</span>
            <h3>Vehicle-wise Fuel Consumption</h3>
          </div>
        </div>

        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>VEHICLE</th>
                <th>FUEL CONSUMED</th>
                <th>TOTAL COST</th>
                <th>AVERAGE COST / LITRE</th>
                <th>RECORDS</th>
              </tr>
            </thead>
            <tbody>
              {vehicleBreakdown.length === 0 ? (
                <tr>
                  <td colSpan="5" className="empty-table">
                    No vehicle fuel analytics available.
                  </td>
                </tr>
              ) : vehicleBreakdown.map(item => (
                <tr key={item.vehicle_id}>
                  <td>
                    {item.registration_number ||
                      vehicleNames[item.vehicle_id] ||
                      `Vehicle ${item.vehicle_id}`}
                  </td>
                  <td>{quantity(item.total_fuel_quantity)}</td>
                  <td>{currency(item.total_fuel_cost)}</td>
                  <td>{currency(item.average_cost_per_litre)}</td>
                  <td>{item.records}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="panel table-panel">
        <div className="panel-heading">
          <div>
            <span className="eyebrow">MONTHLY ANALYTICS</span>
            <h3>Fuel Consumption Trends</h3>
            <p>Monthly comparison of fuel usage and expenditure.</p>
          </div>
        </div>

        {monthlyTrend.length === 0 ? (
          <div className="empty-table">
            No monthly fuel data available.
          </div>
        ) : (
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))",
              gap: "20px",
              padding: "10px 0"
            }}
          >
            <MonthlyChart
              title="Monthly Fuel Expenditure"
              data={monthlyTrend}
              dataKey="fuel_cost"
              formatter={currency}
            />

            <MonthlyChart
              title="Monthly Fuel Consumption"
              data={monthlyTrend}
              dataKey="fuel_quantity"
              formatter={quantity}
            />
          </div>
        )}
      </div>

      <div className="panel table-panel">
        <div className="panel-heading">
          <div>
            <span className="eyebrow">REFUELLING HISTORY</span>
            <h3>Fuel Records ({records.length})</h3>
          </div>
        </div>

        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>VEHICLE</th>
                <th>QUANTITY</th>
                <th>COST</th>
                <th>COST / LITRE</th>
                <th>ODOMETER</th>
                <th>FULL TANK</th>
                <th>DATE</th>
              </tr>
            </thead>
            <tbody>
              {records.length === 0 ? (
                <tr>
                  <td colSpan="7" className="empty-table">
                    No fuel records found.
                  </td>
                </tr>
              ) : records.map(record => (
                <tr key={record.id}>
                  <td>
                    {vehicleNames[record.vehicle_id] ||
                      `Vehicle ${record.vehicle_id}`}
                  </td>
                  <td>{quantity(record.fuel_quantity)}</td>
                  <td>{currency(record.fuel_cost)}</td>
                  <td>
                    {currency(
                      record.fuel_quantity > 0
                        ? record.fuel_cost / record.fuel_quantity
                        : 0
                    )}
                  </td>
                  <td>
                    {Number(record.odometer_reading).toLocaleString("en-IN")} km
                  </td>
                  <td>{record.is_full_tank ? "Yes" : "No"}</td>
                  <td>
                    {record.filled_at
                      ? new Date(record.filled_at).toLocaleString("en-IN")
                      : "—"}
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

function MonthlyChart({ title, data, dataKey, formatter }) {
  const maxValue = Math.max(
    ...data.map(item => Number(item[dataKey] || 0)),
    1
  );

  return (
    <div
      style={{
        padding: "18px",
        border: "1px solid var(--border-color, #e5e7eb)",
        borderRadius: "12px",
        minWidth: 0
      }}
    >
      <h3 style={{ fontSize: "15px", marginBottom: "24px" }}>
        {title}
      </h3>

      <div
        style={{
          display: "flex",
          alignItems: "flex-end",
          gap: "12px",
          height: "190px",
          overflowX: "auto",
          paddingBottom: "8px"
        }}
      >
        {data.map(item => {
          const value = Number(item[dataKey] || 0);
          const height = value > 0 ? (value / maxValue) * 100 : 0;

          const month = new Date(
            `${item.month}-01T00:00:00`
          ).toLocaleDateString("en-IN", {
            month: "short",
            year: "2-digit"
          });

          return (
            <div
              key={item.month}
              style={{
                flex: "1 0 48px",
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "flex-end",
                height: "100%"
              }}
            >
              <span
                style={{
                  fontSize: "10px",
                  marginBottom: "6px",
                  whiteSpace: "nowrap"
                }}
              >
                {formatter(value)}
              </span>

              <div
                style={{
                  height: "120px",
                  width: "100%",
                  display: "flex",
                  alignItems: "flex-end",
                  justifyContent: "center"
                }}
              >
                <div
                  title={`${month}: ${formatter(value)}`}
                  style={{
                    width: "24px",
                    height: `${height}%`,
                    minHeight: value > 0 ? "4px" : "0",
                    background: "var(--accent, #10b981)",
                    borderRadius: "5px 5px 0 0",
                    transition: "height 0.3s ease"
                  }}
                />
              </div>

              <span
                style={{
                  fontSize: "11px",
                  marginTop: "8px",
                  whiteSpace: "nowrap"
                }}
              >
                {month}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
function Stat({ label, value }) {
  return (
    <div className="stat-card">
      <div className="stat-top">
        <span>{label}</span>
      </div>
      <div className="stat-value">{value}</div>
      <div className="stat-caption">Fuel monitoring data</div>
    </div>
  );
}

export default FuelManagement;
