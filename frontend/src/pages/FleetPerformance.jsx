
import { useCallback, useEffect, useMemo, useState } from 'react'

const API = 'https://fleetflow-fleet-management-logistics.onrender.com'

function FleetPerformance() {
  const [vehicleData, setVehicleData] = useState([])
  const [productivityData, setProductivityData] = useState([])
  const [trendData, setTrendData] = useState([])

  const [drivers, setDrivers] = useState([])
  const [selectedDriverId, setSelectedDriverId] = useState('')
  const [driverDetails, setDriverDetails] = useState(null)
  const [driverTrends, setDriverTrends] = useState([])

  const [attendanceRecords, setAttendanceRecords] = useState([])
  const [selectedYear, setSelectedYear] = useState(
    new Date().getFullYear()
  )

  const [userRole, setUserRole] = useState('')
  const [loading, setLoading] = useState(true)
  const [driverLoading, setDriverLoading] = useState(false)
  const [error, setError] = useState('')
  const [attendanceMessage, setAttendanceMessage] = useState('')
  const [attendanceError, setAttendanceError] = useState('')

  const [editingAttendanceId, setEditingAttendanceId] = useState(null)

  const [attendanceForm, setAttendanceForm] = useState({
    attendance_date: new Date().toISOString().slice(0, 10),
    status: 'Present',
    check_in: '',
    check_out: '',
    notes: ''
  })

  const token = localStorage.getItem('access_token')

  const headers = {
    Authorization: `Bearer ${token}`,
    'Content-Type': 'application/json'
  }

  const canManageAttendance = [
    'Fleet Manager',
    'Dispatcher'
  ].includes(userRole)

  const moneyStyle = {
    color: 'var(--text-primary, #172033)'
  }

  const cardStyle = {
    background: 'var(--card-bg, #ffffff)',
    border: '1px solid var(--border-color, #e5e7eb)',
    borderRadius: '12px',
    padding: '20px',
    minWidth: 0
  }

  const headingStyle = {
    fontSize: '14px',
    color: 'var(--text-secondary, #64748b)',
    marginBottom: '10px'
  }

  const valueStyle = {
    fontSize: '28px',
    fontWeight: '700',
    margin: 0,
    color: 'var(--text-primary, #172033)'
  }

  const sectionStyle = {
    background: 'var(--card-bg, #ffffff)',
    border: '1px solid var(--border-color, #e5e7eb)',
    borderRadius: '12px',
    padding: '20px',
    marginTop: '24px',
    overflowX: 'auto'
  }

  const tableStyle = {
    width: '100%',
    borderCollapse: 'collapse',
    minWidth: '650px'
  }

  const cellStyle = {
    padding: '13px 12px',
    borderBottom: '1px solid var(--border-color, #e5e7eb)',
    textAlign: 'left',
    fontSize: '13px'
  }

  const inputStyle = {
    width: '100%',
    padding: '10px 12px',
    border: '1px solid var(--border-color, #cbd5e1)',
    borderRadius: '7px',
    background: 'var(--card-bg, #ffffff)',
    color: 'var(--text-primary, #172033)',
    boxSizing: 'border-box'
  }

  const buttonStyle = {
    padding: '9px 14px',
    border: 'none',
    borderRadius: '7px',
    cursor: 'pointer',
    fontWeight: '600',
    marginRight: '7px'
  }

  const fetchPerformance = useCallback(async () => {
    try {
      setLoading(true)
      setError('')

      const [
        vehicleResponse,
        productivityResponse,
        trendsResponse,
        driversResponse,
        userResponse
      ] = await Promise.all([
        fetch(`${API}/analytics/vehicle-performance`, { headers }),
        fetch(`${API}/analytics/vehicle-productivity`, { headers }),
        fetch(`${API}/analytics/fleet-performance-trends`, { headers }),
        fetch(`${API}/analytics/driver-performance`, { headers }),
        fetch(`${API}/auth/me`, { headers })
      ])

      if (
        !vehicleResponse.ok ||
        !productivityResponse.ok ||
        !trendsResponse.ok ||
        !driversResponse.ok ||
        !userResponse.ok
      ) {
        throw new Error(
          'Unable to load fleet and driver performance information.'
        )
      }

      const vehicleResult = await vehicleResponse.json()
      const productivityResult = await productivityResponse.json()
      const trendsResult = await trendsResponse.json()
      const driversResult = await driversResponse.json()
      const userResult = await userResponse.json()

      setVehicleData(vehicleResult.vehicle_performance || [])

      setProductivityData(
        productivityResult.vehicle_productivity_ranking || []
      )

      setTrendData(
        trendsResult.monthly_fleet_performance || []
      )

      setDrivers(
        driversResult.driver_performance || []
      )

      setUserRole(userResult.role || '')

    } catch (err) {
      setError(err.message || 'Something went wrong.')
    } finally {
      setLoading(false)
    }
  }, [])

  const fetchDriverDetails = useCallback(async () => {
    if (!selectedDriverId) {
      setDriverDetails(null)
      setDriverTrends([])
      setAttendanceRecords([])
      return
    }

    try {
      setDriverLoading(true)
      setAttendanceError('')

      const [
        detailsResponse,
        trendsResponse,
        attendanceResponse
      ] = await Promise.all([
        fetch(
          `${API}/analytics/driver-performance/${selectedDriverId}`,
          { headers }
        ),
        fetch(
          `${API}/analytics/driver-performance/${selectedDriverId}/monthly-trends?year=${selectedYear}`,
          { headers }
        ),
        fetch(
          `${API}/attendance/?driver_id=${selectedDriverId}`,
          { headers }
        )
      ])

      if (
        !detailsResponse.ok ||
        !trendsResponse.ok ||
        !attendanceResponse.ok
      ) {
        throw new Error('Unable to load selected driver information.')
      }

      const detailsResult = await detailsResponse.json()
      const trendsResult = await trendsResponse.json()
      const attendanceResult = await attendanceResponse.json()

      setDriverDetails(detailsResult)

      setDriverTrends(
        trendsResult.monthly_driver_performance || []
      )

      setAttendanceRecords(
        attendanceResult.attendance || []
      )

    } catch (err) {
      setAttendanceError(err.message)
    } finally {
      setDriverLoading(false)
    }
  }, [selectedDriverId, selectedYear])

  useEffect(() => {
    fetchPerformance()
  }, [fetchPerformance])

  useEffect(() => {
    fetchDriverDetails()
  }, [fetchDriverDetails])

  const totalVehicles = vehicleData.length

  const totalTrips = vehicleData.reduce(
    (sum, vehicle) => sum + (vehicle.total_trips || 0),
    0
  )

  const completedTrips = vehicleData.reduce(
    (sum, vehicle) => sum + (vehicle.completed_trips || 0),
    0
  )

  const bestVehicle = productivityData.length > 0
    ? productivityData[0]
    : null

  const totalTrendTrips = trendData.reduce(
    (sum, month) => sum + (month.total_trips || 0),
    0
  )

  const selectedDriver = useMemo(
    () => drivers.find(
      driver => String(driver.driver_id) === String(selectedDriverId)
    ),
    [drivers, selectedDriverId]
  )

  const attendanceSummary = driverDetails?.attendance || {}

  const tripSummary = driverDetails?.trips || {}

  const driver = driverDetails?.driver || {}

  const monthlyMax = Math.max(
    ...trendData.map(item => item.total_trips || 0),
    1
  )

  const driverMonthlyMax = Math.max(
    ...driverTrends.map(item => item.total_trips || 0),
    1
  )

  const resetAttendanceForm = () => {
    setEditingAttendanceId(null)

    setAttendanceForm({
      attendance_date: new Date().toISOString().slice(0, 10),
      status: 'Present',
      check_in: '',
      check_out: '',
      notes: ''
    })
  }

  const handleAttendanceChange = event => {
    const { name, value } = event.target

    setAttendanceForm(previous => ({
      ...previous,
      [name]: value
    }))
  }

  const handleAttendanceSubmit = async event => {
    event.preventDefault()

    setAttendanceMessage('')
    setAttendanceError('')

    if (!selectedDriverId) {
      setAttendanceError('Please select a driver first.')
      return
    }

    if (
      attendanceForm.check_in &&
      attendanceForm.check_out &&
      attendanceForm.check_out < attendanceForm.check_in
    ) {
      setAttendanceError(
        'Check-out cannot be earlier than check-in.'
      )
      return
    }

    try {
      const payload = {
        status: attendanceForm.status,
        check_in: attendanceForm.check_in
          ? `${attendanceForm.attendance_date}T${attendanceForm.check_in}:00`
          : null,
        check_out: attendanceForm.check_out
          ? `${attendanceForm.attendance_date}T${attendanceForm.check_out}:00`
          : null,
        notes: attendanceForm.notes || null
      }

      let response

      if (editingAttendanceId) {
        response = await fetch(
          `${API}/attendance/${editingAttendanceId}`,
          {
            method: 'PUT',
            headers,
            body: JSON.stringify(payload)
          }
        )
      } else {
        response = await fetch(
          `${API}/attendance/`,
          {
            method: 'POST',
            headers,
            body: JSON.stringify({
              ...payload,
              driver_id: Number(selectedDriverId),
              attendance_date: attendanceForm.attendance_date
            })
          }
        )
      }

      const result = await response.json()

      if (!response.ok) {
        throw new Error(
          result.detail || 'Unable to save attendance.'
        )
      }

      setAttendanceMessage(
        editingAttendanceId
          ? 'Attendance updated successfully.'
          : 'Attendance recorded successfully.'
      )

      resetAttendanceForm()

      await fetchDriverDetails()

      await fetchPerformance()

    } catch (err) {
      setAttendanceError(err.message)
    }
  }

  const handleEditAttendance = record => {
    setEditingAttendanceId(record.id || record.attendance_id)

    setAttendanceForm({
      attendance_date: String(record.attendance_date).slice(0, 10),
      status: record.status,
      check_in: record.check_in
        ? String(record.check_in).slice(11, 16)
        : '',
      check_out: record.check_out
        ? String(record.check_out).slice(11, 16)
        : '',
      notes: record.notes || ''
    })

    setAttendanceMessage('')
    setAttendanceError('')

    document.getElementById('attendance-management-form')
      ?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }

  const attendancePercentage =
    attendanceSummary.attendance_percentage

  return (
    <div className="fleet-performance-page">

      {/* PAGE HEADER */}

      <div className="section-heading">
        <div>
          <h2>Fleet Performance Dashboard</h2>
          <p>
            Vehicle productivity, driver performance, attendance
            and monthly operational trends.
          </p>
        </div>

        <button
          className="refresh-button"
          onClick={fetchPerformance}
          disabled={loading}
        >
          ↻ {loading ? 'Loading...' : 'Refresh'}
        </button>
      </div>

      {error && (
        <div className="no-data">
          {error}
          <br />
          <button
            className="refresh-button"
            onClick={fetchPerformance}
          >
            Try Again
          </button>
        </div>
      )}

      {loading ? (
        <div className="no-data">
          Loading fleet performance information...
        </div>
      ) : !error && (
        <>

          {/* VEHICLE SUMMARY CARDS */}

          <section
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
              gap: '16px',
              marginTop: '22px'
            }}
          >

            <div style={cardStyle}>
              <p style={headingStyle}>Total Vehicles</p>
              <h2 style={valueStyle}>{totalVehicles}</h2>
              <small>Vehicles in the fleet</small>
            </div>

            <div style={cardStyle}>
              <p style={headingStyle}>Total Trips</p>
              <h2 style={valueStyle}>{totalTrips}</h2>
              <small>Trips across all vehicles</small>
            </div>

            <div style={cardStyle}>
              <p style={headingStyle}>Completed Trips</p>
              <h2 style={valueStyle}>{completedTrips}</h2>
              <small>Successfully delivered trips</small>
            </div>

            <div style={cardStyle}>
              <p style={headingStyle}>Best Performing Vehicle</p>
              <h2 style={{ ...valueStyle, fontSize: '20px' }}>
                {bestVehicle
                  ? bestVehicle.registration_number
                  : 'No Data'}
              </h2>
              <small>
                {bestVehicle
                  ? `${bestVehicle.completed_trips} completed trips`
                  : 'No completed trips available'}
              </small>
            </div>

          </section>

          {/* VEHICLE-WISE PERFORMANCE */}

          <section style={sectionStyle}>
            <h3>Vehicle-wise Performance</h3>
            <p>Trip performance of each registered vehicle.</p>

            <table style={tableStyle}>
              <thead>
                <tr>
                  {[
                    'Vehicle ID',
                    'Registration Number',
                    'Vehicle Type',
                    'Status',
                    'Total Trips',
                    'Completed',
                    'Ongoing',
                    'Cancelled',
                    'Completion Rate'
                  ].map(header => (
                    <th key={header} style={cellStyle}>{header}</th>
                  ))}
                </tr>
              </thead>

              <tbody>
                {vehicleData.length > 0 ? (
                  vehicleData.map(vehicle => (
                    <tr key={vehicle.vehicle_id}>
                      <td style={cellStyle}>
                        VH-{String(vehicle.vehicle_id).padStart(3, '0')}
                      </td>
                      <td style={cellStyle}>
                        <strong>{vehicle.registration_number}</strong>
                      </td>
                      <td style={cellStyle}>{vehicle.vehicle_type}</td>
                      <td style={cellStyle}>{vehicle.vehicle_status}</td>
                      <td style={cellStyle}>{vehicle.total_trips}</td>
                      <td style={cellStyle}>{vehicle.completed_trips}</td>
                      <td style={cellStyle}>{vehicle.ongoing_trips}</td>
                      <td style={cellStyle}>{vehicle.cancelled_trips}</td>
                      <td style={cellStyle}>
                        {vehicle.completion_rate_percentage}%
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan="9" style={cellStyle}>
                      No vehicle performance records available.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </section>

          {/* VEHICLE PRODUCTIVITY RANKING */}

          <section style={sectionStyle}>
            <h3>Vehicle Productivity Ranking</h3>
            <p>Vehicles ranked according to completed trips.</p>

            <table style={tableStyle}>
              <thead>
                <tr>
                  <th style={cellStyle}>Rank</th>
                  <th style={cellStyle}>Registration Number</th>
                  <th style={cellStyle}>Vehicle Type</th>
                  <th style={cellStyle}>Total Trips</th>
                  <th style={cellStyle}>Completed Trips</th>
                  <th style={cellStyle}>Productivity Score</th>
                </tr>
              </thead>

              <tbody>
                {productivityData.length > 0 ? (
                  productivityData.map(vehicle => (
                    <tr key={vehicle.vehicle_id}>
                      <td style={cellStyle}>
                        <strong>#{vehicle.rank}</strong>
                      </td>
                      <td style={cellStyle}>
                        {vehicle.registration_number}
                      </td>
                      <td style={cellStyle}>{vehicle.vehicle_type}</td>
                      <td style={cellStyle}>{vehicle.total_trips}</td>
                      <td style={cellStyle}>{vehicle.completed_trips}</td>
                      <td style={cellStyle}>
                        {vehicle.productivity_score}
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan="6" style={cellStyle}>
                      No productivity records available.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </section>

          {/* MONTHLY FLEET PERFORMANCE */}

          <section style={sectionStyle}>
            <h3>Monthly Fleet Performance Trends</h3>
            <p>
              Monthly comparison of total trips and completed trips.
            </p>

            <div style={{ margin: '20px 0' }}>
              <strong>Total Trips Across Recorded Months: </strong>
              {totalTrendTrips}
            </div>

            {trendData.length > 0 ? (
              <div style={{ display: 'grid', gap: '20px' }}>

                {trendData.map(month => (
                  <div key={month.month}>

                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        gap: '12px',
                        marginBottom: '7px',
                        fontSize: '13px'
                      }}
                    >
                      <strong>{month.month}</strong>
                      <span>
                        {month.completed_trips} completed / {month.total_trips} total
                      </span>
                    </div>

                    <div
                      style={{
                        height: '13px',
                        background: '#e5e7eb',
                        borderRadius: '10px',
                        overflow: 'hidden'
                      }}
                    >
                      <div
                        style={{
                          height: '100%',
                          width: `${Math.min(
                            (month.completed_trips / monthlyMax) * 100,
                            100
                          )}%`,
                          background: '#16a34a',
                          borderRadius: '10px'
                        }}
                      />
                    </div>

                    <div
                      style={{
                        display: 'flex',
                        flexWrap: 'wrap',
                        gap: '15px',
                        marginTop: '8px',
                        fontSize: '12px',
                        color: 'var(--text-secondary, #64748b)'
                      }}
                    >
                      <span>Total: {month.total_trips}</span>
                      <span>Completed: {month.completed_trips}</span>
                      <span>Ongoing: {month.ongoing_trips}</span>
                      <span>Assigned: {month.assigned_trips}</span>
                      <span>Cancelled: {month.cancelled_trips}</span>
                      <span>Completion: {month.completion_rate_percentage}%</span>
                    </div>

                  </div>
                ))}

              </div>
            ) : (
              <p>No monthly trend records available yet.</p>
            )}
          </section>

          {/* DRIVER PERFORMANCE */}

          <section style={sectionStyle}>
            <h3>Individual Driver Performance</h3>
            <p>
              Search for a registered driver to view their trip
              performance, duty status and attendance.
            </p>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))',
                gap: '16px',
                marginTop: '18px'
              }}
            >
              <div>
                <label
                  htmlFor="driver-search"
                  style={{ display: 'block', marginBottom: '8px', fontWeight: '600' }}
                >
                  Search and Select Driver
                </label>

                <input
                  id="driver-search"
                  list="available-drivers"
                  style={inputStyle}
                  placeholder="Type driver name or username..."
                  value={
                    selectedDriverId
                      ? (
                          selectedDriver
                            ? `${selectedDriver.driver_name} (${selectedDriver.username})`
                            : ''
                        )
                      : undefined
                  }
                  onChange={event => {
                    const value = event.target.value

                    const matchedDriver = drivers.find(
                      item =>
                        `${item.driver_name} (${item.username})` === value
                    )

                    setSelectedDriverId(
                      matchedDriver
                        ? String(matchedDriver.driver_id)
                        : ''
                    )
                  }}
                />

                <datalist id="available-drivers">
                  {drivers.map(item => (
                    <option
                      key={item.driver_id}
                      value={`${item.driver_name} (${item.username})`}
                    />
                  ))}
                </datalist>
              </div>

              <div>
                <label
                  htmlFor="driver-year"
                  style={{ display: 'block', marginBottom: '8px', fontWeight: '600' }}
                >
                  Monthly Trend Year
                </label>

                <input
                  id="driver-year"
                  type="number"
                  min="2000"
                  max="2100"
                  value={selectedYear}
                  style={inputStyle}
                  onChange={event => {
                    const year = Number(event.target.value)

                    if (year >= 2000 && year <= 2100) {
                      setSelectedYear(year)
                    }
                  }}
                />
              </div>
            </div>

            {driverLoading && (
              <p>Loading selected driver performance...</p>
            )}

            {attendanceError && (
              <p style={{ color: '#dc2626', marginTop: '15px' }}>
                {attendanceError}
              </p>
            )}

            {!selectedDriverId && (
              <div className="no-data" style={{ marginTop: '20px' }}>
                Select a driver to view individual performance and attendance.
              </div>
            )}

            {driverDetails && !driverLoading && (
              <>

                {/* DRIVER DETAILS */}

                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))',
                    gap: '15px',
                    marginTop: '22px'
                  }}
                >

                  <div style={cardStyle}>
                    <p style={headingStyle}>Driver Name</p>
                    <h3 style={{ ...moneyStyle, margin: 0 }}>
                      {driver.driver_name}
                    </h3>
                    <small>@{driver.username}</small>
                  </div>

                  <div style={cardStyle}>
                    <p style={headingStyle}>Account Status</p>
                    <h3 style={{ ...moneyStyle, margin: 0 }}>
                      {driver.is_active ? 'Active' : 'Inactive'}
                    </h3>
                  </div>

                  <div style={cardStyle}>
                    <p style={headingStyle}>Duty Status</p>
                    <h3 style={{ ...moneyStyle, margin: 0 }}>
                      {driver.duty_status}
                    </h3>
                  </div>

                  <div style={cardStyle}>
                    <p style={headingStyle}>Total Trips</p>
                    <h3 style={{ ...valueStyle }}>
                      {tripSummary.total_trips}
                    </h3>
                  </div>

                </div>

                {/* DRIVER TRIP SUMMARY */}

                <h3 style={{ marginTop: '25px' }}>
                  Driver Trip Summary
                </h3>

                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
                    gap: '14px'
                  }}
                >

                  <div style={cardStyle}>
                    <p style={headingStyle}>Completed Trips</p>
                    <h2 style={valueStyle}>
                      {tripSummary.completed_trips}
                    </h2>
                  </div>

                  <div style={cardStyle}>
                    <p style={headingStyle}>Ongoing Trips</p>
                    <h2 style={valueStyle}>
                      {tripSummary.ongoing_trips}
                    </h2>
                  </div>

                  <div style={cardStyle}>
                    <p style={headingStyle}>Assigned Trips</p>
                    <h2 style={valueStyle}>
                      {tripSummary.assigned_trips}
                    </h2>
                  </div>

                  <div style={cardStyle}>
                    <p style={headingStyle}>Cancelled Trips</p>
                    <h2 style={valueStyle}>
                      {tripSummary.cancelled_trips}
                    </h2>
                  </div>

                  <div style={cardStyle}>
                    <p style={headingStyle}>Completion Rate</p>
                    <h2 style={valueStyle}>
                      {tripSummary.completion_rate_percentage}%
                    </h2>
                  </div>

                </div>

                {/* DRIVER ATTENDANCE SUMMARY */}

                <h3 style={{ marginTop: '25px' }}>
                  Driver Attendance Summary
                </h3>

                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
                    gap: '14px'
                  }}
                >

                  <div style={cardStyle}>
                    <p style={headingStyle}>Recorded Days</p>
                    <h2 style={valueStyle}>
                      {attendanceSummary.recorded_days}
                    </h2>
                  </div>

                  <div style={cardStyle}>
                    <p style={headingStyle}>Present</p>
                    <h2 style={valueStyle}>
                      {attendanceSummary.present_days}
                    </h2>
                  </div>

                  <div style={cardStyle}>
                    <p style={headingStyle}>Absent</p>
                    <h2 style={valueStyle}>
                      {attendanceSummary.absent_days}
                    </h2>
                  </div>

                  <div style={cardStyle}>
                    <p style={headingStyle}>Leave</p>
                    <h2 style={valueStyle}>
                      {attendanceSummary.leave_days}
                    </h2>
                  </div>

                  <div style={cardStyle}>
                    <p style={headingStyle}>Attendance Percentage</p>
                    <h2 style={valueStyle}>
                      {attendancePercentage === null ||
                      attendancePercentage === undefined
                        ? 'N/A'
                        : `${attendancePercentage}%`}
                    </h2>
                  </div>

                </div>

                {/* ATTENDANCE MANAGEMENT */}

                {canManageAttendance && (
                  <section
                    id="attendance-management-form"
                    style={{
                      ...sectionStyle,
                      marginTop: '25px'
                    }}
                  >
                    <h3>
                      {editingAttendanceId
                        ? 'Edit Attendance Record'
                        : 'Record Driver Attendance'}
                    </h3>

                    <p>
                      Record Present, Absent or Leave for the selected driver.
                    </p>

                    <form onSubmit={handleAttendanceSubmit}>

                      <div
                        style={{
                          display: 'grid',
                          gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
                          gap: '15px',
                          marginTop: '18px'
                        }}
                      >

                        <div>
                          <label>Attendance Date</label>
                          <input
                            type="date"
                            name="attendance_date"
                            value={attendanceForm.attendance_date}
                            onChange={handleAttendanceChange}
                            required
                            disabled={Boolean(editingAttendanceId)}
                            style={inputStyle}
                          />
                        </div>

                        <div>
                          <label>Attendance Status</label>
                          <select
                            name="status"
                            value={attendanceForm.status}
                            onChange={handleAttendanceChange}
                            style={inputStyle}
                            required
                          >
                            <option value="Present">Present</option>
                            <option value="Absent">Absent</option>
                            <option value="Leave">Leave</option>
                          </select>
                        </div>

                        <div>
                          <label>Check-in Time</label>
                          <input
                            type="time"
                            name="check_in"
                            value={attendanceForm.check_in}
                            onChange={handleAttendanceChange}
                            style={inputStyle}
                          />
                        </div>

                        <div>
                          <label>Check-out Time</label>
                          <input
                            type="time"
                            name="check_out"
                            value={attendanceForm.check_out}
                            onChange={handleAttendanceChange}
                            style={inputStyle}
                          />
                        </div>

                      </div>

                      <div style={{ marginTop: '15px' }}>
                        <label>Notes</label>
                        <textarea
                          name="notes"
                          value={attendanceForm.notes}
                          onChange={handleAttendanceChange}
                          rows="3"
                          placeholder="Enter attendance remarks..."
                          style={inputStyle}
                        />
                      </div>

                      <div style={{ marginTop: '16px' }}>

                        <button
                          type="submit"
                          style={{
                            ...buttonStyle,
                            background: '#2563eb',
                            color: '#ffffff'
                          }}
                        >
                          {editingAttendanceId
                            ? 'Update Attendance'
                            : 'Save Attendance'}
                        </button>

                        {editingAttendanceId && (
                          <button
                            type="button"
                            style={{
                              ...buttonStyle,
                              background: '#64748b',
                              color: '#ffffff'
                            }}
                            onClick={resetAttendanceForm}
                          >
                            Cancel Editing
                          </button>
                        )}

                      </div>

                    </form>

                    {attendanceMessage && (
                      <p style={{ color: '#16a34a', fontWeight: '600' }}>
                        {attendanceMessage}
                      </p>
                    )}

                    {attendanceError && (
                      <p style={{ color: '#dc2626' }}>
                        {attendanceError}
                      </p>
                    )}

                  </section>
                )}

                {/* DRIVER ATTENDANCE RECORDS */}

                <section style={sectionStyle}>
                  <h3>Driver Attendance Records</h3>

                  <p>
                    Attendance records for {driver.driver_name}.
                    Only recorded dates are displayed.
                  </p>

                  <table style={tableStyle}>
                    <thead>
                      <tr>
                        <th style={cellStyle}>Date</th>
                        <th style={cellStyle}>Status</th>
                        <th style={cellStyle}>Check-in</th>
                        <th style={cellStyle}>Check-out</th>
                        <th style={cellStyle}>Notes</th>
                        {canManageAttendance && (
                          <th style={cellStyle}>Action</th>
                        )}
                      </tr>
                    </thead>

                    <tbody>
                      {attendanceRecords.length > 0 ? (
                        attendanceRecords.map(record => (
                          <tr key={record.id}>
                            <td style={cellStyle}>
                              {String(record.attendance_date).slice(0, 10)}
                            </td>

                            <td style={cellStyle}>
                              <strong>{record.status}</strong>
                            </td>

                            <td style={cellStyle}>
                              {record.check_in
                                ? new Date(record.check_in).toLocaleTimeString(
                                    [],
                                    { hour: '2-digit', minute: '2-digit' }
                                  )
                                : '—'}
                            </td>

                            <td style={cellStyle}>
                              {record.check_out
                                ? new Date(record.check_out).toLocaleTimeString(
                                    [],
                                    { hour: '2-digit', minute: '2-digit' }
                                  )
                                : '—'}
                            </td>

                            <td style={cellStyle}>
                              {record.notes || '—'}
                            </td>

                            {canManageAttendance && (
                              <td style={cellStyle}>
                                <button
                                  type="button"
                                  style={{
                                    ...buttonStyle,
                                    background: '#2563eb',
                                    color: '#ffffff'
                                  }}
                                  onClick={() => handleEditAttendance(record)}
                                >
                                  Edit
                                </button>
                              </td>
                            )}
                          </tr>
                        ))
                      ) : (
                        <tr>
                          <td
                            colSpan={canManageAttendance ? 6 : 5}
                            style={cellStyle}
                          >
                            No attendance records have been recorded
                            for this driver.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </section>

                {/* INDIVIDUAL MONTHLY PERFORMANCE TRENDS */}

                <section style={sectionStyle}>
                  <h3>Monthly Driver Performance Trends</h3>

                  <p>
                    Monthly trip performance and attendance for
                    {` ${driver.driver_name} `}during {selectedYear}.
                  </p>

                  {driverTrends.length > 0 ? (
                    <div style={{ display: 'grid', gap: '22px', marginTop: '20px' }}>

                      {driverTrends.map(month => (
                        <div key={month.month}>

                          <h4>{month.month}</h4>

                          <div
                            style={{
                              display: 'flex',
                              justifyContent: 'space-between',
                              gap: '10px',
                              fontSize: '13px',
                              marginBottom: '7px'
                            }}
                          >
                            <strong>Completed Trips</strong>
                            <span>
                              {month.completed_trips} / {month.total_trips}
                            </span>
                          </div>

                          <div
                            style={{
                              height: '12px',
                              background: '#e5e7eb',
                              borderRadius: '10px',
                              overflow: 'hidden'
                            }}
                          >
                            <div
                              style={{
                                width: `${Math.min(
                                  (month.completed_trips / driverMonthlyMax) * 100,
                                  100
                                )}%`,
                                height: '100%',
                                background: '#2563eb',
                                borderRadius: '10px'
                              }}
                            />
                          </div>

                          <div
                            style={{
                              display: 'flex',
                              flexWrap: 'wrap',
                              gap: '14px',
                              fontSize: '12px',
                              marginTop: '9px',
                              color: 'var(--text-secondary, #64748b)'
                            }}
                          >
                            <span>Total Trips: {month.total_trips}</span>
                            <span>Completed: {month.completed_trips}</span>
                            <span>Ongoing: {month.ongoing_trips}</span>
                            <span>Assigned: {month.assigned_trips}</span>
                            <span>Cancelled: {month.cancelled_trips}</span>
                            <span>
                              Completion: {month.completion_rate_percentage}%
                            </span>
                          </div>

                          <div
                            style={{
                              display: 'flex',
                              flexWrap: 'wrap',
                              gap: '14px',
                              fontSize: '12px',
                              marginTop: '8px'
                            }}
                          >
                            <span>Recorded Days: {month.recorded_days}</span>
                            <span>Present: {month.present_days}</span>
                            <span>Absent: {month.absent_days}</span>
                            <span>Leave: {month.leave_days}</span>
                            <span>
                              Attendance: {
                                month.attendance_percentage === null
                                  ? 'N/A'
                                  : `${month.attendance_percentage}%`
                              }
                            </span>
                          </div>

                        </div>
                      ))}

                    </div>
                  ) : (
                    <p>
                      No monthly driver performance records available
                      for {selectedYear}.
                    </p>
                  )}
                </section>

              </>
            )}
          </section>

        </>
      )}

    </div>
  )
}

export default FleetPerformance
