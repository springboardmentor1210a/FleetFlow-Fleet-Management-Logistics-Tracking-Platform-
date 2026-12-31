
import { useEffect, useState } from "react";
import { API } from "./config";

const formatNumber = (value) =>
  Number(value || 0).toLocaleString("en-IN");

const formatCurrency = (value) =>
  `\u20B9${Number(value || 0).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  })}`;

function DonutChart({ title, firstLabel, firstValue, secondLabel, secondValue, firstColor = "#10b981", secondColor = "#64748b" }) {
  const first = Number(firstValue || 0);
  const second = Number(secondValue || 0);
  const total = first + second;
  const percentage = total ? (first / total) * 100 : 0;

  return (
    <div className="fa-chart-card">
      <h3>{title}</h3>
      <div className="fa-donut-layout">
        <div
          className="fa-donut"
          style={{
            background: total
              ? `conic-gradient(${firstColor} 0% ${percentage}%, ${secondColor} ${percentage}% 100%)`
              : "#334155"
          }}
        >
          <div className="fa-donut-hole">
            <strong>{formatNumber(total)}</strong>
            <span>Total</span>
          </div>
        </div>
        <div className="fa-legend">
          <div>
            <span className="fa-dot" style={{ background: firstColor }} />
            <span>{firstLabel}</span>
            <strong>{formatNumber(first)}</strong>
          </div>
          <div>
            <span className="fa-dot" style={{ background: secondColor }} />
            <span>{secondLabel}</span>
            <strong>{formatNumber(second)}</strong>
          </div>
        </div>
      </div>
    </div>
  );
}

function CostBar({ label, value, maximum, color, currency = false }) {
  const amount = Number(value || 0);
  const percentage = maximum > 0 ? (amount / maximum) * 100 : 0;

  return (
    <div className="fa-cost-row">
      <div className="fa-cost-label">
        <span>{label}</span>
        <strong>{currency ? formatCurrency(amount) : formatNumber(amount)}</strong>
      </div>
      <div className="fa-bar-track">
        <div
          className="fa-bar-fill"
          style={{ width: `${percentage}%`, background: color }}
        />
      </div>
    </div>
  );
}

