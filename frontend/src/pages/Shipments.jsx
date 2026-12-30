
import { useCallback, useEffect, useState } from 'react'
import ShipmentMap from '../components/ShipmentMap'
import './Shipments.css'

const API_URL = 'https://fleetflow-fleet-management-logistics.onrender.com'
const GPS_REFRESH_INTERVAL = 10000
const GPS_MAX_AGE = 5 * 60 * 1000

const SHIPMENT_STATUSES = [
  'Assigned',
  'In Transit',
  'Delayed',
  'Delivered',
  'Cancelled',
]

const getEmptyForm = () => ({
  shipment_name: '',
  description: '',
  pickup_location: '',
  delivery_location: '',
  vehicle_id: '',
  driver_id: '',
  assignment_date: new Date().toLocaleDateString('en-CA'),
  planned_departure_at: '',
  expected_arrival_at: '',
  notes: '',
})

const getArray = data => {
  if (Array.isArray(data)) return data
  if (Array.isArray(data?.shipments)) return data.shipments
  if (Array.isArray(data?.assignments)) return data.assignments
  if (Array.isArray(data?.vehicles)) return data.vehicles
  if (Array.isArray(data?.drivers)) return data.drivers
  return []
}

// A newly created shipment with an assignment is displayed as Assigned.
const getShipmentStatus = status => {
  if (!status || status === 'Created') return 'Assigned'
  return status
}

const getFallbackProgress = status => {
  const fallback = {
    Created: 10,
    Assigned: 10,
    'In Transit': 50,
    Delayed: 50,
    Delivered: 100,
    Cancelled: 0,
  }

  return fallback[status] ?? 0
}

const toRadians = degrees => (degrees * Math.PI) / 180

const distanceBetween = (lat1, lon1, lat2, lon2) => {
  const earthRadius = 6371000
  const dLat = toRadians(lat2 - lat1)
  const dLon = toRadians(lon2 - lon1)

  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRadians(lat1)) *
      Math.cos(toRadians(lat2)) *
      Math.sin(dLon / 2) ** 2

  return earthRadius * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
}

const calculateRouteProgress = (latitude, longitude, coordinates) => {
  if (!Array.isArray(coordinates) || coordinates.length < 2) {
    return null
  }

  const points = coordinates.map(([lon, lat]) => ({
    lat: Number(lat),
    lon: Number(lon),
  }))

  if (
    points.some(
      point =>
        !Number.isFinite(point.lat) ||
        !Number.isFinite(point.lon)
    )
  ) {
    return null
  }

  const segmentLengths = []
  let totalDistance = 0

  for (let i = 0; i < points.length - 1; i++) {
    const length = distanceBetween(
      points[i].lat,
      points[i].lon,
      points[i + 1].lat,
      points[i + 1].lon
    )

    segmentLengths.push(length)
    totalDistance += length
  }

  if (totalDistance <= 0) return null

  const referenceLatitude = toRadians(latitude)
  const metersPerDegreeLatitude = 111320
  const metersPerDegreeLongitude =
    111320 * Math.cos(referenceLatitude)

  let nearestDistance = Infinity
  let nearestProgressDistance = 0
  let distanceBeforeSegment = 0

  for (let i = 0; i < points.length - 1; i++) {
    const start = points[i]
    const end = points[i + 1]

    const startX =
      (start.lon - longitude) * metersPerDegreeLongitude
    const startY =
      (start.lat - latitude) * metersPerDegreeLatitude

    const endX =
      (end.lon - longitude) * metersPerDegreeLongitude
    const endY =
      (end.lat - latitude) * metersPerDegreeLatitude

    const dx = endX - startX
    const dy = endY - startY

    const segmentSquaredLength = dx * dx + dy * dy

    let fraction = 0

    if (segmentSquaredLength > 0) {
      fraction = Math.max(
        0,
        Math.min(
          1,
          -(startX * dx + startY * dy) /
            segmentSquaredLength
        )
      )
    }

    const projectedX = startX + fraction * dx
    const projectedY = startY + fraction * dy

    const distanceFromRoute = Math.sqrt(
      projectedX * projectedX + projectedY * projectedY
    )

    if (distanceFromRoute < nearestDistance) {
      nearestDistance = distanceFromRoute

      nearestProgressDistance =
        distanceBeforeSegment +
        fraction * segmentLengths[i]
    }

    distanceBeforeSegment += segmentLengths[i]
  }

  if (nearestDistance > 5000) {
    return null
  }

  return Math.max(
    0,
    Math.min(
      99,
      Math.round((nearestProgressDistance / totalDistance) * 100)
    )
  )
}

