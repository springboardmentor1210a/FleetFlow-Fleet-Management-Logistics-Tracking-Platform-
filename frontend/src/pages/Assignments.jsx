
import { useEffect, useState } from 'react'
import './Assignments.css'

const API_URL = 'https://fleetflow-fleet-management-logistics.onrender.com'

const getEmptyForm = () => ({
  vehicle_id: '',
  driver_id: '',
  assignment_date: new Date().toLocaleDateString('en-CA'),
  starting_location: '',
  destination: '',
  planned_departure_at: '',
  expected_arrival_at: '',
  notes: ''
})

const normalizeStatus = status =>
  String(status || '').trim().toLowerCase().replaceAll('_', '-')

const isActive = status =>
  ['active', 'in progress', 'in-progress', 'in-transit', 'in transit'].includes(
    normalizeStatus(status)
  )

const isAssigned = status =>
  ['assigned', 'pending'].includes(normalizeStatus(status))

const isCompleted = status =>
  ['completed', 'delivered'].includes(normalizeStatus(status))

const isCancelled = status =>
  normalizeStatus(status) === 'cancelled'

const toLocalDateTime = value => {
  if (!value) return ''

  const date = new Date(value)
  const offset = date.getTimezoneOffset() * 60000

  return new Date(date.getTime() - offset)
    .toISOString()
    .slice(0, 16)
}

const normalizeRole = role =>
  String(role?.value || role || '').trim().toLowerCase()

