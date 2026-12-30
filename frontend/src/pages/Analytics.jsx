
import { useState, useEffect, useCallback } from 'react'
import './Analytics.css'

const API = 'https://fleetflow-fleet-management-logistics.onrender.com'

function Analytics() {
  const [overview, setOverview] = useState(null)
  const [fleet, setFleet] = useState(null)
  const [trips, setTrips] = useState(null)
  const [drivers, setDrivers] = useState(null)
  const [efficiency, setEfficiency] = useState(null)

  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const fetchAnalytics = useCallback(async () => {
    try {
      setLoading(true)
      setError('')

      const token = localStorage.getItem('access_token')

      const headers = {
        Authorization: `Bearer ${token}`,
      }

      const endpoints = [
        '/analytics/overview',
        '/analytics/fleet-utilization',
        '/analytics/trip-performance',
        '/analytics/driver-performance',
        '/analytics/operational-efficiency',
      ]

      const responses = await Promise.all(
        endpoints.map(endpoint =>
          fetch(`${API}${endpoint}`, { headers })
        )
      )

      for (const response of responses) {
        if (!response.ok) {
          if (response.status === 403) {
            throw new Error(
              'You do not have permission to access Operational Analytics.'
            )
          }

          throw new Error(
            'Unable to load analytics data. Please try again.'
          )
        }
      }

      const data = await Promise.all(
        responses.map(response => response.json())
      )

      setOverview(data[0])
      setFleet(data[1])
      setTrips(data[2])
      setDrivers(data[3])
      setEfficiency(data[4])

    } catch (err) {
      setError(err.message || 'Something went wrong.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchAnalytics()
  }, [fetchAnalytics])

  const formatPercent = value =>
    `${Number(value || 0).toFixed(2)}%`

  const formatCurrency = value =>
    `₹${Number(value || 0).toLocaleString('en-IN')}`

  const getBarWidth = (value, total) =>
    total > 0
      ? `${Math.min((value / total) * 100, 100)}%`
      : '0%'

  if (loading) {
    return (
      <div className="analytics-loading">
        Loading operational analytics...
      </div>
    )
  }

  if (error) {
    return (
      <section className="analytics-page">
        <div className="analytics-error">
          <h2>Unable to Load Analytics</h2>
          <p>{error}</p>
          <button onClick={fetchAnalytics}>
            Try Again
          </button>
        </div>
      </section>
    )
  }

  if (!overview || !fleet || !trips || !drivers || !efficiency) {
    return null
  }

  const fleetData = overview.fleet
  const tripData = overview.trips
  const driverData = overview.drivers
  const maintenanceData = overview.maintenance

  const driverList = drivers.driver_performance || []

  return (
    <section className="analytics-page">

      {/* PAGE HEADING */}

      <div className="analytics-heading">
        <div>
          <h2>Operational Analytics</h2>
          <p>
            Monitor fleet utilization, trip performance,
            driver efficiency and maintenance operations.
          </p>
        </div>

        <button
          className="analytics-refresh"
          onClick={fetchAnalytics}
        >
          ↻ Refresh Analytics
        </button>
      </div>


      {/* OVERALL SUMMARY */}

      <h3 className="analytics-section-title">
        Overall Operational Summary
      </h3>

      <div className="analytics-summary-grid">

        <div className="analytics-card blue-card">
          <span>🚛</span>
          <p>Total Vehicles</p>
          <h2>{fleetData.total_vehicles}</h2>
          <small>Registered fleet vehicles</small>
        </div>

        <div className="analytics-card green-card">
          <span>📋</span>
          <p>Total Trips</p>
          <h2>{tripData.total_trips}</h2>
          <small>All recorded assignments</small>
        </div>

        <div className="analytics-card purple-card">
          <span>👥</span>
          <p>Active Drivers</p>
          <h2>{driverData.active_drivers}</h2>
          <small>Currently active drivers</small>
        </div>

        <div className="analytics-card orange-card">
          <span>🔧</span>
          <p>Maintenance Cost</p>
          <h2>{formatCurrency(maintenanceData.total_cost)}</h2>
          <small>Non-cancelled maintenance</small>
        </div>

      </div>


      {/* FLEET UTILIZATION */}

      <h3 className="analytics-section-title">
        Fleet Utilization Analysis
      </h3>

      <div className="analytics-panel">

        <div className="analytics-panel-heading">
          <div>
            <h3>Vehicle Utilization</h3>
            <p>Current distribution of fleet vehicles</p>
          </div>

          <strong className="analytics-percentage">
            {formatPercent(fleet.fleet_utilization_percentage)}
          </strong>
        </div>

        <div className="analytics-progress-track">
          <div
            className="analytics-progress-fill"
            style={{
              width: `${fleet.fleet_utilization_percentage}%`,
            }}
          />
        </div>

        <div className="analytics-metrics-grid">

          <div>
            <span className="metric-dot green-dot" />
            Available Vehicles
            <strong>{fleet.available_vehicles}</strong>
          </div>

          <div>
            <span className="metric-dot blue-dot" />
            Assigned Vehicles
            <strong>{fleet.assigned_vehicles}</strong>
          </div>

          <div>
            <span className="metric-dot orange-dot" />
            Under Maintenance
            <strong>{fleet.vehicles_under_maintenance}</strong>
          </div>

          <div>
            <span className="metric-dot purple-dot" />
            Operational Vehicles
            <strong>{fleet.operational_vehicles}</strong>
          </div>

        </div>

        <div className="analytics-extra-info">
          <span>Operational Utilization</span>
          <strong>
            {formatPercent(fleet.operational_utilization_percentage)}
          </strong>
        </div>

      </div>


      {/* TRIP PERFORMANCE */}

      <h3 className="analytics-section-title">
        Trip Performance Analysis
      </h3>

      <div className="analytics-panel">

        <div className="analytics-panel-heading">
          <div>
            <h3>Trip Status Distribution</h3>
            <p>Performance of all fleet assignments</p>
          </div>

          <strong className="analytics-percentage">
            {formatPercent(trips.completion_rate_percentage)}
          </strong>
        </div>

        <div className="analytics-bar-list">

          <div className="analytics-bar-item">
            <div>
              <span>Completed Trips</span>
              <strong>{trips.completed_trips}</strong>
            </div>
            <div className="analytics-bar-track">
              <div
                className="bar-fill completed-fill"
                style={{
                  width: getBarWidth(
                    trips.completed_trips,
                    trips.total_trips
                  ),
                }}
              />
            </div>
          </div>

          <div className="analytics-bar-item">
            <div>
              <span>Ongoing Trips</span>
              <strong>{trips.ongoing_trips}</strong>
            </div>
            <div className="analytics-bar-track">
              <div
                className="bar-fill ongoing-fill"
                style={{
                  width: getBarWidth(
                    trips.ongoing_trips,
                    trips.total_trips
                  ),
                }}
              />
            </div>
          </div>

          <div className="analytics-bar-item">
            <div>
              <span>Assigned Trips</span>
              <strong>{trips.assigned_trips}</strong>
            </div>
            <div className="analytics-bar-track">
              <div
                className="bar-fill assigned-fill"
                style={{
                  width: getBarWidth(
                    trips.assigned_trips,
                    trips.total_trips
                  ),
                }}
              />
            </div>
          </div>

          <div className="analytics-bar-item">
            <div>
              <span>Cancelled Trips</span>
              <strong>{trips.cancelled_trips}</strong>
            </div>
            <div className="analytics-bar-track">
              <div
                className="bar-fill cancelled-fill"
                style={{
                  width: getBarWidth(
                    trips.cancelled_trips,
                    trips.total_trips
                  ),
                }}
              />
            </div>
          </div>

        </div>

        <div className="analytics-extra-info">
          <span>Trip Completion Rate</span>
          <strong>
            {formatPercent(trips.completion_rate_percentage)}
          </strong>
        </div>

      </div>


      {/* DRIVER PERFORMANCE */}

      <h3 className="analytics-section-title">
        Driver Performance Analysis
      </h3>

      <div className="analytics-summary-grid">

        <div className="analytics-card blue-card">
          <span>👥</span>
          <p>Total Drivers</p>
          <h2>{drivers.total_drivers}</h2>
        </div>

        <div className="analytics-card green-card">
          <span>✓</span>
          <p>On Duty</p>
          <h2>{drivers.on_duty_drivers}</h2>
        </div>

        <div className="analytics-card orange-card">
          <span>⏸</span>
          <p>Off Duty</p>
          <h2>{drivers.off_duty_drivers}</h2>
        </div>

        <div className="analytics-card purple-card">
          <span>🔒</span>
          <p>Inactive Drivers</p>
          <h2>{drivers.inactive_drivers}</h2>
        </div>

      </div>

      <div className="analytics-panel">

        <div className="analytics-panel-heading">
          <div>
            <h3>Individual Driver Performance</h3>
            <p>Trip completion statistics for each driver</p>
          </div>
        </div>

        <div className="analytics-table-container">
          <table className="analytics-table">
            <thead>
              <tr>
                <th>Driver Name</th>
                <th>Duty Status</th>
                <th>Total Trips</th>
                <th>Completed</th>
                <th>Ongoing</th>
                <th>Cancelled</th>
                <th>Completion Rate</th>
              </tr>
            </thead>

            <tbody>
              {driverList.length > 0 ? (
                driverList.map(driver => (
                  <tr key={driver.driver_id}>
                    <td>
                      <strong>{driver.driver_name}</strong>
                      <small>{driver.username}</small>
                    </td>

                    <td>
                      <span className={`analytics-status ${
                        driver.duty_status === 'On Duty'
                          ? 'status-on'
                          : 'status-off'
                      }`}>
                        {driver.duty_status}
                      </span>
                    </td>

                    <td>{driver.total_trips}</td>
                    <td>{driver.completed_trips}</td>
                    <td>{driver.ongoing_trips}</td>
                    <td>{driver.cancelled_trips}</td>
                    <td>
                      {formatPercent(
                        driver.completion_rate_percentage
                      )}
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan="7" className="analytics-no-data">
                    No driver performance records available.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

      </div>


      {/* OPERATIONAL EFFICIENCY */}

      <h3 className="analytics-section-title">
        Operational Efficiency Analysis
      </h3>

      <div className="analytics-summary-grid">

        <div className="analytics-card blue-card">
          <span>🛠️</span>
          <p>Total Maintenance</p>
          <h2>{efficiency.total_maintenance_records}</h2>
        </div>

        <div className="analytics-card green-card">
          <span>✓</span>
          <p>Completed Maintenance</p>
          <h2>{efficiency.completed_maintenance}</h2>
        </div>

        <div className="analytics-card orange-card">
          <span>⚠️</span>
          <p>Overdue Maintenance</p>
          <h2>{efficiency.overdue_maintenance}</h2>
        </div>

        <div className="analytics-card purple-card">
          <span>⏱️</span>
          <p>Estimated Downtime</p>
          <h2>{efficiency.estimated_downtime_days}</h2>
          <small>Days</small>
        </div>

      </div>

      <div className="analytics-panel">

        <div className="analytics-panel-heading">
          <div>
            <h3>Maintenance Operations</h3>
            <p>Maintenance workload and cost analysis</p>
          </div>
        </div>

        <div className="analytics-metrics-grid">

          <div>
            Scheduled Maintenance
            <strong>{efficiency.scheduled_maintenance}</strong>
          </div>

          <div>
            In Progress
            <strong>{efficiency.in_progress_maintenance}</strong>
          </div>

          <div>
            Completed
            <strong>{efficiency.completed_maintenance}</strong>
          </div>

          <div>
            Cancelled
            <strong>{efficiency.cancelled_maintenance}</strong>
          </div>

        </div>

        <div className="analytics-extra-info">
          <span>Total Maintenance Cost</span>
          <strong>
            {formatCurrency(efficiency.total_maintenance_cost)}
          </strong>
        </div>

        <div className="analytics-extra-info">
          <span>Vehicles Under Maintenance</span>
          <strong>
            {efficiency.vehicles_under_maintenance}
          </strong>
        </div>

      </div>


      {/* FOOTER */}

      <div className="analytics-last-updated">
        Analytics calculated from current FleetFlow database records.
      </div>

    </section>
  )
}

export default Analytics