function Shipments() {
  const [shipments, setShipments] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  const [progressData, setProgressData] = useState({})

  const [selectedShipment, setSelectedShipment] = useState(null)
  const [history, setHistory] = useState([])
  const [historyLoading, setHistoryLoading] = useState(false)
  const [historyError, setHistoryError] = useState('')

  const [showShipmentForm, setShowShipmentForm] = useState(false)
  const [form, setForm] = useState(getEmptyForm())
  const [vehicles, setVehicles] = useState([])
  const [drivers, setDrivers] = useState([])
  const [formLoading, setFormLoading] = useState(false)
  const [formError, setFormError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  const [pendingAssignmentId, setPendingAssignmentId] = useState(null)
  const [pendingShipmentPayload, setPendingShipmentPayload] = useState(null)

  const [updatingShipmentId, setUpdatingShipmentId] = useState(null)

  const getToken = () => localStorage.getItem('access_token')

  const getHeaders = () => ({
    Authorization: `Bearer ${getToken()}`,
    'Content-Type': 'application/json',
  })

  const readError = async (response, fallback) => {
    const data = await response.json().catch(() => ({}))
    return data.detail || data.message || fallback
  }

  const fetchShipments = useCallback(async () => {
    try {
      setLoading(true)
      setError('')

      const token = getToken()

      if (!token) {
        throw new Error('Please log in to view shipments.')
      }

      const response = await fetch(`${API_URL}/shipments/`, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      })

      if (!response.ok) {
        throw new Error(
          await readError(response, 'Unable to load shipments.')
        )
      }

      const data = await response.json()
      const allShipments = getArray(data)

      const assignedShipments = allShipments.filter(
        shipment =>
          shipment.assignment_id !== null &&
          shipment.assignment_id !== undefined
      )

      setShipments(assignedShipments)
    } catch (err) {
      setError(err.message || 'Something went wrong.')
    } finally {
      setLoading(false)
    }
  }, [])

  const fetchDeliveryProgress = useCallback(async () => {
    const token = getToken()

    if (!token) return

    try {
      const [assignmentResponse, vehicleResponse] = await Promise.all([
        fetch(`${API_URL}/assignments/`, {
          headers: { Authorization: `Bearer ${token}` },
        }),
        fetch(`${API_URL}/vehicles/`, {
          headers: { Authorization: `Bearer ${token}` },
        }),
      ])

      if (!assignmentResponse.ok || !vehicleResponse.ok) {
        return
      }

      const assignmentData = await assignmentResponse.json()
      const vehicleData = await vehicleResponse.json()

      const assignments = getArray(assignmentData)
      const vehiclesList = getArray(vehicleData)

      const vehicleMap = new Map(
        vehiclesList.map(vehicle => [
          Number(vehicle.id),
          vehicle,
        ])
      )

      const results = {}

      await Promise.all(
        shipments.map(async shipment => {
          const status = getShipmentStatus(shipment.status)
          const fallback = getFallbackProgress(status)

          if (status === 'Delivered') {
            results[shipment.id] = {
              percentage: 100,
              reason: 'Completed',
            }
            return
          }

          if (status === 'Cancelled') {
            results[shipment.id] = {
              percentage: 0,
              reason: 'Cancelled',
            }
            return
          }

          if (status === 'Assigned') {
            results[shipment.id] = {
              percentage: fallback,
              reason: 'Estimated',
            }
            return
          }

          const assignment = assignments.find(
            item =>
              Number(item.id) === Number(shipment.assignment_id)
          )

          if (!assignment) {
            results[shipment.id] = {
              percentage: fallback,
              reason: 'Estimated',
            }
            return
          }

          const vehicle = vehicleMap.get(
            Number(assignment.vehicle_id)
          )

          if (
            !vehicle ||
            vehicle.latitude === null ||
            vehicle.latitude === undefined ||
            vehicle.longitude === null ||
            vehicle.longitude === undefined
          ) {
            results[shipment.id] = {
              percentage: fallback,
              reason: 'Estimated',
            }
            return
          }

          const latitude = Number(vehicle.latitude)
          const longitude = Number(vehicle.longitude)

          if (
            !Number.isFinite(latitude) ||
            !Number.isFinite(longitude) ||
            latitude < -90 ||
            latitude > 90 ||
            longitude < -180 ||
            longitude > 180 ||
            (latitude === -90 && longitude === -180)
          ) {
            results[shipment.id] = {
              percentage: fallback,
              reason: 'Estimated',
            }
            return
          }

          if (vehicle.gps_updated_at) {
            const gpsTime = new Date(vehicle.gps_updated_at).getTime()
            const age = Date.now() - gpsTime

            if (
              Number.isNaN(gpsTime) ||
              age < -60000 ||
              age > GPS_MAX_AGE
            ) {
              results[shipment.id] = {
                percentage: fallback,
                reason: 'Estimated',
              }
              return
            }
          } else {
            results[shipment.id] = {
              percentage: fallback,
              reason: 'Estimated',
            }
            return
          }

          try {
            const routeResponse = await fetch(
              `${API_URL}/routes/calculate`,
              {
                method: 'POST',
                headers: {
                  Authorization: `Bearer ${token}`,
                  'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                  starting_location: assignment.starting_location,
                  destination: assignment.destination,
                }),
              }
            )

            if (!routeResponse.ok) {
              results[shipment.id] = {
                percentage: fallback,
                reason: 'Estimated',
              }
              return
            }

            const routeData = await routeResponse.json()

            const coordinates =
              routeData?.route?.geometry?.coordinates

            const gpsPercentage = calculateRouteProgress(
              latitude,
              longitude,
              coordinates
            )

            results[shipment.id] = {
              percentage: gpsPercentage ?? fallback,
              reason: gpsPercentage === null ? 'Estimated' : 'GPS-based',
            }
          } catch {
            results[shipment.id] = {
              percentage: fallback,
              reason: 'Estimated',
            }
          }
        })
      )

      setProgressData(results)
    } catch (err) {
      console.error('Unable to calculate delivery progress:', err)
    }
  }, [shipments])

  useEffect(() => {
    fetchShipments()
  }, [fetchShipments])

  useEffect(() => {
    if (shipments.length === 0) return

    fetchDeliveryProgress()

    const interval = setInterval(
      fetchDeliveryProgress,
      GPS_REFRESH_INTERVAL
    )

    return () => clearInterval(interval)
  }, [shipments, fetchDeliveryProgress])

  const openShipmentForm = async () => {
    setShowShipmentForm(true)
    setForm(getEmptyForm())
    setFormError('')
    setPendingAssignmentId(null)
    setPendingShipmentPayload(null)
    setFormLoading(true)

    try {
      const token = getToken()

      if (!token) {
        throw new Error('Please log in first.')
      }

      const [vehicleResponse, driverResponse, assignmentResponse] =
        await Promise.all([
          fetch(`${API_URL}/vehicles/`, {
            headers: { Authorization: `Bearer ${token}` },
          }),
          fetch(`${API_URL}/drivers/`, {
            headers: { Authorization: `Bearer ${token}` },
          }),
          fetch(`${API_URL}/assignments/`, {
            headers: { Authorization: `Bearer ${token}` },
          }),
        ])

      if (
        !vehicleResponse.ok ||
        !driverResponse.ok ||
        !assignmentResponse.ok
      ) {
        throw new Error(
          'Unable to load vehicles, drivers, or assignments.'
        )
      }

      const vehicleData = await vehicleResponse.json()
      const driverData = await driverResponse.json()
      const assignmentData = await assignmentResponse.json()

      const allVehicles = getArray(vehicleData)
      const allDrivers = getArray(driverData)
      const allAssignments = getArray(assignmentData)

      const activeAssignments = allAssignments.filter(assignment =>
        ['Active', 'In Progress'].includes(assignment.status)
      )

      const assignedVehicleIds = activeAssignments.map(
        assignment => Number(assignment.vehicle_id)
      )

      const assignedDriverIds = activeAssignments.map(
        assignment => Number(assignment.driver_id)
      )

      setVehicles(
        allVehicles.filter(
          vehicle =>
            String(vehicle.status).toLowerCase() === 'available' &&
            !assignedVehicleIds.includes(Number(vehicle.id))
        )
      )

      setDrivers(
        allDrivers.filter(
          driver =>
            driver.is_active !== false &&
            String(driver.status || 'active').toLowerCase() === 'active' &&
            !assignedDriverIds.includes(Number(driver.id))
        )
      )
    } catch (err) {
      setFormError(err.message || 'Unable to load form data.')
    } finally {
      setFormLoading(false)
    }
  }

  const handleFormChange = event => {
    const { name, value } = event.target

    setForm(previous => ({
      ...previous,
      [name]: value,
    }))
  }

  const closeShipmentForm = () => {
    if (isSubmitting) return

    setShowShipmentForm(false)
    setForm(getEmptyForm())
    setFormError('')
  }

  const extractAssignmentId = data => {
    return (
      data?.id ??
      data?.assignment_id ??
      data?.assignment?.id ??
      data?.data?.id ??
      data?.assignment?.assignment_id ??
      null
    )
  }

  // Create assignment first, then create shipment.
  const handleCreateShipment = async event => {
    event.preventDefault()

    if (isSubmitting) return

    setFormError('')
    setSuccess('')

    try {
      if (!getToken()) {
        throw new Error('Please log in first.')
      }

      if (!form.vehicle_id || !form.driver_id) {
        throw new Error('Please select both a vehicle and a driver.')
      }

      if (
        !form.planned_departure_at ||
        !form.expected_arrival_at
      ) {
        throw new Error(
          'Please enter both planned departure and expected arrival times.'
        )
      }

      const departure = new Date(form.planned_departure_at)
      const arrival = new Date(form.expected_arrival_at)

      if (
        Number.isNaN(departure.getTime()) ||
        Number.isNaN(arrival.getTime()) ||
        arrival <= departure
      ) {
        throw new Error(
          'Expected arrival must be later than planned departure.'
        )
      }

      setIsSubmitting(true)

      let assignmentId = pendingAssignmentId
      let shipmentPayload = pendingShipmentPayload

      if (!assignmentId) {
        const assignmentPayload = {
          vehicle_id: Number(form.vehicle_id),
          driver_id: Number(form.driver_id),
          assignment_date: form.assignment_date,
          starting_location: form.pickup_location.trim(),
          destination: form.delivery_location.trim(),
          planned_departure_at: departure.toISOString(),
          expected_arrival_at: arrival.toISOString(),
          notes: form.notes.trim() || null,
        }

        const assignmentResponse = await fetch(`${API_URL}/assignments/`, {
          method: 'POST',
          headers: getHeaders(),
          body: JSON.stringify(assignmentPayload),
        })

        if (!assignmentResponse.ok) {
          throw new Error(
            await readError(
              assignmentResponse,
              'Unable to create assignment.'
            )
          )
        }

        const assignmentData = await assignmentResponse.json()
        assignmentId = extractAssignmentId(assignmentData)

        if (!assignmentId) {
          const listResponse = await fetch(`${API_URL}/assignments/`, {
            headers: getHeaders(),
          })

          if (!listResponse.ok) {
            throw new Error(
              'Assignment was created, but its ID could not be retrieved. Check the Assignments page before retrying.'
            )
          }

          const listData = await listResponse.json()
          const allAssignments = getArray(listData)

          const matchingAssignment = allAssignments
            .filter(
              item =>
                Number(item.vehicle_id) === Number(form.vehicle_id) &&
                Number(item.driver_id) === Number(form.driver_id) &&
                item.starting_location === form.pickup_location.trim() &&
                item.destination === form.delivery_location.trim() &&
                item.status === 'Active'
            )
            .sort((a, b) => Number(b.id) - Number(a.id))[0]

          assignmentId = matchingAssignment?.id ?? null
        }

        if (!assignmentId) {
          throw new Error(
            'Assignment was created, but its ID was not returned. Please check the Assignments page.'
          )
        }

        assignmentId = Number(assignmentId)
        setPendingAssignmentId(assignmentId)

        shipmentPayload = {
          shipment_name: form.shipment_name.trim(),
          description: form.description.trim() || null,
          pickup_location: form.pickup_location.trim(),
          delivery_location: form.delivery_location.trim(),
          assignment_id: assignmentId,
          status: 'Assigned',
        }

        setPendingShipmentPayload(shipmentPayload)
      }

      const shipmentResponse = await fetch(`${API_URL}/shipments/`, {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify(shipmentPayload),
      })

      if (!shipmentResponse.ok) {
        throw new Error(
          `Assignment ${assignmentId} was created, but shipment creation failed: ${
            await readError(shipmentResponse, 'Please try again.')
          }`
        )
      }

      const shipmentData = await shipmentResponse.json()
      const createdShipment = shipmentData.shipment || shipmentData

      setSuccess(
        `Shipment created successfully! Tracking Number: ${
          createdShipment.tracking_number || 'Generated'
        }`
      )

      setPendingAssignmentId(null)
      setPendingShipmentPayload(null)
      setForm(getEmptyForm())
      setShowShipmentForm(false)

      await fetchShipments()
    } catch (err) {
      setFormError(err.message || 'Unable to create shipment.')
    } finally {
      setIsSubmitting(false)
    }
  }

  const fetchShipmentHistory = async shipment => {
    try {
      setSelectedShipment(shipment)
      setHistory([])
      setHistoryError('')
      setHistoryLoading(true)

      const token = getToken()

      if (!token) {
        throw new Error('Please log in first.')
      }

      const response = await fetch(
        `${API_URL}/shipments/${shipment.id}/history`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      )

      if (!response.ok) {
        throw new Error(
          await readError(response, 'Unable to load shipment history.')
        )
      }

      const data = await response.json()
      setHistory(Array.isArray(data.history) ? data.history : [])
    } catch (err) {
      setHistoryError(err.message || 'Unable to load history.')
    } finally {
      setHistoryLoading(false)
    }
  }

  // Update shipment status using the existing backend endpoint.
  const handleStatusUpdate = async (shipment, newStatus) => {
    if (updatingShipmentId !== null) return

    const currentStatus = getShipmentStatus(shipment.status)

    if (newStatus === currentStatus) return

    if (newStatus === 'Delivered') {
      const confirmed = window.confirm(
        'Are you sure you want to mark this shipment as Delivered?'
      )

      if (!confirmed) return
    }

    if (newStatus === 'Cancelled') {
      const confirmed = window.confirm(
        'Are you sure you want to cancel this shipment?'
      )

      if (!confirmed) return
    }

    try {
      setUpdatingShipmentId(shipment.id)
      setError('')
      setSuccess('')

      const response = await fetch(
        `${API_URL}/shipments/${shipment.id}/status?new_status=${encodeURIComponent(newStatus)}`,
        {
          method: 'PATCH',
          headers: getHeaders(),
        }
      )

      if (!response.ok) {
        throw new Error(
          await readError(response, 'Unable to update shipment status.')
        )
      }

      setSuccess(
        `Shipment ${shipment.tracking_number} updated to ${newStatus}.`
      )

      await fetchShipments()

      if (selectedShipment?.id === shipment.id) {
        await fetchShipmentHistory({
          ...shipment,
          status: newStatus,
        })
      }
    } catch (err) {
      setError(err.message || 'Unable to update shipment status.')
    } finally {
      setUpdatingShipmentId(null)
    }
  }

  // Dropdown containing all five status options.
  const renderStatusActions = shipment => {
    const currentStatus = getShipmentStatus(shipment.status)
    const isUpdating = updatingShipmentId === shipment.id

    return (
      <div className="shipment-status-actions">
        <select
          className={`shipment-status-select ${statusClass(currentStatus)}`}
          value={currentStatus}
          onChange={event =>
            handleStatusUpdate(shipment, event.target.value)
          }
          disabled={isUpdating || updatingShipmentId !== null}
          aria-label={`Change status for shipment ${shipment.tracking_number}`}
        >
          {SHIPMENT_STATUSES.map(status => (
            <option key={status} value={status}>
              {status}
            </option>
          ))}
        </select>

        {isUpdating && (
          <span className="shipment-updating">
            Updating...
          </span>
        )}
      </div>
    )
  }

  const statusClass = status =>
    (status || 'unknown').toLowerCase().replace(/\s+/g, '-')

  const formatDate = date => {
    if (!date) return 'Not available'

    const formattedDate = new Date(date)

    if (Number.isNaN(formattedDate.getTime())) {
      return 'Invalid date'
    }

    return formattedDate.toLocaleString()
  }

  const renderProgress = shipment => {
    const status = getShipmentStatus(shipment.status)
    const progress = progressData[shipment.id]

    const percentage =
      progress?.percentage ?? getFallbackProgress(status)

    const progressLabel =
      status === 'Delivered'
        ? 'Completed'
        : progress?.reason === 'GPS-based'
          ? 'GPS-based'
          : 'Estimated'

    return (
      <div className="shipment-progress">
        <div className="shipment-progress-label">
          <strong>{percentage}%</strong>
          <span>{progressLabel}</span>
        </div>

        <div
          className="shipment-progress-track"
          role="progressbar"
          aria-valuenow={percentage}
          aria-valuemin="0"
          aria-valuemax="100"
          aria-label={`Delivery progress ${percentage}%`}
        >
          <div
            className={`shipment-progress-fill ${
              percentage === 100 ? 'completed' : ''
            }`}
            style={{ width: `${percentage}%` }}
          />
        </div>
      </div>
    )
  }

  return (
    <div className="shipments-page">

      <section className="shipment-summary">
        <div>
          <p>Total Assigned Shipments</p>
          <h2>{loading ? '...' : shipments.length}</h2>
        </div>

        <div>
          <p>In Transit</p>
          <h2>
            {loading
              ? '...'
              : shipments.filter(
                  s => getShipmentStatus(s.status) === 'In Transit'
                ).length}
          </h2>
        </div>

        <div>
          <p>Delayed</p>
          <h2>
            {loading
              ? '...'
              : shipments.filter(
                  s => getShipmentStatus(s.status) === 'Delayed'
                ).length}
          </h2>
        </div>

        <div>
          <p>Delivered</p>
          <h2>
            {loading
              ? '...'
              : shipments.filter(
                  s => getShipmentStatus(s.status) === 'Delivered'
                ).length}
          </h2>
        </div>
      </section>

      <section className="shipments-table-section">
        <div className="shipments-heading">
          <div>
            <h2>Shipment Tracking</h2>
            <p>
              Monitor assigned shipments and update their delivery status.
            </p>
          </div>

          <div className="shipment-heading-actions">
            <button
              type="button"
              className="add-shipment-button"
              onClick={openShipmentForm}
            >
              + Add New Shipment
            </button>

            <button
              type="button"
              onClick={fetchShipments}
              disabled={loading}
            >
              {loading ? 'Refreshing...' : '↻ Refresh'}
            </button>
          </div>
        </div>

        {error && <p className="shipment-error">{error}</p>}
        {success && <p className="shipment-success">{success}</p>}

        <div className="table-container">
          <table>
            <thead>
              <tr>
                <th>Tracking Number</th>
                <th>Shipment</th>
                <th>Pickup</th>
                <th>Delivery</th>
                <th>Status</th>
                <th>Delivery Progress</th>
                <th>Assignment ID</th>
                <th>Status Actions</th>
                <th>History</th>
              </tr>
            </thead>

            <tbody>
              {loading ? (
                <tr>
                  <td colSpan="9" className="no-data">
                    Loading shipments...
                  </td>
                </tr>
              ) : shipments.length > 0 ? (
                shipments.map(shipment => {
                  const displayedStatus = getShipmentStatus(shipment.status)

                  return (
                    <tr key={shipment.id}>
                      <td>
                        <strong>{shipment.tracking_number}</strong>
                      </td>

                      <td>{shipment.shipment_name}</td>
                      <td>{shipment.pickup_location}</td>
                      <td>{shipment.delivery_location}</td>

                      <td>
                        <span className={`status ${statusClass(displayedStatus)}`}>
                          {displayedStatus}
                        </span>
                      </td>

                      <td>{renderProgress(shipment)}</td>

                      <td>{shipment.assignment_id}</td>

                      <td>{renderStatusActions(shipment)}</td>

                      <td>
                        <button
                          type="button"
                          className="history-button"
                          onClick={() => fetchShipmentHistory(shipment)}
                        >
                          View History
                        </button>
                      </td>
                    </tr>
                  )
                })
              ) : !error ? (
                <tr>
                  <td colSpan="9" className="no-data">
                    No assigned shipments available.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </section>

      {showShipmentForm && (
        <div className="shipment-modal-overlay">
          <div className="shipment-modal">
            <div className="shipment-modal-header">
              <div>
                <h2>Add New Shipment</h2>
                <p>
                  Enter shipment details, vehicle, driver, and schedule.
                </p>
              </div>

              <button
                type="button"
                className="shipment-modal-close"
                onClick={closeShipmentForm}
                disabled={isSubmitting}
              >
                ×
              </button>
            </div>

            {formLoading ? (
              <p className="no-data">
                Loading available vehicles and drivers...
              </p>
            ) : (
              <form
                className="shipment-form"
                onSubmit={handleCreateShipment}
              >
                {formError && (
                  <p className="shipment-error">{formError}</p>
                )}

                {pendingAssignmentId && (
                  <p className="shipment-success">
                    Assignment {pendingAssignmentId} has been created.
                    Retrying will only create the shipment, not another
                    assignment.
                  </p>
                )}

                <div className="shipment-form-group">
                  <label htmlFor="shipment_name">
                    Shipment Name *
                  </label>
                  <input
                    id="shipment_name"
                    name="shipment_name"
                    type="text"
                    value={form.shipment_name}
                    onChange={handleFormChange}
                    placeholder="Enter shipment name"
                    required
                    disabled={isSubmitting || !!pendingAssignmentId}
                  />
                </div>

                <div className="shipment-form-group">
                  <label htmlFor="description">Description</label>
                  <textarea
                    id="description"
                    name="description"
                    value={form.description}
                    onChange={handleFormChange}
                    placeholder="Enter shipment description"
                    rows="3"
                    disabled={isSubmitting || !!pendingAssignmentId}
                  />
                </div>

                <div className="shipment-form-row">
                  <div className="shipment-form-group">
                    <label htmlFor="pickup_location">
                      Pickup Location *
                    </label>
                    <input
                      id="pickup_location"
                      name="pickup_location"
                      type="text"
                      value={form.pickup_location}
                      onChange={handleFormChange}
                      placeholder="Enter pickup location"
                      required
                      disabled={isSubmitting || !!pendingAssignmentId}
                    />
                  </div>

                  <div className="shipment-form-group">
                    <label htmlFor="delivery_location">
                      Delivery Location *
                    </label>
                    <input
                      id="delivery_location"
                      name="delivery_location"
                      type="text"
                      value={form.delivery_location}
                      onChange={handleFormChange}
                      placeholder="Enter delivery location"
                      required
                      disabled={isSubmitting || !!pendingAssignmentId}
                    />
                  </div>
                </div>

                <div className="shipment-form-row">
                  <div className="shipment-form-group">
                    <label htmlFor="vehicle_id">
                      Select Vehicle *
                    </label>
                    <select
                      id="vehicle_id"
                      name="vehicle_id"
                      value={form.vehicle_id}
                      onChange={handleFormChange}
                      required
                      disabled={isSubmitting || !!pendingAssignmentId}
                    >
                      <option value="">Choose a vehicle</option>

                      {vehicles.map(vehicle => (
                        <option key={vehicle.id} value={vehicle.id}>
                          {vehicle.registration_number ||
                            vehicle.vehicle_number ||
                            `Vehicle ${vehicle.id}`}
                        </option>
                      ))}
                    </select>

                    {vehicles.length === 0 && (
                      <small>No available vehicles found.</small>
                    )}
                  </div>

                  <div className="shipment-form-group">
                    <label htmlFor="driver_id">
                      Select Driver *
                    </label>
                    <select
                      id="driver_id"
                      name="driver_id"
                      value={form.driver_id}
                      onChange={handleFormChange}
                      required
                      disabled={isSubmitting || !!pendingAssignmentId}
                    >
                      <option value="">Choose a driver</option>

                      {drivers.map(driver => (
                        <option key={driver.id} value={driver.id}>
                          {driver.name ||
                            driver.full_name ||
                            `Driver ${driver.id}`}
                        </option>
                      ))}
                    </select>

                    {drivers.length === 0 && (
                      <small>No available drivers found.</small>
                    )}
                  </div>
                </div>

                <div className="shipment-form-row">
                  <div className="shipment-form-group">
                    <label htmlFor="assignment_date">
                      Assignment Date *
                    </label>
                    <input
                      id="assignment_date"
                      name="assignment_date"
                      type="date"
                      value={form.assignment_date}
                      onChange={handleFormChange}
                      required
                      disabled={isSubmitting || !!pendingAssignmentId}
                    />
                  </div>

                  <div className="shipment-form-group">
                    <label htmlFor="notes">Assignment Notes</label>
                    <input
                      id="notes"
                      name="notes"
                      type="text"
                      value={form.notes}
                      onChange={handleFormChange}
                      placeholder="Optional notes"
                      disabled={isSubmitting || !!pendingAssignmentId}
                    />
                  </div>
                </div>

                <div className="shipment-form-row">
                  <div className="shipment-form-group">
                    <label htmlFor="planned_departure_at">
                      Planned Departure Date & Time *
                    </label>
                    <input
                      id="planned_departure_at"
                      name="planned_departure_at"
                      type="datetime-local"
                      value={form.planned_departure_at}
                      onChange={handleFormChange}
                      required
                      disabled={isSubmitting || !!pendingAssignmentId}
                    />
                  </div>

                  <div className="shipment-form-group">
                    <label htmlFor="expected_arrival_at">
                      Expected Arrival Date & Time *
                    </label>
                    <input
                      id="expected_arrival_at"
                      name="expected_arrival_at"
                      type="datetime-local"
                      value={form.expected_arrival_at}
                      onChange={handleFormChange}
                      required
                      disabled={isSubmitting || !!pendingAssignmentId}
                    />
                  </div>
                </div>

                <div className="shipment-form-actions">
                  <button
                    type="button"
                    onClick={closeShipmentForm}
                    disabled={isSubmitting}
                  >
                    Cancel
                  </button>

                  <button
                    type="submit"
                    disabled={
                      isSubmitting ||
                      (vehicles.length === 0 && !pendingAssignmentId) ||
                      (drivers.length === 0 && !pendingAssignmentId)
                    }
                  >
                    {isSubmitting
                      ? 'Creating Shipment...'
                      : 'Create Shipment'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {selectedShipment && (
        <section className="shipment-history-section">
          <div className="shipment-history-heading">
            <div>
              <h2>Shipment Status History</h2>
              <p>
                Tracking Number:{' '}
                <strong>{selectedShipment.tracking_number}</strong>
              </p>
            </div>

            <button
              type="button"
              onClick={() => {
                setSelectedShipment(null)
                setHistory([])
                setHistoryError('')
              }}
            >
              Close History
            </button>
          </div>

          {historyLoading ? (
            <p>Loading shipment history...</p>
          ) : historyError ? (
            <p className="shipment-error">{historyError}</p>
          ) : history.length > 0 ? (
            <div className="shipment-history-list">
              {history.map(item => (
                <div className="shipment-history-item" key={item.id}>
                  <h3>
                    {item.previous_status || 'Initial'} → {item.new_status}
                  </h3>

                  <p>Updated at: {formatDate(item.updated_at)}</p>
                  <p>
                    Updated by User ID: {item.updated_by ?? 'Not available'}
                  </p>

                  {item.remarks && <p>Remarks: {item.remarks}</p>}
                </div>
              ))}
            </div>
          ) : (
            <p>
              No status history is available for this shipment yet.
            </p>
          )}
        </section>
      )}

      <section className="shipment-map-section">
        <h2>Shipment Route Map</h2>
        <p>
          View planned routes and available vehicle GPS positions.
        </p>
        <ShipmentMap />
      </section>
    </div>
  )
}

export default Shipments