function FleetAnalytics({ token, role }) {
  const [data, setData] = useState(null);
  const [fuelAnalytics, setFuelAnalytics] = useState(null);
  const [operationsAnalytics, setOperationsAnalytics] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;

    async function loadAnalytics() {
      try {
        setLoading(true);
        setError("");

        const [fleetResponse, fuelResponse, operationsResponse] = await Promise.all([
          fetch(`${API}/analytics/fleet`, {
            headers: { Authorization: `Bearer ${token}` }
          }),
          fetch(`${API}/analytics/fuel`, {
            headers: { Authorization: `Bearer ${token}` }
          }),
          fetch(`${API}/analytics/operations`, {
            headers: { Authorization: `Bearer ${token}` }
          })
        ]);

        const fleetResult = await fleetResponse.json();
        const fuelResult = await fuelResponse.json();
        const operationsResult = await operationsResponse.json();

        if (!fleetResponse.ok) {
          throw new Error(fleetResult.detail || "Unable to load fleet analytics");
        }
        if (!fuelResponse.ok) {
          throw new Error(fuelResult.detail || "Unable to load fuel analytics");
        }
        if (!operationsResponse.ok) {
          throw new Error(operationsResult.detail || "Unable to load operations analytics");
        }

        if (!cancelled) {
          setData(fleetResult);
          setFuelAnalytics(fuelResult);
          setOperationsAnalytics(operationsResult);
        }
      } catch (err) {
        if (!cancelled) setError(err.message);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    loadAnalytics();
    return () => {
      cancelled = true;
    };
  }, [token]);

  if (loading) return <div className="loading-line">Loading fleet analytics...</div>;
  if (error) return <div className="alert error">{error}</div>;
  if (!data) return <div className="panel">No analytics data available.</div>;

  const vehicles = Number(data.total_vehicles || 0);
  const availableVehicles = Number(data.available_vehicles || 0);
  const maintenanceVehicles = Number(data.vehicles_under_maintenance || 0);
  const otherVehicles = Math.max(0, vehicles - availableVehicles - maintenanceVehicles);

  const trips = Number(data.total_trips || 0);
  const completedTrips = Number(data.completed_trips || 0);
  const activeTrips = Number(data.active_trips || 0);

  const maintenanceCost = Number(data.total_maintenance_cost || 0);
  const fuelCost = Number(data.total_fuel_cost || 0);
  const totalCost = maintenanceCost + fuelCost;
  const maximumCost = Math.max(maintenanceCost, fuelCost);

  const utilization = Number(
    data.active_vehicle_utilization || 0
  );

  const vehiclesOnActiveTrips = Number(
    data.vehicles_on_active_trips || 0
  );

  const vehiclesWithMultipleActiveTrips = Number(
    data.vehicles_with_multiple_active_trips || 0
  );

  const completionRate = trips ? (completedTrips / trips) * 100 : 0;

  const totalStops = Number(operationsAnalytics?.total_stops || 0);
  const completedStops = Number(operationsAnalytics?.completed_stops || 0);
  const pendingStops = Number(operationsAnalytics?.pending_stops || 0);

  const totalDeliveryStops = Number(operationsAnalytics?.total_delivery_stops || 0);
  const completedDeliveryStops = Number(operationsAnalytics?.completed_delivery_stops || 0);
  const pendingDeliveryStops = Number(operationsAnalytics?.pending_delivery_stops || 0);
  const inProgressDeliveryStops = Number(
    operationsAnalytics?.in_progress_delivery_stops || 0
  );
  const skippedDeliveryStops = Number(
    operationsAnalytics?.skipped_delivery_stops || 0
  );
  const delayedShipments = Number(
    operationsAnalytics?.delayed_shipments || 0
  );
  const measuredDeliveryStops = Number(
    operationsAnalytics?.measured_delivery_stops || 0
  );

  const onTimeDeliveryStops = Number(
    operationsAnalytics?.on_time_delivery_stops || 0
  );

  const lateDeliveryStops = Number(
    operationsAnalytics?.late_delivery_stops || 0
  );
  const totalDeliveryDelayMinutes = Number(
    operationsAnalytics?.total_delivery_delay_minutes || 0
  );

  const averageDeliveryDelayMinutes = Number(
    operationsAnalytics?.average_delivery_delay_minutes || 0
  );

  const formatDuration = (minutes) => {
    const totalMinutes = Math.round(Number(minutes || 0));
    const hours = Math.floor(totalMinutes / 60);
    const remainingMinutes = totalMinutes % 60;

    if (hours === 0) return `${remainingMinutes} min`;
    if (remainingMinutes === 0) return `${hours} hr`;
    return `${hours} hr ${remainingMinutes} min`;
  };
  const onTimeDeliveryRate = Number(
    operationsAnalytics?.on_time_delivery_rate || 0
  );

  const punctualityRateLabel = measuredDeliveryStops > 0
    ? `${onTimeDeliveryRate.toFixed(1)}%`
    : "N/A";
  const deliveryStatusData =
    operationsAnalytics?.delivery_status_breakdown || {};

  const totalShipments = Number(
    operationsAnalytics?.total_shipments || 0
  );

  const delayedShipmentRate = totalShipments
    ? (delayedShipments / totalShipments) * 100
    : 0;
  const deliveryCompletionRate = totalDeliveryStops
    ? (completedDeliveryStops / totalDeliveryStops) * 100
    : 0;

  const pendingDeliveryRate = totalDeliveryStops
    ? (pendingDeliveryStops / totalDeliveryStops) * 100
    : 0;

  const operationMetrics = [
    { label: "TOTAL TRIPS", value: formatNumber(operationsAnalytics?.total_trips), detail: "All recorded trips" },
    { label: "SCHEDULED TRIPS", value: formatNumber(operationsAnalytics?.scheduled_trips), detail: "Awaiting departure" },
    { label: "ACTIVE TRIPS", value: formatNumber(operationsAnalytics?.active_trips), detail: "Currently in progress" },
    { label: "COMPLETED TRIPS", value: formatNumber(operationsAnalytics?.completed_trips), detail: "Successfully completed" },
    { label: "TOTAL STOPS", value: formatNumber(totalStops), detail: "Pickup and delivery stops" },
    { label: "COMPLETED STOPS", value: formatNumber(completedStops), detail: "Successfully completed" },
    { label: "PENDING STOPS", value: formatNumber(pendingStops), detail: "Awaiting completion" },
    { label: "DELIVERY COMPLETION", value: `${deliveryCompletionRate.toFixed(1)}%`, detail: "Completed delivery stops / all delivery stops" },
    { label: "TOTAL SHIPMENTS", value: formatNumber(totalShipments), detail: "All recorded shipments" },
    { label: "DELAYED SHIPMENTS", value: formatNumber(delayedShipments), detail: `${delayedShipmentRate.toFixed(1)}% of all shipments` },
    { label: "IN-PROGRESS DELIVERIES", value: formatNumber(inProgressDeliveryStops), detail: "Delivery stops currently active" },
    { label: "SKIPPED DELIVERIES", value: formatNumber(skippedDeliveryStops), detail: "Delivery stops skipped" },
    { label: "ON-TIME DELIVERY RATE", value: punctualityRateLabel, detail: "On-time / deliveries with recorded timings" },
    { label: "ON-TIME DELIVERIES", value: formatNumber(onTimeDeliveryStops), detail: "Completed within planned time" },
    { label: "LATE DELIVERIES", value: formatNumber(lateDeliveryStops), detail: "Completed after planned time" },
    {
      label: "TOTAL DELIVERY DELAY",
      value: formatDuration(totalDeliveryDelayMinutes),
      detail: "Combined delay across late completed deliveries"
    },
    {
      label: "AVERAGE DELIVERY DELAY",
      value: formatDuration(averageDeliveryDelayMinutes),
      detail: "Average delay per late completed delivery"
    },
    { label: "RECORDED DELIVERY TIMINGS", value: formatNumber(measuredDeliveryStops), detail: "Completed deliveries with both timestamps" }
  ];

  const tripStatusData = operationsAnalytics?.trip_status_breakdown || {};
  const stopStatusData = operationsAnalytics?.stop_status_breakdown || {};
  const driverData = operationsAnalytics?.driver_trip_breakdown || [];
  const vehicleData = operationsAnalytics?.vehicle_trip_breakdown || [];


  // Fuel efficiency analytics
  const fleetMileage = Number(
    fuelAnalytics?.fleet_mileage_kmpl || 0
  );

  const measuredDistance = Number(
    fuelAnalytics?.measured_distance_km || 0
  );

  const measuredFuel = Number(
    fuelAnalytics?.measured_fuel_quantity || 0
  );

  const vehiclesWithMileageData = Number(
    fuelAnalytics?.vehicles_with_mileage_data || 0
  );

  const maxTripStatus = Math.max(...Object.values(tripStatusData).map(Number), 1);
  const maxStopStatus = Math.max(...Object.values(stopStatusData).map(Number), 1);
  const maxDriverTrips = Math.max(...driverData.map(item => Number(item.total_trips || 0)), 1);
  const maxVehicleTrips = Math.max(...vehicleData.map(item => Number(item.total_trips || 0)), 1);

  const metrics = [
    { label: "TOTAL VEHICLES", value: formatNumber(vehicles), detail: "Registered fleet", icon: "🚚" },
    { label: "AVAILABLE VEHICLES", value: formatNumber(availableVehicles), detail: "Ready for operation", icon: "✓" },
    { label: "UNDER MAINTENANCE", value: formatNumber(maintenanceVehicles), detail: "Currently unavailable", icon: "🔧" },
    { label: "TOTAL DRIVERS", value: formatNumber(data.total_drivers), detail: "Registered drivers", icon: "👤" },
    { label: "AVAILABLE DRIVERS", value: formatNumber(data.available_drivers), detail: "Ready for assignment", icon: "✓" },
    { label: "TOTAL TRIPS", value: formatNumber(trips), detail: "Recorded trips", icon: "🛣️" },
    { label: "COMPLETED TRIPS", value: formatNumber(completedTrips), detail: "Successfully completed", icon: "✓" },
    { label: "ACTIVE TRIPS", value: formatNumber(activeTrips), detail: "Currently in progress", icon: "↗" },
    {
      label: "VEHICLES ON ACTIVE TRIPS",
      value: formatNumber(vehiclesOnActiveTrips),
      detail: "Vehicles currently assigned to active trips",
      icon: "🚛"
    },
    {
      label: "ACTIVE VEHICLE UTILIZATION",
      value: `${utilization.toFixed(1)}%`,
      detail: "Registered vehicles assigned to active trips",
      icon: "📊"
    }
  ];

  return (
    <div className="fa-dashboard">
      <style>{`
        .fa-dashboard { display:flex; flex-direction:column; gap:22px; }
        .fa-header { display:flex; justify-content:space-between; align-items:center; gap:12px; flex-wrap:wrap; }
        .fa-header h1 { margin:5px 0; font-size:27px; }
        .fa-header p { margin:5px 0 0; color:var(--muted,#94a3b8); }
        .fa-eyebrow { font-size:11px; letter-spacing:1.5px; color:#10b981; font-weight:700; }
        .fa-updated { font-size:12px; color:var(--muted,#94a3b8); }
        .fa-section-title { margin:0 0 12px; font-size:17px; }
        .fa-kpi-grid { display:grid; grid-template-columns:repeat(4,minmax(0,1fr)); gap:13px; }
        .fa-kpi { padding:17px; border:1px solid #334155; border-radius:12px; background:#17212f; color:#f8fafc; min-width:0; }
        .fa-kpi-top { display:flex; justify-content:space-between; gap:8px; align-items:center; }
        .fa-kpi-label { font-size:10px; letter-spacing:.7px; color:var(--muted,#94a3b8); font-weight:700; }
        .fa-kpi-icon { font-size:17px; }
        .fa-kpi-value { font-size:25px; font-weight:750; margin-top:13px; overflow-wrap:anywhere; }
        .fa-kpi-detail { font-size:11px; color:var(--muted,#94a3b8); margin-top:5px; }
        .fa-charts-grid { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:15px; }
        .fa-chart-card { border:1px solid #334155; border-radius:12px; padding:19px; background:#17212f; color:#f8fafc; min-width:0; }
        .fa-chart-card h3 { margin:0 0 20px; font-size:15px; }
        .fa-donut-layout { display:flex; align-items:center; justify-content:space-around; gap:20px; flex-wrap:wrap; }
        .fa-donut { width:145px; height:145px; border-radius:50%; display:grid; place-items:center; flex-shrink:0; }
        .fa-donut-hole { width:94px; height:94px; border-radius:50%; background:#17212f; color:#f8fafc; display:flex; flex-direction:column; justify-content:center; align-items:center; }
        .fa-donut-hole strong { font-size:23px; }
        .fa-donut-hole span { font-size:11px; color:var(--muted,#94a3b8); }
        .fa-legend { display:flex; flex-direction:column; gap:13px; min-width:145px; flex:1; }
        .fa-legend div { display:grid; grid-template-columns:10px 1fr auto; gap:8px; align-items:center; font-size:12px; }
        .fa-dot { width:9px; height:9px; border-radius:50%; }
        .fa-cost-list { display:flex; flex-direction:column; gap:22px; }
        .fa-cost-label { display:flex; justify-content:space-between; gap:10px; font-size:12px; margin-bottom:8px; }
        .fa-cost-label span { color:var(--muted,#94a3b8); }
        .fa-bar-track { height:10px; border-radius:20px; background:var(--border,#334155); overflow:hidden; }
        .fa-bar-fill { height:100%; border-radius:20px; transition:width .3s ease; }
        .fa-total-cost { display:flex; justify-content:space-between; align-items:center; border-top:1px solid var(--border,#334155); padding-top:17px; margin-top:20px; }
        .fa-total-cost span { color:var(--muted,#94a3b8); font-size:13px; }
        .fa-total-cost strong { font-size:23px; }
        .fa-progress-block { margin-top:17px; }
        .fa-progress-heading { display:flex; justify-content:space-between; gap:10px; font-size:12px; margin-bottom:8px; }
        .fa-progress-heading span { color:var(--muted,#94a3b8); }
        .fa-progress-track { height:9px; background:var(--border,#334155); border-radius:20px; overflow:hidden; }
        .fa-progress-fill { height:100%; background:#10b981; border-radius:20px; }
        .fa-note { padding:12px 15px; border-radius:9px; background:var(--card,#17212f); border:1px solid var(--border,#334155); color:var(--muted,#94a3b8); font-size:12px; line-height:1.6; }
        .fa-driver-table { width:100%; border-collapse:collapse; font-size:12px; }
        .fa-driver-table th,.fa-driver-table td { padding:11px 8px; text-align:left; border-bottom:1px solid var(--border,#334155); }
        .fa-driver-table th { color:var(--muted,#94a3b8); font-size:10px; letter-spacing:.5px; }
        .fa-driver-table td { color:inherit; }
        @media(max-width:1000px) { .fa-kpi-grid { grid-template-columns:repeat(2,minmax(0,1fr)); } }
        @media(max-width:650px) { .fa-charts-grid { grid-template-columns:1fr; } .fa-kpi-value { font-size:22px; } .fa-header h1 { font-size:23px; } .fa-driver-table { font-size:10px; } .fa-driver-table th,.fa-driver-table td { padding:8px 4px; } }
        :root[data-theme="light"] .fa-kpi,:root[data-theme="light"] .fa-chart-card,:root[data-theme="light"] .fa-donut-hole { background:#fff; border-color:#d8e8de; color:#172b20; }
        :root[data-theme="light"] .fa-kpi-label,:root[data-theme="light"] .fa-kpi-detail,:root[data-theme="light"] .fa-donut-hole span,:root[data-theme="light"] .fa-cost-label span,:root[data-theme="light"] .fa-total-cost span,:root[data-theme="light"] .fa-progress-heading span { color:#64796d; }
        :root:not([data-theme="light"]) .fa-kpi,:root:not([data-theme="light"]) .fa-chart-card,:root:not([data-theme="light"]) .fa-donut-hole { background:#13251d; border-color:#294438; color:#edf7f0; }
        :root:not([data-theme="light"]) .fa-kpi-label,:root:not([data-theme="light"]) .fa-kpi-detail,:root:not([data-theme="light"]) .fa-donut-hole span { color:#91a99c; }
      `}</style>

      <div className="fa-header">
        <div>
          <span className="fa-eyebrow">OPERATIONAL REPORTING</span>
          <h1>Fleet Analytics</h1>
          <p>Monitor fleet availability, trip performance and operating costs.</p>
        </div>
        <span className="fa-updated">Latest recorded data from FleetFlow</span>
      </div>

      <section>
        <h2 className="fa-section-title">Operations Overview</h2>
        <div className="fa-kpi-grid">
          {operationMetrics.map(metric => (
            <div className="fa-kpi" key={metric.label}>
              <div className="fa-kpi-label">{metric.label}</div>
              <div className="fa-kpi-value">{metric.value}</div>
              <div className="fa-kpi-detail">{metric.detail}</div>
            </div>
          ))}
        </div>
      </section>

      <section>
        <h2 className="fa-section-title">Operational Breakdown</h2>
        <div className="fa-charts-grid">
          <div className="fa-chart-card">
            <h3>Trip Status Breakdown</h3>
            <div className="fa-cost-list">
              {Object.entries(tripStatusData).map(([status, count]) => (
                <CostBar key={status} label={status} value={count} maximum={maxTripStatus}
                  color={status === "Completed" ? "#10b981" : status === "In Progress" ? "#0ea5e9" : status === "Cancelled" ? "#ef4444" : "#f59e0b"} />
              ))}
            </div>
          </div>

          <div className="fa-chart-card">
            <h3>Stop Status Breakdown</h3>
            <div className="fa-cost-list">
              {Object.entries(stopStatusData).map(([status, count]) => (
                <CostBar key={status} label={status} value={count} maximum={maxStopStatus}
                  color={status === "Completed" ? "#10b981" : status === "In Progress" ? "#0ea5e9" : status === "Skipped" ? "#ef4444" : "#f59e0b"} />
              ))}
            </div>
            <div className="fa-chart-card">
              <h3>Delivery Status Breakdown</h3>
              <div className="fa-cost-list">
                {Object.entries(deliveryStatusData).map(([status, count]) => (
                  <CostBar
                    key={status}
                    label={status}
                    value={count}
                    maximum={Math.max(
                      ...Object.values(deliveryStatusData).map(Number),
                      1
                    )}
                    color={
                      status === "Completed" ? "#10b981" :
                        status === "In Progress" ? "#0ea5e9" :
                          status === "Skipped" ? "#ef4444" :
                            "#f59e0b"
                    }
                  />
                ))}
              </div>
            </div>
          </div>

          {role === "Fleet Manager" && (
            <div className="fa-chart-card">
              <h3>Driver Performance</h3>
            {!driverData.length ? (
              <p className="fa-kpi-detail">No driver performance data available.</p>
            ) : (

              <div className="table-wrap">
                <table className="fa-driver-table">
                  <thead>
                    <tr>
                      <th>DRIVER</th>
                      <th>TRIPS</th>
                      <th>COMPLETED</th>
                      <th>ACTIVE</th>
                      <th>CANCELLED</th>
                      <th>TOTAL DELIVERIES</th>
                      <th>DELIVERED</th>
                      <th>PENDING</th>
                      <th>DELIVERY RATE</th>
                      <th>ON-TIME RATE</th>
                      <th>TOTAL DELAY</th>
                      <th>AVG DELAY</th>
                    </tr>
                  </thead>
                  <tbody>
                    {driverData.map(item => (
                      <tr key={item.driver_name}>
                        <td>{item.driver_name}</td>
                        <td>{formatNumber(item.total_trips)}</td>
                        <td>{formatNumber(item.completed_trips)}</td>
                        <td>{formatNumber(item.active_trips)}</td>
                        <td>{formatNumber(item.cancelled_trips)}</td>
                        <td>{formatNumber(item.total_delivery_stops)}</td>
                        <td>{formatNumber(item.completed_delivery_stops)}</td>
                        <td>{formatNumber(item.pending_delivery_stops)}</td>
                        <td>{Number(item.delivery_completion_rate || 0).toFixed(1)}%</td>
                        <td>
                          {Number(item.measured_delivery_stops || 0) > 0
                            ? `${Number(item.on_time_delivery_rate || 0).toFixed(1)}%`
                            : "N/A"}
                        </td>
                        <td>
                          {formatDuration(item.total_delay_minutes)}
                        </td>
                        <td>
                          {formatDuration(item.average_delay_minutes)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

            )}
            </div>
          )}

          <div className="fa-chart-card">
            <h3>Vehicle-wise Trip Allocation</h3>
            <div className="fa-cost-list">
              {!vehicleData.length ? (
                <p className="fa-kpi-detail">No vehicle allocation data.</p>
              ) : vehicleData.map(item => (
                <CostBar
                  key={item.vehicle_id ?? "unassigned"}
                  label={item.vehicle_label || `Vehicle ${item.vehicle_id}`}
                  value={item.total_trips}
                  maximum={maxVehicleTrips}
                  color="#0ea5e9"
                />
              ))}
            </div>
          </div>
        </div>
      </section>

      <section>
        <h2 className="fa-section-title">Fleet Overview</h2>
        <div className="fa-kpi-grid">
          {metrics.map(metric => (
            <div className="fa-kpi" key={metric.label}>
              <div className="fa-kpi-top">
                <span className="fa-kpi-label">{metric.label}</span>
                <span className="fa-kpi-icon">{metric.icon}</span>
              </div>
              <div className="fa-kpi-value">{metric.value}</div>
              <div className="fa-kpi-detail">{metric.detail}</div>
            </div>
          ))}
        </div>
      </section>

      <section>
        <h2 className="fa-section-title">Performance Monitoring</h2>
        <div className="fa-charts-grid">
          <DonutChart title="Vehicle Availability" firstLabel="Available"
            firstValue={availableVehicles} secondLabel="Other status"
            secondValue={vehicles - availableVehicles} />

          <DonutChart title="Trip Status" firstLabel="Completed"
            firstValue={completedTrips} secondLabel="Other trips"
            secondValue={trips - completedTrips} />

          <div className="fa-chart-card">
            <h3>Fleet & Delivery Performance</h3>
            {[
              ["Active fleet utilization", utilization, "#10b981"],
              ["Trip completion rate", completionRate, "#10b981"],
              ["Delivery completion rate", deliveryCompletionRate, "#10b981"],
              ["Pending delivery rate", pendingDeliveryRate, "#f59e0b"],
              [
                "On-time delivery rate",
                measuredDeliveryStops > 0 ? onTimeDeliveryRate : null,
                "#0ea5e9"
              ]
            ].map(([label, value, color]) => (
              <div className="fa-progress-block" key={label}>
                <div className="fa-progress-heading">
                  <span>{label}</span>
                  <strong>{value === null ? "N/A" : `${value.toFixed(1)}%`}</strong>
                </div>
                <div className="fa-progress-track">
                  <div className="fa-progress-fill"
                    style={{
                      width: `${value === null ? 0 : Math.min(100, Math.max(0, value))}%`,
                      background: color
                    }} />
                </div>
              </div>
            ))}
            <div className="fa-total-cost">
              <span>Deliveries with recorded timings</span>
              <strong>{formatNumber(measuredDeliveryStops)}</strong>
            </div>
            <div className="fa-total-cost">
              <span>Vehicles with multiple active trips</span>
              <strong>{formatNumber(vehiclesWithMultipleActiveTrips)}</strong>
            </div>
            <p className="fa-kpi-detail">
              Active vehicle utilization is the percentage of registered vehicles assigned to at least one active trip.
              Delivery completion uses completed delivery stops divided by all delivery stops.
            </p>
          </div>

          <div className="fa-chart-card">
            <h3>Vehicle Status Breakdown</h3>
            <div className="fa-cost-list">
              <CostBar label="Available" value={availableVehicles} maximum={vehicles} color="#10b981" />
              <CostBar label="Under Maintenance" value={maintenanceVehicles} maximum={vehicles} color="#f59e0b" />
              <CostBar label="Other statuses" value={otherVehicles} maximum={vehicles} color="#64748b" />
            </div>
          </div>
        </div>
      </section>

      <section>
        <h2 className="fa-section-title">Fuel & Maintenance Cost Monitoring</h2>
        <div className="fa-charts-grid">
          <div className="fa-chart-card">
            <h3>Operating Cost Distribution</h3>
            <div className="fa-cost-list">
              <CostBar label="Fuel expenditure" value={fuelCost} maximum={maximumCost} color="#0ea5e9" currency />
              <CostBar label="Maintenance expenditure" value={maintenanceCost} maximum={maximumCost} color="#f59e0b" currency />
            </div>
            <div className="fa-total-cost">
              <span>Total recorded expenditure</span>
              <strong>{formatCurrency(totalCost)}</strong>
            </div>
          </div>

          <div className="fa-chart-card">
            <h3>Maintenance Summary</h3>
            <div className="fa-kpi-value">{formatNumber(data.maintenance_records)}</div>
            <div className="fa-kpi-detail">Total recorded maintenance records</div>
            <div className="fa-progress-block">
              <div className="fa-progress-heading">
                <span>Maintenance expenditure</span>
                <strong>{formatCurrency(maintenanceCost)}</strong>
              </div>
              <div className="fa-progress-track">
                <div className="fa-progress-fill"
                  style={{ width: `${totalCost ? (maintenanceCost / totalCost) * 100 : 0}%`, background: "#f59e0b" }} />
              </div>
            </div>
            <div className="fa-progress-block">
              <div className="fa-progress-heading">
                <span>Fuel expenditure</span>
                <strong>{formatCurrency(fuelCost)}</strong>
              </div>
              <div className="fa-progress-track">
                <div className="fa-progress-fill"
                  style={{ width: `${totalCost ? (fuelCost / totalCost) * 100 : 0}%`, background: "#0ea5e9" }} />
              </div>
            </div>
          </div>
        </div>
      </section>

      <section>
        <h2 className="fa-section-title">Fuel Consumption Analytics</h2>

        <div className="fa-kpi-grid">
          <div className="fa-kpi">
            <div className="fa-kpi-label">FLEET AVERAGE MILEAGE</div>
            <div className="fa-kpi-value">
              {fleetMileage > 0 ? `${fleetMileage.toFixed(2)} km/L` : "N/A"}
            </div>
            <div className="fa-kpi-detail">
              Measured full-tank mileage
            </div>
          </div>

          <div className="fa-kpi">
            <div className="fa-kpi-label">MEASURED DISTANCE</div>
            <div className="fa-kpi-value">
              {formatNumber(measuredDistance)} km
            </div>
            <div className="fa-kpi-detail">
              Distance covered between full-tank readings
            </div>
          </div>

          <div className="fa-kpi">
            <div className="fa-kpi-label">MEASURED FUEL</div>
            <div className="fa-kpi-value">
              {measuredFuel.toFixed(2)} L
            </div>
            <div className="fa-kpi-detail">
              Fuel used in mileage calculations
            </div>
          </div>

          <div className="fa-kpi">
            <div className="fa-kpi-label">VEHICLES WITH MILEAGE DATA</div>
            <div className="fa-kpi-value">
              {vehiclesWithMileageData}
            </div>
            <div className="fa-kpi-detail">
              Vehicles with valid full-tank readings
            </div>
          </div>
        </div>


        <div className="fa-charts-grid">
          <div className="panel table-panel">
            <div className="panel-heading">
              <div>
                <span className="eyebrow">VEHICLE COMPARISON</span>
                <h3>Vehicle-wise Fuel Usage</h3>
              </div>
            </div>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>VEHICLE</th>
                    <th>FUEL (L)</th>
                    <th>COST</th>
                    <th>AVG / LITRE</th>
                    <th>EXPECTED KM/L</th>
                    <th>MEASURED KM/L</th>
                    <th>DISTANCE (KM)</th>
                    <th>EFFICIENCY</th>
                  </tr>
                </thead>
                <tbody>
                  {!fuelAnalytics?.vehicle_breakdown?.length ? (
                    <tr>
                      <td colSpan="8" className="empty-table">
                        No fuel data available.
                      </td>
                    </tr>
                  ) : fuelAnalytics.vehicle_breakdown.map(item => (
                    <tr key={item.vehicle_id}>
                      <td>{item.registration_number}</td>
                      <td>{formatNumber(item.total_fuel_quantity)}</td>
                      <td>{formatCurrency(item.total_fuel_cost)}</td>
                      <td>{formatCurrency(item.average_cost_per_litre)}</td>

                      <td>
                        {Number(item.expected_mileage_kmpl) > 0
                          ? `${Number(item.expected_mileage_kmpl).toFixed(2)}`
                          : "N/A"}
                      </td>

                      <td>
                        {Number(item.measured_mileage_kmpl) > 0
                          ? `${Number(item.measured_mileage_kmpl).toFixed(2)}`
                          : "N/A"}
                      </td>

                      <td>
                        {formatNumber(item.measured_distance_km)}
                      </td>

                      <td>
                        {Number(item.efficiency_vs_expected_percent) > 0
                          ? `${Number(item.efficiency_vs_expected_percent).toFixed(1)}%`
                          : "N/A"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="panel table-panel">
            <div className="panel-heading">
              <div>
                <span className="eyebrow">MONTHLY COMPARISON</span>
                <h3>Monthly Fuel Expenditure</h3>
              </div>
            </div>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>MONTH</th>
                    <th>FUEL (L)</th>
                    <th>COST</th>
                    <th>AVG / LITRE</th>
                    <th>RECORDS</th>
                  </tr>
                </thead>
                <tbody>
                  {!fuelAnalytics?.monthly_trend?.length ? (
                    <tr><td colSpan="5" className="empty-table">No monthly data available.</td></tr>
                  ) : fuelAnalytics.monthly_trend.map(item => (
                    <tr key={item.month}>
                      <td>{item.month}</td>
                      <td>{formatNumber(item.fuel_quantity)}</td>
                      <td>{formatCurrency(item.fuel_cost)}</td>
                      <td>
                        {Number(item.fuel_quantity) > 0
                          ? formatCurrency(
                            Number(item.fuel_cost) / Number(item.fuel_quantity)
                          )
                          : "N/A"}
                      </td>
                      <td>{item.records}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </section>

      <div className="fa-note">
        Fleet performance and fuel expenditure are calculated from recorded backend data.
        Driver completion rate is based on completed trips, not delivery quality or punctuality.
        Actual vehicle utilization depends on accurate trip and vehicle assignment records.
      </div>
    </div>
  );
}

export default FleetAnalytics;
