
import { useEffect, useState } from 'react'
import './Drivers.css'

const API_URL = 'https://fleetflow-fleet-management-logistics.onrender.com'

function Drivers({ role }) {
  const [drivers, setDrivers] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [search, setSearch] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [saving, setSaving] = useState(false)
  const [editingDriver, setEditingDriver] = useState(null)
  const [selectedDriverId, setSelectedDriverId] = useState(null)

  const isDispatcher =
    String(role || '').trim().toLowerCase() === 'dispatcher'

  const [form, setForm] = useState({
    full_name: '',
    email: '',
    password: '',
    license_number: '',
    license_expiry_date: ''
  })

  const getHeaders = () => ({
    'Content-Type': 'application/json',
    Authorization: `Bearer ${localStorage.getItem('access_token')}`
  })

  const loadDrivers = async () => {
    try {
      setLoading(true)

      const response = await fetch(`${API_URL}/drivers/`, {
        headers: getHeaders()
      })

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.detail || 'Unable to load drivers.')
      }

      setDrivers(data.drivers || [])
      setError('')
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadDrivers()
  }, [])

  // DRIVER ASSIGNMENT STATUS
  const isDriverAssigned = (driver) => {
    return Boolean(
      driver.assignment_id || driver.assigned_vehicle
    )
  }

  const getAssignmentStatus = (driver) => {
    return isDriverAssigned(driver)
      ? 'Assigned'
      : 'Not Assigned'
  }

  const getDriverDutyStatus = (driver) => {
    if (!driver.is_active) return 'Inactive'

    if (driver.duty_status) return driver.duty_status

    if (driver.is_off_duty) return 'Off Duty'

    if (isDriverAssigned(driver)) return 'Assigned'

    return 'Available'
  }

  const getAccountStatus = (driver) => {
    return driver.is_active ? 'Active' : 'Inactive'
  }

  // LICENCE EXPIRY STATUS
  const getLicenceStatus = (driver) => {
    if (
      !driver.license_number?.trim() ||
      !driver.license_expiry_date
    ) {
      return {
        label: 'Not Provided',
        className: 'not-provided',
        daysRemaining: null
      }
    }

    const expiryParts = driver.license_expiry_date
      .split('-')
      .map(Number)

    if (
      expiryParts.length !== 3 ||
      expiryParts.some(Number.isNaN)
    ) {
      return {
        label: 'Not Provided',
        className: 'not-provided',
        daysRemaining: null
      }
    }

    const [year, month, day] = expiryParts
    const expiryDate = new Date(Date.UTC(year, month - 1, day))

    if (
      expiryDate.getUTCFullYear() !== year ||
      expiryDate.getUTCMonth() !== month - 1 ||
      expiryDate.getUTCDate() !== day
    ) {
      return {
        label: 'Not Provided',
        className: 'not-provided',
        daysRemaining: null
      }
    }

    const now = new Date()
    const today = Date.UTC(
      now.getFullYear(),
      now.getMonth(),
      now.getDate()
    )

    const daysRemaining = Math.round(
      (expiryDate.getTime() - today) / 86400000
    )

    if (daysRemaining < 0) {
      return {
        label: 'Expired',
        className: 'expired',
        daysRemaining
      }
    }

    if (daysRemaining <= 30) {
      return {
        label: 'Expiring Soon',
        className: 'expiring-soon',
        daysRemaining
      }
    }

    return {
      label: 'Valid',
      className: 'valid',
      daysRemaining
    }
  }

  const handleChange = (event) => {
    setForm({
      ...form,
      [event.target.name]: event.target.value
    })
  }

  const resetForm = () => {
    setForm({
      full_name: '',
      email: '',
      password: '',
      license_number: '',
      license_expiry_date: ''
    })

    setEditingDriver(null)
    setShowForm(false)
  }

  // REGISTER DRIVER
  const handleRegister = async (event) => {
    event.preventDefault()

    try {
      setSaving(true)
      setError('')
      setSuccess('')

      const response = await fetch(`${API_URL}/auth/register`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          full_name: form.full_name,
          email: form.email,
          password: form.password
        })
      })

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.detail || 'Driver registration failed.')
      }

      setSuccess('Driver registered successfully.')
      resetForm()
      await loadDrivers()
    } catch (err) {
      setError(err.message)
    } finally {
      setSaving(false)
    }
  }

  // OPEN EDIT FORM
  const handleEdit = (driver) => {
    setEditingDriver(driver)

    setForm({
      full_name: driver.full_name || '',
      email: driver.email || '',
      password: '',
      license_number: driver.license_number || '',
      license_expiry_date: driver.license_expiry_date || ''
    })

    setShowForm(true)
    setError('')
    setSuccess('')
  }

  // UPDATE DRIVER
  const handleUpdate = async (event) => {
    event.preventDefault()

    if (!editingDriver) return

    try {
      setSaving(true)
      setError('')
      setSuccess('')

      const response = await fetch(
        `${API_URL}/drivers/${editingDriver.id}`,
        {
          method: 'PUT',
          headers: getHeaders(),
          body: JSON.stringify({
            full_name: form.full_name,
            email: form.email,
            license_number: form.license_number,
            license_expiry_date: form.license_expiry_date || null
          })
        }
      )

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.detail || 'Unable to update driver.')
      }

      setSuccess('Driver details updated successfully.')
      resetForm()
      await loadDrivers()
    } catch (err) {
      setError(err.message)
    } finally {
      setSaving(false)
    }
  }

  // ACTIVATE / DEACTIVATE DRIVER
  const handleStatusChange = async (driver) => {
    const action = driver.is_active ? 'deactivate' : 'activate'

    if (!window.confirm(
      `Are you sure you want to ${action} ${driver.full_name}?`
    )) return

    try {
      setError('')
      setSuccess('')

      const response = await fetch(
        `${API_URL}/drivers/${driver.id}/status?is_active=${!driver.is_active}`,
        {
          method: 'PUT',
          headers: getHeaders()
        }
      )

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.detail || 'Unable to update driver account.')
      }

      setSuccess(data.message)
      await loadDrivers()
    } catch (err) {
      setError(err.message)
    }
  }

  // SET DRIVER OFF DUTY / AVAILABLE
  const handleDutyChange = async (driver) => {
    const setOffDuty = !driver.is_off_duty
    const action = setOffDuty ? 'Off Duty' : 'Available'

    if (!window.confirm(
      `Change ${driver.full_name}'s manual duty setting to ${action}?`
    )) return

    try {
      setError('')
      setSuccess('')

      const response = await fetch(
        `${API_URL}/drivers/${driver.id}/duty-status?is_off_duty=${setOffDuty}`,
        {
          method: 'PUT',
          headers: getHeaders()
        }
      )

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.detail || 'Unable to update duty status.')
      }

      setSuccess(data.message)
      await loadDrivers()
    } catch (err) {
      setError(err.message)
    }
  }

  // DELETE DRIVER
  const handleDelete = async (driver) => {
    const confirmed = window.confirm(
      `Permanently delete ${driver.full_name}? This action cannot be undone.`
    )

    if (!confirmed) return

    try {
      setError('')
      setSuccess('')

      const response = await fetch(
        `${API_URL}/drivers/${driver.id}`,
        {
          method: 'DELETE',
          headers: getHeaders()
        }
      )

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.detail || 'Unable to delete driver.')
      }

      if (selectedDriverId === driver.id) {
        setSelectedDriverId(null)
      }

      setSuccess(data.message)
      await loadDrivers()
    } catch (err) {
      setError(err.message)
    }
  }

  // VIEW DRIVER DETAILS
  const toggleDriverDetails = (driverId) => {
    setSelectedDriverId(
      selectedDriverId === driverId ? null : driverId
    )
  }

  const filteredDrivers = drivers.filter((driver) => {
    const value = search.toLowerCase()

    return (
      driver.full_name?.toLowerCase().includes(value) ||
      driver.email?.toLowerCase().includes(value) ||
      driver.username?.toLowerCase().includes(value) ||
      driver.duty_status?.toLowerCase().includes(value) ||
      driver.license_number?.toLowerCase().includes(value) ||
      getLicenceStatus(driver).label.toLowerCase().includes(value) ||
      getAssignmentStatus(driver).toLowerCase().includes(value) ||
      getAccountStatus(driver).toLowerCase().includes(value) ||
      driver.assigned_vehicle?.toLowerCase().includes(value) ||
      driver.trip_status?.toLowerCase().includes(value) ||
      String(driver.assignment_id || '').includes(value) ||
      String(driver.id).includes(value)
    )
  })

  const activeDrivers = drivers.filter(
    driver => driver.is_active
  ).length

  const inactiveDrivers = drivers.length - activeDrivers

  const dutyCount = (status) =>
    drivers.filter(
      driver => getDriverDutyStatus(driver) === status
    ).length

  const licenceStatusCount = (status) =>
    drivers.filter(
      driver => getLicenceStatus(driver).label === status
    ).length

  const getDutyClass = (status) => {
    switch (status) {
      case 'Available':
        return 'available'
      case 'Assigned':
        return 'assigned'
      case 'On Duty':
        return 'on-duty'
      case 'Off Duty':
        return 'off-duty'
      case 'Inactive':
        return 'inactive'
      default:
        return 'inactive'
    }
  }

  const formatDate = (value) => {
    if (!value) return 'Not provided'

    return new Date(`${value}T00:00:00`).toLocaleDateString()
  }

  const formatPercentage = (value) => {
    return value === null || value === undefined
      ? 'No data'
      : `${value}%`
  }

  // =========================================
  // DISPATCHER: DRIVER OPERATIONS OVERVIEW
  // READ-ONLY VIEW
  // =========================================

  if (isDispatcher) {
    const assignedDrivers = drivers.filter(
      driver => isDriverAssigned(driver)
    ).length

    const unassignedDrivers = drivers.length - assignedDrivers

    const activeCount = drivers.filter(
      driver => driver.is_active
    ).length

    const inactiveCount = drivers.length - activeCount

    const presentCount = drivers.reduce(
      (sum, driver) =>
        sum + (driver.attendance?.present_days || 0),
      0
    )

    const attendanceRecordCount = drivers.reduce(
      (sum, driver) =>
        sum + (driver.attendance?.total_records || 0),
      0
    )

    return (
      <div className="drivers-page">

        <div className="drivers-header">
          <div>
            <h1>Driver Operations Overview</h1>
            <p>
              Monitor driver assignments, vehicle allocation, account
              status, duty status and attendance.
            </p>
          </div>

          <button
            className="driver-details-button"
            onClick={loadDrivers}
            disabled={loading}
          >
            {loading ? 'Refreshing...' : '↻ Refresh'}
          </button>
        </div>

        {error && (
          <div className="driver-alert error">
            {error}
          </div>
        )}

        <div className="driver-stats">

          <div className="driver-stat-card">
            <span>Total Drivers</span>
            <h2>{drivers.length}</h2>
          </div>

          <div className="driver-stat-card">
            <span>Assigned Drivers</span>
            <h2>{assignedDrivers}</h2>
          </div>

          <div className="driver-stat-card">
            <span>Not Assigned</span>
            <h2>{unassignedDrivers}</h2>
          </div>

          <div className="driver-stat-card">
            <span>Active Accounts</span>
            <h2>{activeCount}</h2>
          </div>

          <div className="driver-stat-card">
            <span>Inactive Accounts</span>
            <h2>{inactiveCount}</h2>
          </div>

          <div className="driver-stat-card">
            <span>Present Days</span>
            <h2>{presentCount}</h2>
          </div>

          <div className="driver-stat-card">
            <span>Attendance Records</span>
            <h2>{attendanceRecordCount}</h2>
          </div>

        </div>

        <div className="driver-table-card">

          <div className="driver-table-heading">
            <div>
              <h2>Driver Status and Attendance</h2>
              <p>
                View each driver's current assignment, account status,
                duty status and attendance. Management actions are
                available only to authorized roles.
              </p>
            </div>

            <input
              type="search"
              className="driver-search"
              placeholder="Search name, ID, assignment, status..."
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </div>

          {loading ? (
            <div className="driver-empty">
              Loading driver information...
            </div>
          ) : filteredDrivers.length === 0 ? (
            <div className="driver-empty">
              No drivers found.
            </div>
          ) : (

            <div className="driver-table-wrapper">
              <table className="driver-table">

                <thead>
                  <tr>
                    <th>Driver ID</th>
                    <th>Driver Name</th>
                    <th>Assignment Status</th>
                    <th>Assigned Vehicle</th>
                    <th>Assignment ID</th>
                    <th>Trip Status</th>
                    <th>Account Status</th>
                    <th>Duty Status</th>
                    <th>Present Days</th>
                    <th>Absent Days</th>
                    <th>Attendance %</th>
                    <th>Details</th>
                  </tr>
                </thead>

                <tbody>
                  {filteredDrivers.map((driver) => {
                    const attendance = driver.attendance || {}
                    const assigned = isDriverAssigned(driver)
                    const assignmentStatus = getAssignmentStatus(driver)
                    const accountStatus = getAccountStatus(driver)
                    const dutyStatus = getDriverDutyStatus(driver)

                    return (
                      <tr key={driver.id}>

                        <td>
                          DR-{String(driver.id).padStart(3, '0')}
                        </td>

                        <td className="driver-name">
                          {driver.full_name || driver.username || 'Unknown'}
                        </td>

                        <td>
                          <span className={`driver-status ${assigned ? 'assigned' : 'available'}`}>
                            {assignmentStatus}
                          </span>
                        </td>

                        <td>
                          {driver.assigned_vehicle || 'Not Assigned'}
                        </td>

                        <td>
                          {driver.assignment_id
                            ? `ASN-${String(driver.assignment_id).padStart(3, '0')}`
                            : '—'}
                        </td>

                        <td>
                          {driver.trip_status || 'No Active Trip'}
                        </td>

                        <td>
                          <span className={`driver-status ${driver.is_active ? 'active' : 'inactive'}`}>
                            {accountStatus}
                          </span>
                        </td>

                        <td>
                          <span className={`driver-status ${getDutyClass(dutyStatus)}`}>
                            {dutyStatus}
                          </span>
                        </td>

                        <td>{attendance.present_days ?? 0}</td>

                        <td>{attendance.absent_days ?? 0}</td>

                        <td>
                          {formatPercentage(attendance.attendance_percentage)}
                        </td>

                        <td>
                          <button
                            className="driver-details-button"
                            onClick={() => toggleDriverDetails(driver.id)}
                          >
                            {selectedDriverId === driver.id
                              ? 'Hide Details'
                              : 'View Details'}
                          </button>
                        </td>

                      </tr>
                    )
                  })}
                </tbody>

              </table>
            </div>
          )}

          <div className="driver-table-footer">
            Showing {filteredDrivers.length} of {drivers.length} drivers
          </div>

        </div>

        {selectedDriverId !== null && (() => {
          const driver = drivers.find(
            item => item.id === selectedDriverId
          )

          if (!driver) return null

          const attendance = driver.attendance || {}
          const assigned = isDriverAssigned(driver)
          const dutyStatus = getDriverDutyStatus(driver)

          return (
            <div className="driver-details-card">

              <div className="driver-details-heading">
                <div>
                  <h2>
                    {driver.full_name || driver.username} - Driver Overview
                  </h2>
                  <p>
                    Driver ID: DR-{String(driver.id).padStart(3, '0')}
                  </p>
                </div>

                <button
                  className="driver-close-details"
                  onClick={() => setSelectedDriverId(null)}
                >
                  Close
                </button>
              </div>

              <div className="driver-details-section">
                <h3>Current Driver Status</h3>

                <div className="driver-information-grid">

                  <div>
                    <span>Driver Name</span>
                    <strong>{driver.full_name || 'Not provided'}</strong>
                  </div>

                  <div>
                    <span>Assignment Status</span>
                    <strong>{assigned ? 'Assigned' : 'Not Assigned'}</strong>
                  </div>

                  <div>
                    <span>Assigned Vehicle</span>
                    <strong>{driver.assigned_vehicle || 'Not Assigned'}</strong>
                  </div>

                  <div>
                    <span>Assignment ID</span>
                    <strong>
                      {driver.assignment_id
                        ? `ASN-${String(driver.assignment_id).padStart(3, '0')}`
                        : 'Not Assigned'}
                    </strong>
                  </div>

                  <div>
                    <span>Trip Status</span>
                    <strong>{driver.trip_status || 'No Active Trip'}</strong>
                  </div>

                  <div>
                    <span>Account Status</span>
                    <strong>{driver.is_active ? 'Active' : 'Inactive'}</strong>
                  </div>

                  <div>
                    <span>Duty Status</span>
                    <strong>{dutyStatus}</strong>
                  </div>

                </div>
              </div>

              <div className="driver-details-section">
                <h3>Attendance Summary</h3>

                <div className="driver-metric-grid">

                  <div className="driver-metric-card">
                    <span>Total Records</span>
                    <strong>{attendance.total_records ?? 0}</strong>
                  </div>

                  <div className="driver-metric-card">
                    <span>Present Days</span>
                    <strong>{attendance.present_days ?? 0}</strong>
                  </div>

                  <div className="driver-metric-card">
                    <span>Absent Days</span>
                    <strong>{attendance.absent_days ?? 0}</strong>
                  </div>

                  <div className="driver-metric-card">
                    <span>Leave Days</span>
                    <strong>{attendance.leave_days ?? 0}</strong>
                  </div>

                  <div className="driver-metric-card">
                    <span>Attendance Percentage</span>
                    <strong>
                      {formatPercentage(attendance.attendance_percentage)}
                    </strong>
                  </div>

                </div>

                <h4>Recent Attendance Records</h4>

                {attendance.recent_records?.length > 0 ? (

                  <div className="driver-detail-table-wrapper">
                    <table className="driver-detail-table">

                      <thead>
                        <tr>
                          <th>Date</th>
                          <th>Status</th>
                          <th>Check In</th>
                          <th>Check Out</th>
                          <th>Notes</th>
                        </tr>
                      </thead>

                      <tbody>
                        {attendance.recent_records.map((record) => (
                          <tr key={record.id}>
                            <td>{formatDate(record.attendance_date)}</td>
                            <td>{record.status}</td>
                            <td>
                              {record.check_in
                                ? new Date(record.check_in).toLocaleString()
                                : '—'}
                            </td>
                            <td>
                              {record.check_out
                                ? new Date(record.check_out).toLocaleString()
                                : '—'}
                            </td>
                            <td>{record.notes || '—'}</td>
                          </tr>
                        ))}
                      </tbody>

                    </table>
                  </div>

                ) : (
                  <p className="driver-no-records">
                    No attendance records available for this driver.
                  </p>
                )}

              </div>

            </div>
          )
        })()}

      </div>
    )
  }

  // =========================================
  // ADMINISTRATOR / FLEET MANAGER VIEW
  // EXISTING DRIVER MANAGEMENT FUNCTIONALITY
  // =========================================

  return (
    <div className="drivers-page">

      <div className="drivers-header">
        <div>
          <h1>Driver Management</h1>
          <p>Register, manage and monitor your fleet drivers.</p>
        </div>

        <button
          className="driver-add-button"
          onClick={() => {
            resetForm()
            setShowForm(true)
            setError('')
            setSuccess('')
          }}
        >
          + Add Driver
        </button>
      </div>

      {error && (
        <div className="driver-alert error">{error}</div>
      )}

      {success && (
        <div className="driver-alert success">{success}</div>
      )}

      <div className="driver-stats">

        <div className="driver-stat-card">
          <span>Total Drivers</span>
          <h2>{drivers.length}</h2>
        </div>

        <div className="driver-stat-card">
          <span>Active Accounts</span>
          <h2>{activeDrivers}</h2>
        </div>

        <div className="driver-stat-card">
          <span>Inactive Accounts</span>
          <h2>{inactiveDrivers}</h2>
        </div>

        <div className="driver-stat-card">
          <span>Available</span>
          <h2>{dutyCount('Available')}</h2>
        </div>

        <div className="driver-stat-card">
          <span>Assigned</span>
          <h2>{dutyCount('Assigned')}</h2>
        </div>

        <div className="driver-stat-card">
          <span>On Duty</span>
          <h2>{dutyCount('On Duty')}</h2>
        </div>

        <div className="driver-stat-card">
          <span>Off Duty</span>
          <h2>{dutyCount('Off Duty')}</h2>
        </div>

      </div>

      <div className="driver-licence-summary">

        <div className="driver-stat-card">
          <span>Valid Licences</span>
          <h2>{licenceStatusCount('Valid')}</h2>
        </div>

        <div className="driver-stat-card">
          <span>Expiring Soon (30 Days)</span>
          <h2>{licenceStatusCount('Expiring Soon')}</h2>
        </div>

        <div className="driver-stat-card">
          <span>Expired Licences</span>
          <h2>{licenceStatusCount('Expired')}</h2>
        </div>

        <div className="driver-stat-card">
          <span>Licence Not Provided</span>
          <h2>{licenceStatusCount('Not Provided')}</h2>
        </div>

      </div>

      {showForm && (
        <div className="driver-form-card">

          <h2>
            {editingDriver ? 'Edit Driver Details' : 'Register New Driver'}
          </h2>

          <form onSubmit={editingDriver ? handleUpdate : handleRegister}>

            <div className="driver-form-grid">

              <div className="driver-field">
                <label>Full Name *</label>
                <input
                  type="text"
                  name="full_name"
                  value={form.full_name}
                  onChange={handleChange}
                  placeholder="Enter driver's full name"
                  minLength="2"
                  required
                />
              </div>

              <div className="driver-field">
                <label>Email Address *</label>
                <input
                  type="email"
                  name="email"
                  value={form.email}
                  onChange={handleChange}
                  placeholder="driver@example.com"
                  required
                />
              </div>

              {!editingDriver && (
                <div className="driver-field">
                  <label>Password *</label>
                  <input
                    type="password"
                    name="password"
                    value={form.password}
                    onChange={handleChange}
                    placeholder="Minimum 8 characters"
                    minLength="8"
                    required
                  />
                </div>
              )}

              {editingDriver && (
                <>
                  <div className="driver-field">
                    <label>Licence Number</label>
                    <input
                      type="text"
                      name="license_number"
                      value={form.license_number}
                      onChange={handleChange}
                      placeholder="Enter licence number"
                    />
                  </div>

                  <div className="driver-field">
                    <label>Licence Expiry Date</label>
                    <input
                      type="date"
                      name="license_expiry_date"
                      value={form.license_expiry_date}
                      onChange={handleChange}
                    />
                  </div>
                </>
              )}

            </div>

            {editingDriver && (
              <p className="driver-edit-note">
                Username and system role cannot be changed here.
                Licence details can be updated from this form.
              </p>
            )}

            <div className="driver-form-actions">

              <button
                type="button"
                className="driver-cancel-button"
                onClick={resetForm}
              >
                Cancel
              </button>

              <button
                type="submit"
                className="driver-save-button"
                disabled={saving}
              >
                {saving
                  ? 'Saving...'
                  : editingDriver
                    ? 'Save Changes'
                    : 'Register Driver'}
              </button>

            </div>

          </form>

        </div>
      )}

      <div className="driver-table-card">

        <div className="driver-table-heading">
          <div>
            <h2>Registered Drivers</h2>
            <p>Driver accounts, licence details, attendance and performance.</p>
          </div>

          <input
            type="search"
            className="driver-search"
            placeholder="Search drivers..."
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </div>

        {loading ? (
          <div className="driver-empty">Loading drivers...</div>
        ) : filteredDrivers.length === 0 ? (
          <div className="driver-empty">No drivers found.</div>
        ) : (

          <div className="driver-table-wrapper">

            <table className="driver-table">

              <thead>
                <tr>
                  <th>Driver ID</th>
                  <th>Driver Name</th>
                  <th>Username</th>
                  <th>Email</th>
                  <th>Licence Number</th>
                  <th>Licence Expiry</th>
                  <th>Licence Status</th>
                  <th>Assigned Vehicle</th>
                  <th>Assignment ID</th>
                  <th>Trip Status</th>
                  <th>Duty Status</th>
                  <th>Account</th>
                  <th>Details</th>
                  <th>Actions</th>
                </tr>
              </thead>

              <tbody>
                {filteredDrivers.map((driver) => {
                  const licenceStatus = getLicenceStatus(driver)

                  return (
                    <tr key={driver.id}>

                      <td>DR-{String(driver.id).padStart(3, '0')}</td>

                      <td className="driver-name">
                        {driver.full_name}
                      </td>

                      <td>{driver.username}</td>

                      <td>{driver.email}</td>

                      <td>{driver.license_number || 'Not provided'}</td>

                      <td>{formatDate(driver.license_expiry_date)}</td>

                      <td>
                        <span className={`driver-licence-status ${licenceStatus.className}`}>
                          {licenceStatus.label}
                        </span>
                      </td>

                      <td>{driver.assigned_vehicle || 'Not Assigned'}</td>

                      <td>
                        {driver.assignment_id
                          ? `ASN-${String(driver.assignment_id).padStart(3, '0')}`
                          : '—'}
                      </td>

                      <td>{driver.trip_status || 'No Active Trip'}</td>

                      <td>
                        <span className={`driver-status ${getDutyClass(driver.duty_status)}`}>
                          {driver.duty_status}
                        </span>
                      </td>

                      <td>
                        <span className={`driver-status ${driver.is_active ? 'active' : 'inactive'}`}>
                          {driver.is_active ? 'Active' : 'Inactive'}
                        </span>
                      </td>

                      <td>
                        <button
                          className="driver-details-button"
                          onClick={() => toggleDriverDetails(driver.id)}
                        >
                          {selectedDriverId === driver.id
                            ? 'Hide Details'
                            : 'View Details'}
                        </button>
                      </td>

                      <td className="driver-action-cell">

                        <button
                          className="driver-edit-button"
                          onClick={() => handleEdit(driver)}
                        >
                          Edit
                        </button>

                        {driver.is_active && (
                          <button
                            className="driver-duty-button"
                            onClick={() => handleDutyChange(driver)}
                            disabled={
                              driver.duty_status === 'On Duty' ||
                              driver.duty_status === 'Assigned'
                            }
                          >
                            {driver.is_off_duty ? 'Set Available' : 'Set Off Duty'}
                          </button>
                        )}

                        <button
                          className={
                            driver.is_active
                              ? 'driver-deactivate-button'
                              : 'driver-activate-button'
                          }
                          onClick={() => handleStatusChange(driver)}
                        >
                          {driver.is_active ? 'Deactivate' : 'Activate'}
                        </button>

                        <button
                          className="driver-delete-button"
                          onClick={() => handleDelete(driver)}
                        >
                          Delete
                        </button>

                      </td>

                    </tr>
                  )
                })}

              </tbody>

            </table>

          </div>

        )}

        <div className="driver-table-footer">
          Showing {filteredDrivers.length} of {drivers.length} drivers
        </div>

      </div>

      {selectedDriverId !== null && (() => {
        const driver = drivers.find(
          item => item.id === selectedDriverId
        )

        if (!driver) return null

        const attendance = driver.attendance || {}
        const performance = driver.performance || {}
        const licenceStatus = getLicenceStatus(driver)

        return (
          <div className="driver-details-card">

            <div className="driver-details-heading">
              <div>
                <h2>{driver.full_name} - Driver Details</h2>
                <p>
                  Driver ID: DR-{String(driver.id).padStart(3, '0')}
                </p>
              </div>

              <button
                className="driver-close-details"
                onClick={() => setSelectedDriverId(null)}
              >
                Close
              </button>
            </div>

            <div className="driver-details-section">
              <h3>Driver Information</h3>

              <div className="driver-information-grid">

                <div>
                  <span>Full Name</span>
                  <strong>{driver.full_name}</strong>
                </div>

                <div>
                  <span>Username</span>
                  <strong>{driver.username}</strong>
                </div>

                <div>
                  <span>Email</span>
                  <strong>{driver.email}</strong>
                </div>

                <div>
                  <span>Licence Number</span>
                  <strong>{driver.license_number || 'Not provided'}</strong>
                </div>

                <div>
                  <span>Licence Expiry Date</span>
                  <strong>{formatDate(driver.license_expiry_date)}</strong>
                </div>

                <div>
                  <span>Licence Status</span>
                  <strong>
                    <span className={`driver-licence-status ${licenceStatus.className}`}>
                      {licenceStatus.label}
                    </span>
                  </strong>
                </div>

                <div>
                  <span>Assigned Vehicle</span>
                  <strong>{driver.assigned_vehicle || 'Not Assigned'}</strong>
                </div>

                <div>
                  <span>Duty Status</span>
                  <strong>{driver.duty_status}</strong>
                </div>

                <div>
                  <span>Account Status</span>
                  <strong>{driver.is_active ? 'Active' : 'Inactive'}</strong>
                </div>

              </div>
            </div>

            <div className="driver-details-section">
              <h3>Attendance Summary</h3>

              <div className="driver-metric-grid">

                <div className="driver-metric-card">
                  <span>Total Records</span>
                  <strong>{attendance.total_records ?? 0}</strong>
                </div>

                <div className="driver-metric-card">
                  <span>Present Days</span>
                  <strong>{attendance.present_days ?? 0}</strong>
                </div>

                <div className="driver-metric-card">
                  <span>Absent Days</span>
                  <strong>{attendance.absent_days ?? 0}</strong>
                </div>

                <div className="driver-metric-card">
                  <span>Leave Days</span>
                  <strong>{attendance.leave_days ?? 0}</strong>
                </div>

                <div className="driver-metric-card">
                  <span>Attendance Percentage</span>
                  <strong>
                    {formatPercentage(attendance.attendance_percentage)}
                  </strong>
                </div>

              </div>

              <h4>Recent Attendance Records</h4>

              {attendance.recent_records?.length > 0 ? (

                <div className="driver-detail-table-wrapper">
                  <table className="driver-detail-table">
                    <thead>
                      <tr>
                        <th>Date</th>
                        <th>Status</th>
                        <th>Check In</th>
                        <th>Check Out</th>
                        <th>Notes</th>
                      </tr>
                    </thead>

                    <tbody>
                      {attendance.recent_records.map((record) => (
                        <tr key={record.id}>
                          <td>{formatDate(record.attendance_date)}</td>
                          <td>{record.status}</td>
                          <td>
                            {record.check_in
                              ? new Date(record.check_in).toLocaleString()
                              : '—'}
                          </td>
                          <td>
                            {record.check_out
                              ? new Date(record.check_out).toLocaleString()
                              : '—'}
                          </td>
                          <td>{record.notes || '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

              ) : (
                <p className="driver-no-records">
                  No attendance records available for this driver.
                </p>
              )}

            </div>

            <div className="driver-details-section">
              <h3>Performance Metrics</h3>

              <div className="driver-metric-grid">

                <div className="driver-metric-card">
                  <span>Total Assignments</span>
                  <strong>{performance.total_assignments ?? 0}</strong>
                </div>

                <div className="driver-metric-card">
                  <span>Completed Deliveries</span>
                  <strong>{performance.completed_deliveries ?? 0}</strong>
                </div>

                <div className="driver-metric-card">
                  <span>Active Assignments</span>
                  <strong>{performance.active_assignments ?? 0}</strong>
                </div>

                <div className="driver-metric-card">
                  <span>Cancelled Assignments</span>
                  <strong>{performance.cancelled_assignments ?? 0}</strong>
                </div>

                <div className="driver-metric-card">
                  <span>Completion Rate</span>
                  <strong>
                    {formatPercentage(performance.completion_rate)}
                  </strong>
                </div>

              </div>

              <p className="driver-performance-note">
                Completion rate is calculated using completed deliveries
                divided by total assignments.
              </p>
            </div>

          </div>
        )
      })()}

    </div>
  )
}

export default Drivers
