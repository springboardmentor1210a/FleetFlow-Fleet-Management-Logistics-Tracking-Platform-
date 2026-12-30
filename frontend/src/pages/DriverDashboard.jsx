import { useCallback, useEffect, useState } from 'react'
import './DriverDashboard.css'

const API = 'https://fleetflow-fleet-management-logistics.onrender.com'

function StatCard({ icon, title, value, description, color }) {
  return (
    <div className="driver-stat-card">
      <div className={`driver-stat-icon ${color}`}>{icon}</div>
      <div>
        <p>{title}</p>
        <h2>{value ?? 0}</h2>
        <small>{description}</small>
      </div>
    </div>
  )
}

function getTodayDate() {
  const today = new Date()

  const year = today.getFullYear()
  const month = String(today.getMonth() + 1).padStart(2, '0')
  const day = String(today.getDate()).padStart(2, '0')

  return `${year}-${month}-${day}`
}

function formatTime(value) {
  if (!value) return 'Not recorded'

  return new Date(value).toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  })
}

function DriverDashboard() {
  const [statistics, setStatistics] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [selectedYear, setSelectedYear] = useState(new Date().getFullYear())

  const [todayAttendance, setTodayAttendance] = useState(null)
  const [attendanceLoading, setAttendanceLoading] = useState(true)
  const [attendanceActionLoading, setAttendanceActionLoading] = useState(false)
  const [attendanceMessage, setAttendanceMessage] = useState('')
  const [attendanceError, setAttendanceError] = useState('')

  const fetchStatistics = useCallback(async () => {
    try {
      setLoading(true)
      setError('')

      const token = localStorage.getItem('access_token')

      const response = await fetch(
        `${API}/analytics/my-driver-statistics?year=${selectedYear}`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      )

      if (!response.ok) {
        throw new Error('Unable to load your personal statistics.')
      }

      const data = await response.json()
      setStatistics(data)
    } catch (err) {
      setError(err.message || 'Unable to load dashboard.')
    } finally {
      setLoading(false)
    }
  }, [selectedYear])

  const fetchTodayAttendance = useCallback(async () => {
    try {
      setAttendanceLoading(true)
      setAttendanceError('')

      const token = localStorage.getItem('access_token')

      const response = await fetch(
        `${API}/attendance/my-attendance`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      )

      if (!response.ok) {
        throw new Error('Unable to load your attendance details.')
      }

      const data = await response.json()

      const todayRecord = (data.attendance || []).find(
        record => record.attendance_date === getTodayDate()
      )

      setTodayAttendance(todayRecord || null)
    } catch (err) {
      setAttendanceError(
        err.message || 'Unable to load attendance details.'
      )
    } finally {
      setAttendanceLoading(false)
    }
  }, [])

  const refreshDashboard = useCallback(async () => {
    await Promise.all([
      fetchStatistics(),
      fetchTodayAttendance(),
    ])
  }, [fetchStatistics, fetchTodayAttendance])

  useEffect(() => {
    refreshDashboard()
  }, [refreshDashboard])

  const handleAttendanceAction = async (action) => {
    try {
      setAttendanceActionLoading(true)
      setAttendanceMessage('')
      setAttendanceError('')

      const token = localStorage.getItem('access_token')

      const response = await fetch(
        `${API}/attendance/my-attendance/${action}`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      )

      const data = await response.json()

      if (!response.ok) {
        throw new Error(
          data.detail || `Unable to complete attendance ${action}.`
        )
      }

      setAttendanceMessage(
        data.message || 'Attendance updated successfully.'
      )

      await refreshDashboard()

    } catch (err) {
      setAttendanceError(
        err.message || 'Attendance operation failed.'
      )
    } finally {
      setAttendanceActionLoading(false)
    }
  }

  const trips = statistics?.trips || {}
  const attendance = statistics?.attendance || {}
  const monthly = statistics?.monthly_driver_performance || []

  const monthName = (month) => {
    const date = new Date(`${month}-01T00:00:00`)
    return date.toLocaleString('en-IN', { month: 'short' })
  }

  const maxTrips = Math.max(
    1,
    ...monthly.map(item => item.total_trips || 0)
  )

  const maxAttendance = Math.max(
    1,
    ...monthly.map(item => item.recorded_days || 0)
  )

  const hasCheckedIn = Boolean(todayAttendance?.check_in)
  const hasCheckedOut = Boolean(todayAttendance?.check_out)

  if (loading && !statistics) {
    return (
      <div className="driver-dashboard-loading">
        Loading your dashboard...
      </div>
    )
  }

  return (
    <div className="driver-dashboard">

      <section className="driver-welcome">
        <div>
          <h2>Welcome, {statistics?.driver?.driver_name || 'Driver'}!</h2>
          <p>Your personal driving performance and attendance overview.</p>
        </div>

        <button
          className="driver-refresh-button"
          onClick={refreshDashboard}
          disabled={loading || attendanceLoading}
        >
          {loading || attendanceLoading ? 'Refreshing...' : '↻ Refresh'}
        </button>
      </section>

      {error && (
        <div className="driver-error">
          {error}
          <button onClick={fetchStatistics}>Try Again</button>
        </div>
      )}

      {statistics && (
        <>
          <section className="driver-profile-summary">
            <div>
              <span>Driver</span>
              <strong>{statistics.driver?.driver_name || '-'}</strong>
            </div>

            <div>
              <span>Username</span>
              <strong>{statistics.driver?.username || '-'}</strong>
            </div>

            <div>
              <span>Duty Status</span>
              <strong className="driver-duty-status">
                {statistics.driver?.duty_status || 'Unknown'}
              </strong>
            </div>

            <div>
              <span>Account Status</span>
              <strong>
                {statistics.driver?.is_active ? 'Active' : 'Inactive'}
              </strong>
            </div>
          </section>

          <h3 className="driver-section-title">My Daily Attendance</h3>

          <section
            style={{
              background: '#ffffff',
              padding: '22px',
              borderRadius: '12px',
              marginBottom: '25px',
              border: '1px solid #e2e8f0',
            }}
          >
            <h3 style={{ marginTop: 0 }}>Today's Attendance</h3>

            <p style={{ color: '#64748b' }}>
              Date: {new Date().toLocaleDateString('en-IN')}
            </p>

            {attendanceLoading ? (
              <p>Loading today's attendance...</p>
            ) : (
              <>
                <div style={{ marginBottom: '15px' }}>
                  <strong>Attendance Status: </strong>

                  <span
                    style={{
                      color: hasCheckedIn ? '#15803d' : '#64748b',
                      fontWeight: 'bold',
                    }}
                  >
                    {todayAttendance?.status || 'Not marked'}
                  </span>
                </div>

                <div style={{ marginBottom: '15px' }}>
                  <p>
                    <strong>Check-in:</strong>{' '}
                    {formatTime(todayAttendance?.check_in)}
                  </p>

                  <p>
                    <strong>Check-out:</strong>{' '}
                    {formatTime(todayAttendance?.check_out)}
                  </p>
                </div>

                {!hasCheckedIn && (
                  <button
                    onClick={() => handleAttendanceAction('check-in')}
                    disabled={attendanceActionLoading}
                    style={{
                      background: '#16a34a',
                      color: '#ffffff',
                      border: 'none',
                      padding: '11px 22px',
                      borderRadius: '7px',
                      cursor: attendanceActionLoading ? 'not-allowed' : 'pointer',
                      fontWeight: 'bold',
                      marginRight: '10px',
                      opacity: attendanceActionLoading ? 0.6 : 1,
                    }}
                  >
                    {attendanceActionLoading ? 'Processing...' : '✓ Check In'}
                  </button>
                )}

                {hasCheckedIn && !hasCheckedOut && (
                  <button
                    onClick={() => handleAttendanceAction('check-out')}
                    disabled={attendanceActionLoading}
                    style={{
                      background: '#2563eb',
                      color: '#ffffff',
                      border: 'none',
                      padding: '11px 22px',
                      borderRadius: '7px',
                      cursor: attendanceActionLoading ? 'not-allowed' : 'pointer',
                      fontWeight: 'bold',
                      opacity: attendanceActionLoading ? 0.6 : 1,
                    }}
                  >
                    {attendanceActionLoading ? 'Processing...' : '↗ Check Out'}
                  </button>
                )}

                {hasCheckedOut && (
                  <p style={{ color: '#15803d', fontWeight: 'bold' }}>
                    ✓ You have completed today's attendance.
                  </p>
                )}

                {attendanceMessage && (
                  <p style={{ color: '#15803d', marginTop: '15px' }}>
                    {attendanceMessage}
                  </p>
                )}

                {attendanceError && (
                  <p style={{ color: '#dc2626', marginTop: '15px' }}>
                    {attendanceError}
                  </p>
                )}
              </>
            )}
          </section>

          <h3 className="driver-section-title">My Trip Performance</h3>

          <section className="driver-stats-grid">
            <StatCard
              icon="🚛"
              title="Total Trips"
              value={trips.total_trips}
              description="All your recorded trips"
              color="blue"
            />

            <StatCard
              icon="✓"
              title="Completed"
              value={trips.completed_trips}
              description="Successfully completed"
              color="green"
            />

            <StatCard
              icon="↻"
              title="Ongoing"
              value={trips.ongoing_trips}
              description="Currently in progress"
              color="orange"
            />

            <StatCard
              icon="✕"
              title="Cancelled"
              value={trips.cancelled_trips}
              description="Cancelled trips"
              color="red"
            />

            <StatCard
              icon="📋"
              title="Assigned / Pending"
              value={trips.assigned_trips}
              description="Waiting to begin"
              color="purple"
            />

            <StatCard
              icon="🏆"
              title="Completion Rate"
              value={`${trips.completion_rate_percentage || 0}%`}
              description="Completed trips percentage"
              color="teal"
            />
          </section>

          <h3 className="driver-section-title">My Attendance Overview</h3>

          <section className="driver-stats-grid">
            <StatCard
              icon="📅"
              title="Recorded Days"
              value={attendance.recorded_days}
              description="Days with recorded attendance"
              color="blue"
            />

            <StatCard
              icon="✓"
              title="Present"
              value={attendance.present_days}
              description="Days marked present"
              color="green"
            />

            <StatCard
              icon="✕"
              title="Absent"
              value={attendance.absent_days}
              description="Days marked absent"
              color="red"
            />

            <StatCard
              icon="🗓️"
              title="Leave"
              value={attendance.leave_days}
              description="Recorded leave days"
              color="purple"
            />

            <StatCard
              icon="📊"
              title="Attendance Rate"
              value={`${attendance.attendance_percentage ?? 0}%`}
              description="Based on recorded attendance"
              color="teal"
            />
          </section>

          <section className="driver-chart-section">
            <div className="driver-chart-heading">
              <div>
                <h3>Monthly Performance</h3>
                <p>Your trip and attendance trends</p>
              </div>

              <select
                value={selectedYear}
                onChange={event => setSelectedYear(Number(event.target.value))}
              >
                {[2025, 2026, 2027].map(year => (
                  <option key={year} value={year}>{year}</option>
                ))}
              </select>
            </div>

            {monthly.length === 0 ? (
              <p className="driver-no-data">
                No monthly records available for this year.
              </p>
            ) : (
              <>
                <h4>Trip Performance</h4>

                <div className="driver-monthly-chart">
                  {monthly.map(item => (
                    <div className="driver-month-column" key={item.month}>
                      <div className="driver-bar-area">
                        <div
                          className="driver-bar driver-trip-bar"
                          style={{
                            height: `${Math.max(4, (item.total_trips / maxTrips) * 100)}%`,
                          }}
                          title={`${item.total_trips} total trips`}
                        />
                      </div>
                      <strong>{item.total_trips}</strong>
                      <span>{monthName(item.month)}</span>
                    </div>
                  ))}
                </div>

                <div className="driver-chart-legend">
                  <span><i className="legend-total" /> Total trips</span>
                </div>

                <h4>Monthly Attendance</h4>

                <div className="driver-monthly-chart">
                  {monthly.map(item => (
                    <div className="driver-month-column" key={item.month}>
                      <div className="driver-bar-area">
                        <div
                          className="driver-bar driver-attendance-bar"
                          style={{
                            height: `${Math.max(4, (item.recorded_days / maxAttendance) * 100)}%`,
                          }}
                          title={`${item.recorded_days} recorded days`}
                        />
                      </div>
                      <strong>
                        {item.attendance_percentage == null
                          ? '—'
                          : `${item.attendance_percentage}%`}
                      </strong>
                      <span>{monthName(item.month)}</span>
                    </div>
                  ))}
                </div>

                <div className="driver-chart-legend">
                  <span>
                    <i className="legend-attendance" /> Recorded attendance
                  </span>
                </div>

                <div className="driver-monthly-details">
                  <h4>Monthly Details</h4>

                  <div className="driver-table-container">
                    <table>
                      <thead>
                        <tr>
                          <th>Month</th>
                          <th>Total Trips</th>
                          <th>Completed</th>
                          <th>Ongoing</th>
                          <th>Cancelled</th>
                          <th>Present</th>
                          <th>Absent</th>
                          <th>Attendance</th>
                        </tr>
                      </thead>

                      <tbody>
                        {monthly.map(item => (
                          <tr key={item.month}>
                            <td>
                              {monthName(item.month)} {item.month.slice(0, 4)}
                            </td>
                            <td>{item.total_trips}</td>
                            <td>{item.completed_trips}</td>
                            <td>{item.ongoing_trips}</td>
                            <td>{item.cancelled_trips}</td>
                            <td>{item.present_days}</td>
                            <td>{item.absent_days}</td>
                            <td>
                              {item.attendance_percentage == null
                                ? 'No records'
                                : `${item.attendance_percentage}%`}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </>
            )}
          </section>
        </>
      )}
    </div>
  )
}

export default DriverDashboard