function Assignments() {
  const [assignments, setAssignments] = useState([])
  const [vehicles, setVehicles] = useState([])
  const [drivers, setDrivers] = useState([])

  const [currentUser, setCurrentUser] = useState(null)
  const [isDriver, setIsDriver] = useState(false)

  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [updatingAssignment, setUpdatingAssignment] = useState(null)

  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  const [showForm, setShowForm] = useState(false)
  const [editingAssignment, setEditingAssignment] = useState(null)

  const [search, setSearch] = useState('')
  const [form, setForm] = useState(getEmptyForm)

  const getHeaders = () => ({
    'Content-Type': 'application/json',
    Authorization: `Bearer ${localStorage.getItem('access_token')}`
  })

  const loadData = async () => {
    try {
      setLoading(true)
      setError('')

      const token = localStorage.getItem('access_token')

      if (!token) {
        throw new Error('Please log in again to view assignments.')
      }

      const userResponse = await fetch(`${API_URL}/auth/me`, {
        headers: getHeaders()
      })

      const userData = await userResponse.json()

      if (!userResponse.ok) {
        throw new Error(
          userData.detail || 'Unable to identify the logged-in user.'
        )
      }

      const role = normalizeRole(userData.role)
      const driverMode = role === 'driver'

      setCurrentUser(userData)
      setIsDriver(driverMode)

      const assignmentResponse = await fetch(
        `${API_URL}/assignments/`,
        { headers: getHeaders() }
      )

      const assignmentData = await assignmentResponse.json()

      if (!assignmentResponse.ok) {
        throw new Error(
          assignmentData.detail || 'Unable to load assignments.'
        )
      }

      const assignmentList = Array.isArray(assignmentData)
        ? assignmentData
        : assignmentData.assignments || []

      setAssignments(assignmentList)

      if (driverMode) {
        setVehicles([])
        setDrivers([])
      } else {
        const [vehicleResponse, driverResponse] = await Promise.all([
          fetch(`${API_URL}/vehicles/`, {
            headers: getHeaders()
          }),
          fetch(`${API_URL}/drivers/`, {
            headers: getHeaders()
          })
        ])

        const vehicleData = await vehicleResponse.json()
        const driverData = await driverResponse.json()

        if (!vehicleResponse.ok) {
          throw new Error(
            vehicleData.detail || 'Unable to load vehicles.'
          )
        }

        if (!driverResponse.ok) {
          throw new Error(
            driverData.detail || 'Unable to load drivers.'
          )
        }

        setVehicles(
          Array.isArray(vehicleData)
            ? vehicleData
            : vehicleData.vehicles || []
        )

        setDrivers(
          Array.isArray(driverData)
            ? driverData
            : driverData.drivers || []
        )
      }

    } catch (err) {
      setError(err.message || 'Unable to connect to the server.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadData()
  }, [])

  const activeAssignments = assignments.filter(
    item => isActive(item.status)
  ).length

  const completedAssignments = assignments.filter(
    item => isCompleted(item.status)
  ).length

  const cancelledAssignments = assignments.filter(
    item => isCancelled(item.status)
  ).length

  const assignedAssignments = assignments.filter(
    item => isAssigned(item.status)
  ).length

  const availableVehicles = vehicles.filter(
    vehicle => String(vehicle.status || '').toLowerCase() === 'available'
  ).length

  const resetForm = () => {
    setForm(getEmptyForm())
    setEditingAssignment(null)
    setShowForm(false)
  }

  const handleChange = event => {
    const { name, value } = event.target

    setForm(previous => ({
      ...previous,
      [name]: value
    }))
  }

  const handleNewAssignment = () => {
    setForm(getEmptyForm())
    setEditingAssignment(null)
    setShowForm(true)
    setError('')
    setSuccess('')
  }

  const handleEdit = assignment => {
    setEditingAssignment(assignment)

    setForm({
      vehicle_id: String(assignment.vehicle_id),
      driver_id: String(assignment.driver_id),
      assignment_date: String(assignment.assignment_date).slice(0, 10),
      starting_location: assignment.starting_location || '',
      destination: assignment.destination || '',
      planned_departure_at: toLocalDateTime(assignment.planned_departure_at),
      expected_arrival_at: toLocalDateTime(assignment.expected_arrival_at),
      notes: assignment.notes || ''
    })

    setShowForm(true)
    setError('')
    setSuccess('')
  }

  const handleSubmit = async event => {
    event.preventDefault()

    if (isDriver) return

    if (!form.vehicle_id || !form.driver_id) {
      setError('Please select both a vehicle and a driver.')
      return
    }

    if (
      Boolean(form.planned_departure_at) !==
      Boolean(form.expected_arrival_at)
    ) {
      setError('Please enter both planned departure and expected arrival times.')
      return
    }

    if (
      form.planned_departure_at &&
      new Date(form.expected_arrival_at) <=
      new Date(form.planned_departure_at)
    ) {
      setError('Expected arrival must be later than planned departure.')
      return
    }

    try {
      setSaving(true)
      setError('')
      setSuccess('')

      const payload = {
        vehicle_id: Number(form.vehicle_id),
        driver_id: Number(form.driver_id),
        assignment_date: form.assignment_date,
        starting_location: form.starting_location.trim(),
        destination: form.destination.trim(),
        planned_departure_at: form.planned_departure_at
          ? new Date(form.planned_departure_at).toISOString()
          : null,
        expected_arrival_at: form.expected_arrival_at
          ? new Date(form.expected_arrival_at).toISOString()
          : null,
        notes: form.notes.trim() || null
      }

      const isEditing = Boolean(editingAssignment)

      const response = await fetch(
        isEditing
          ? `${API_URL}/assignments/${editingAssignment.id}`
          : `${API_URL}/assignments/`,
        {
          method: isEditing ? 'PUT' : 'POST',
          headers: getHeaders(),
          body: JSON.stringify(payload)
        }
      )

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.detail || 'Unable to save assignment.')
      }

      setSuccess(data.message || 'Trip scheduled successfully.')
      resetForm()
      await loadData()

    } catch (err) {
      setError(err.message)
    } finally {
      setSaving(false)
    }
  }

  // Existing management actions for non-Driver roles.
  const handleAction = async (assignment, action) => {
    if (isDriver) return

    const confirmed = window.confirm(
      `Are you sure you want to ${action} this assignment?`
    )

    if (!confirmed) return

    try {
      setError('')
      setSuccess('')

      const response = await fetch(
        `${API_URL}/assignments/${assignment.id}/${action}`,
        {
          method: 'PATCH',
          headers: getHeaders()
        }
      )

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.detail || 'Unable to update assignment.')
      }

      setSuccess(data.message || 'Assignment updated successfully.')
      await loadData()

    } catch (err) {
      setError(err.message)
    }
  }

  // Driver can update only the progress of their assigned trip.
  const handleDriverStatusUpdate = async (assignment, action) => {
    if (!isDriver || updatingAssignment !== null) return

    const actionLabel =
      action === 'in-transit' ? 'start this trip' : 'mark this trip as delivered'

    const confirmed = window.confirm(
      `Are you sure you want to ${actionLabel}?`
    )

    if (!confirmed) return

    try {
      setUpdatingAssignment(assignment.id)
      setError('')
      setSuccess('')

      const response = await fetch(
        `${API_URL}/assignments/${assignment.id}/${action}`,
        {
          method: 'PATCH',
          headers: getHeaders()
        }
      )

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.detail || 'Unable to update trip status.')
      }

      setSuccess(
        data.message ||
        (action === 'in-transit'
          ? 'Trip started successfully.'
          : 'Trip marked as delivered successfully.')
      )

      await loadData()

    } catch (err) {
      setError(err.message || 'Unable to update trip status.')
    } finally {
      setUpdatingAssignment(null)
    }
  }

  const availableVehicleOptions = vehicles.filter(vehicle => {
    const status = String(vehicle.status || '').toLowerCase()

    return (
      status === 'available' ||
      status === 'assigned' ||
      (
        editingAssignment &&
        Number(vehicle.id) === Number(editingAssignment.vehicle_id)
      )
    )
  })

  const availableDriverOptions = drivers.filter(driver =>
    driver.is_active !== false ||
    (
      editingAssignment &&
      Number(driver.id) === Number(editingAssignment.driver_id)
    )
  )

  const filteredAssignments = assignments.filter(item => {
    const value = search.toLowerCase()

    return (
      String(item.id).includes(value) ||
      item.vehicle_number?.toLowerCase().includes(value) ||
      item.driver_name?.toLowerCase().includes(value) ||
      item.destination?.toLowerCase().includes(value) ||
      item.starting_location?.toLowerCase().includes(value) ||
      item.status?.toLowerCase().includes(value)
    )
  })

  return (
    <div className="assignments-page">

      <div className="assignments-header">
        <div>
          <h1>
            {isDriver ? 'My Assignments' : 'Assignment Management'}
          </h1>

          <p>
            {isDriver
              ? 'View your assigned trips, vehicle details and trip schedules.'
              : 'Assign drivers to vehicles and manage fleet operations.'}
          </p>
        </div>

        {!isDriver && (
          <button
            type="button"
            className="assignment-add-button"
            onClick={handleNewAssignment}
          >
            + New Assignment
          </button>
        )}
      </div>

      {error && (
        <div className="assignment-alert error">
          {error}
        </div>
      )}

      {success && (
        <div className="assignment-alert success">
          {success}
        </div>
      )}

      {isDriver ? (
        <div className="assignment-stats">

          <div className="assignment-stat-card">
            <span>My Total Assignments</span>
            <h2>{assignments.length}</h2>
          </div>

          <div className="assignment-stat-card">
            <span>Ongoing Trips</span>
            <h2>{activeAssignments}</h2>
          </div>

          <div className="assignment-stat-card">
            <span>Completed Trips</span>
            <h2>{completedAssignments}</h2>
          </div>

          <div className="assignment-stat-card">
            <span>Pending / Assigned</span>
            <h2>{assignedAssignments}</h2>
          </div>

          <div className="assignment-stat-card">
            <span>Cancelled Trips</span>
            <h2>{cancelledAssignments}</h2>
          </div>

        </div>
      ) : (
        <div className="assignment-stats">

          <div className="assignment-stat-card">
            <span>Total Assignments</span>
            <h2>{assignments.length}</h2>
          </div>

          <div className="assignment-stat-card">
            <span>Active Assignments</span>
            <h2>{activeAssignments}</h2>
          </div>

          <div className="assignment-stat-card">
            <span>Completed Assignments</span>
            <h2>{completedAssignments}</h2>
          </div>

          <div className="assignment-stat-card">
            <span>Available Vehicles</span>
            <h2>{availableVehicles}</h2>
          </div>

        </div>
      )}

      {!isDriver && showForm && (
        <div className="assignment-form-card">

          <h2>
            {editingAssignment
              ? 'Edit Assignment'
              : 'Schedule New Trip'}
          </h2>

          <form onSubmit={handleSubmit}>

            <div className="assignment-form-grid">

              <div className="assignment-field">
                <label>Select Vehicle *</label>

                <select
                  name="vehicle_id"
                  value={form.vehicle_id}
                  onChange={handleChange}
                  required
                >
                  <option value="">Choose a vehicle</option>

                  {availableVehicleOptions.map(vehicle => (
                    <option key={vehicle.id} value={vehicle.id}>
                      {vehicle.registration_number} - {vehicle.vehicle_type}
                    </option>
                  ))}
                </select>
              </div>

              <div className="assignment-field">
                <label>Select Driver *</label>

                <select
                  name="driver_id"
                  value={form.driver_id}
                  onChange={handleChange}
                  required
                >
                  <option value="">Choose a driver</option>

                  {availableDriverOptions.map(driver => (
                    <option key={driver.id} value={driver.id}>
                      {driver.full_name} ({driver.username})
                    </option>
                  ))}
                </select>
              </div>

              <div className="assignment-field">
                <label>Assignment Date *</label>

                <input
                  type="date"
                  name="assignment_date"
                  value={form.assignment_date}
                  onChange={handleChange}
                  required
                />
              </div>

              <div className="assignment-field">
                <label>Starting Location *</label>

                <input
                  type="text"
                  name="starting_location"
                  value={form.starting_location}
                  onChange={handleChange}
                  placeholder="Enter starting location"
                  required
                />
              </div>

              <div className="assignment-field">
                <label>Destination *</label>

                <input
                  type="text"
                  name="destination"
                  value={form.destination}
                  onChange={handleChange}
                  placeholder="Enter destination"
                  required
                />
              </div>

              <div className="assignment-field">
                <label>Planned Departure</label>

                <input
                  type="datetime-local"
                  name="planned_departure_at"
                  value={form.planned_departure_at}
                  onChange={handleChange}
                />
              </div>

              <div className="assignment-field">
                <label>Expected Arrival</label>

                <input
                  type="datetime-local"
                  name="expected_arrival_at"
                  value={form.expected_arrival_at}
                  onChange={handleChange}
                />
              </div>

              <div className="assignment-field">
                <label>Notes</label>

                <input
                  type="text"
                  name="notes"
                  value={form.notes}
                  onChange={handleChange}
                  placeholder="Optional notes"
                />
              </div>

            </div>

            <div className="assignment-form-actions">

              <button
                type="button"
                className="assignment-cancel-button"
                onClick={resetForm}
              >
                Close
              </button>

              <button
                type="submit"
                className="assignment-save-button"
                disabled={saving}
              >
                {saving
                  ? 'Saving...'
                  : editingAssignment
                    ? 'Save Changes'
                    : 'Schedule Trip'}
              </button>

            </div>

          </form>

        </div>
      )}

      <div className="assignment-table-card">

        <div className="assignment-table-heading">

          <div>
            <h2>
              {isDriver
                ? 'My Assigned Trips'
                : 'Vehicle Assignments & Scheduled Trips'}
            </h2>

            <p>
              {isDriver
                ? 'Only trips assigned to your account are displayed.'
                : 'All driver and vehicle assignment records.'}
            </p>
          </div>

          <input
            type="search"
            className="assignment-search"
            placeholder="Search assignments..."
            value={search}
            onChange={event => setSearch(event.target.value)}
          />

        </div>

        {loading ? (
          <div className="assignment-empty">
            Loading assignments...
          </div>
        ) : filteredAssignments.length === 0 ? (
          <div className="assignment-empty">
            {isDriver
              ? 'You do not have any assignments yet.'
              : 'No assignments found.'}
          </div>
        ) : (

          <div className="assignment-table-wrapper">

            <table className="assignment-table">

              <thead>
                <tr>
                  <th>Assignment ID</th>
                  <th>Vehicle</th>

                  {!isDriver && <th>Driver</th>}

                  <th>Starting Location</th>
                  <th>Destination</th>
                  <th>Date</th>
                  <th>Departure</th>
                  <th>Expected Arrival</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>

              <tbody>

                {filteredAssignments.map(item => (

                  <tr key={item.id}>

                    <td>
                      AS-{String(item.id).padStart(3, '0')}
                    </td>

                    <td>{item.vehicle_number || 'Not available'}</td>

                    {!isDriver && (
                      <td>{item.driver_name || 'Unknown'}</td>
                    )}

                    <td>{item.starting_location || 'Not specified'}</td>

                    <td>{item.destination || 'Not specified'}</td>

                    <td>{item.assignment_date || 'Not specified'}</td>

                    <td>
                      {item.planned_departure_at
                        ? new Date(item.planned_departure_at).toLocaleString()
                        : 'Not scheduled'}
                    </td>

                    <td>
                      {item.expected_arrival_at
                        ? new Date(item.expected_arrival_at).toLocaleString()
                        : 'Not scheduled'}
                    </td>

                    <td>
                      <span className={
                        `assignment-status ${normalizeStatus(item.status).replaceAll(' ', '-')}`
                      }>
                        {item.status || 'Unknown'}
                      </span>
                    </td>

                    <td className="assignment-action-cell">

                      {isDriver ? (
                        <>
                          {isAssigned(item.status) && (
                            <button
                              type="button"
                              className="assignment-transit-button"
                              disabled={updatingAssignment === item.id}
                              onClick={() =>
                                handleDriverStatusUpdate(item, 'in-transit')
                              }
                            >
                              {updatingAssignment === item.id
                                ? 'Updating...'
                                : 'Start Trip'}
                            </button>
                          )}

                          {isActive(item.status) && (
                            <button
                              type="button"
                              className="assignment-complete-button"
                              disabled={updatingAssignment === item.id}
                              onClick={() =>
                                handleDriverStatusUpdate(item, 'delivered')
                              }
                            >
                              {updatingAssignment === item.id
                                ? 'Updating...'
                                : 'Mark Delivered'}
                            </button>
                          )}

                          {(isCompleted(item.status) || isCancelled(item.status)) && (
                            <span className="assignment-closed-label">
                              Closed
                            </span>
                          )}
                        </>
                      ) : (
                        <>
                          {isActive(item.status) && (
                            <>
                              <button
                                type="button"
                                className="assignment-edit-button"
                                onClick={() => handleEdit(item)}
                              >
                                Edit
                              </button>

                              {normalizeStatus(item.status) === 'active' && (
                                <button
                                  type="button"
                                  className="assignment-transit-button"
                                  onClick={() => handleAction(item, 'in-transit')}
                                >
                                  In Transit
                                </button>
                              )}

                              <button
                                type="button"
                                className="assignment-complete-button"
                                onClick={() => handleAction(item, 'complete')}
                              >
                                Complete
                              </button>

                              <button
                                type="button"
                                className="assignment-delete-button"
                                onClick={() => handleAction(item, 'cancel')}
                              >
                                Cancel
                              </button>
                            </>
                          )}

                          {!isActive(item.status) && (
                            <span className="assignment-closed-label">
                              Closed
                            </span>
                          )}
                        </>
                      )}

                    </td>

                  </tr>

                ))}

              </tbody>

            </table>

          </div>

        )}

        <div className="assignment-table-footer">
          Showing {filteredAssignments.length} of {assignments.length} assignments
        </div>

      </div>

    </div>
  )
}

export default Assignments
