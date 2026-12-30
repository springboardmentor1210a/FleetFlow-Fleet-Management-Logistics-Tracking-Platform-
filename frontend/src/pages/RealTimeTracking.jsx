import { useEffect, useRef, useState } from 'react'

import {
  MapContainer,
  TileLayer,
  Marker,
  Popup,
  Polyline,
  useMap,
} from 'react-leaflet'

import L from 'leaflet'

import 'leaflet/dist/leaflet.css'
import './RealTimeTracking.css'

const API = 'https://fleetflow-fleet-management-logistics.onrender.com'

// =========================================
// ROLE AND STATUS HELPERS
// =========================================

function normalizeValue(value) {
  if (value && typeof value === 'object' && value.value) {
    value = value.value
  }

  return String(value || '').trim().toLowerCase()
}

function isActiveAssignment(assignment) {
  return ['active', 'in progress'].includes(
    normalizeValue(assignment?.status)
  )
}

function isVisibleAssignment(assignment) {
  return [
    'assigned',
    'pending',
    'active',
    'in progress',
  ].includes(normalizeValue(assignment?.status))
}

function getVehicleNumber(assignment) {
  return (
    assignment?.vehicle_number ||
    assignment?.registration_number ||
    assignment?.vehicle?.registration_number ||
    'Vehicle'
  )
}

// =========================================
// LEAFLET MARKER CONFIGURATION
// =========================================

delete L.Icon.Default.prototype._getIconUrl

L.Icon.Default.mergeOptions({
  iconRetinaUrl:
    'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon-2x.png',
  iconUrl:
    'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon.png',
  shadowUrl:
    'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-shadow.png',
})

const createIcon = color =>
  L.divIcon({
    className: 'vehicle-map-icon',
    html: `<div class="map-marker ${color}"></div>`,
    iconSize: [22, 22],
    iconAnchor: [11, 11],
  })

const sourceIcon = L.divIcon({
  className: 'vehicle-map-icon',
  html: '<div class="map-marker source-marker"><span>S</span></div>',
  iconSize: [32, 32],
  iconAnchor: [16, 16],
})

const destinationIcon = L.divIcon({
  className: 'vehicle-map-icon',
  html: '<div class="map-marker destination-marker"><span>D</span></div>',
  iconSize: [32, 32],
  iconAnchor: [16, 16],
})

const vehicleIcon = createIcon('vehicle-marker')

// =========================================
// SINGLE ROUTE GEOMETRY
// =========================================

function convertGeometry(geometry) {
  const coordinates =
    geometry?.coordinates ||
    geometry?.geometry?.coordinates ||
    []

  if (!Array.isArray(coordinates)) return []

  return coordinates
    .filter(
      point =>
        Array.isArray(point) &&
        point.length >= 2 &&
        Number.isFinite(Number(point[0])) &&
        Number.isFinite(Number(point[1])) &&
        Number(point[0]) >= -180 &&
        Number(point[0]) <= 180 &&
        Number(point[1]) >= -90 &&
        Number(point[1]) <= 90
    )
    .map(([longitude, latitude]) => [
      Number(latitude),
      Number(longitude),
    ])
}

// The tracking page uses one planned route only.
// Prefer the main route geometry returned by the backend.
// If it is missing, use the first available road geometry.
function getSingleRouteGeometry(route) {
  if (!route) return []

  const mainGeometry = convertGeometry(route.geometry)

  if (mainGeometry.length >= 2) {
    return mainGeometry
  }

  const availableRoutes = Array.isArray(route.available_routes)
    ? route.available_routes
    : []

  for (const item of availableRoutes) {
    const coordinates = convertGeometry(item.geometry)

    if (coordinates.length >= 2) {
      return coordinates
    }
  }

  return []
}

// =========================================
// DISTANCE CALCULATION
// =========================================

function calculateDistance(point1, point2) {
  const toRadians = value => value * Math.PI / 180
  const earthRadius = 6371000

  const lat1 = toRadians(point1[0])
  const lat2 = toRadians(point2[0])

  const deltaLat = toRadians(point2[0] - point1[0])
  const deltaLng = toRadians(point2[1] - point1[1])

  const a =
    Math.sin(deltaLat / 2) ** 2 +
    Math.cos(lat1) *
      Math.cos(lat2) *
      Math.sin(deltaLng / 2) ** 2

  return earthRadius * 2 * Math.atan2(
    Math.sqrt(a),
    Math.sqrt(1 - a)
  )
}

// =========================================
// ROUTE PROGRESS
// =========================================

function calculateRouteProgress(location, coordinates) {
  if (!location || coordinates.length < 2) return 0

  const latitude = Number(location.latitude)
  const longitude = Number(location.longitude)

  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
    return 0
  }

  const cumulative = [0]

  for (let i = 1; i < coordinates.length; i++) {
    cumulative.push(
      cumulative[i - 1] +
        calculateDistance(coordinates[i - 1], coordinates[i])
    )
  }

  const total = cumulative[cumulative.length - 1]

  if (total <= 0) return 0

  let nearestIndex = 0
  let nearestDistance = Infinity

  coordinates.forEach((point, index) => {
    const distance = calculateDistance(
      point,
      [latitude, longitude]
    )

    if (distance < nearestDistance) {
      nearestDistance = distance
      nearestIndex = index
    }
  })

  return Math.min(
    100,
    Math.max(
      0,
      Math.round((cumulative[nearestIndex] / total) * 100)
    )
  )
}

// =========================================
// FORMATTING HELPERS
// =========================================

function formatDuration(minutes) {
  if (!Number.isFinite(Number(minutes))) return '--'

  const totalMinutes = Math.max(0, Math.ceil(Number(minutes)))
  const hours = Math.floor(totalMinutes / 60)
  const remainingMinutes = totalMinutes % 60

  if (hours === 0) return `${remainingMinutes} min`
  if (remainingMinutes === 0) return `${hours} hr`

  return `${hours} hr ${remainingMinutes} min`
}

function formatDistance(meters) {
  if (!Number.isFinite(Number(meters))) return '--'

  return Number(meters) >= 1000
    ? `${(Number(meters) / 1000).toFixed(1)} km`
    : `${Math.round(Number(meters))} m`
}

function formatArrivalTime(value) {
  if (!value) return '--'

  const date = new Date(value)

  if (Number.isNaN(date.getTime())) return '--'

  return date.toLocaleString('en-IN', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  })
}

// =========================================
// MAP FITTING
// =========================================

function FitRoute({ source, destination, routeCoordinates }) {
  const map = useMap()

  useEffect(() => {
    if (!source || !destination) return

    const points = [
      source,
      destination,
      ...(routeCoordinates || []),
    ]

    map.fitBounds(L.latLngBounds(points), {
      padding: [40, 40],
      maxZoom: 13,
      animate: false,
    })
  }, [map, source, destination, routeCoordinates])

  return null
}

// =========================================
// LIVE VEHICLE MARKER
// =========================================

function LiveVehicleMarker({ position, location }) {
  if (!position) return null

  return (
    <Marker position={position} icon={vehicleIcon}>
      <Popup>
        <strong>
          {location?.registration_number || 'Vehicle'}
        </strong>
        <br />
        Latitude: {location?.latitude}
        <br />
        Longitude: {location?.longitude}
      </Popup>
    </Marker>
  )
}

// =========================================
// MAIN TRACKING COMPONENT
// =========================================

function RealTimeTracking() {
  const [assignments, setAssignments] = useState([])
  const [selectedAssignment, setSelectedAssignment] = useState('')
  const [currentUser, setCurrentUser] = useState(null)

  const [mode, setMode] = useState('demo')
  const [routeData, setRouteData] = useState(null)
  const [location, setLocation] = useState(null)

  const [connectionStatus, setConnectionStatus] =
    useState('Disconnected')

  const [loading, setLoading] = useState(true)
  const [routeLoading, setRouteLoading] = useState(false)
  const [error, setError] = useState('')

  const [demoProgress, setDemoProgress] = useState(0)
  const [simulationRunning, setSimulationRunning] = useState(false)
  const [simulationLoading, setSimulationLoading] = useState(false)

  const [eta, setEta] = useState(null)
  const [etaLoading, setEtaLoading] = useState(false)
  const [etaError, setEtaError] = useState('')

  const socketRef = useRef(null)
  const simulationStartedRef = useRef(false)
  const progressRef = useRef(0)

  const token = localStorage.getItem('access_token')
  const role = normalizeValue(currentUser?.role)
  const isDriver = role === 'driver'

  const currentAssignment = assignments.find(
    item => String(item.id) === String(selectedAssignment)
  )

  const tripIsActive = isActiveAssignment(currentAssignment)

  // =========================================
  // AUTHORIZED ASSIGNMENTS
  // =========================================

  const getAuthorizedAssignments = (list, user) => {
    const userRole = normalizeValue(user?.role)
    const userId = user?.id

    const visibleAssignments = list.filter(isVisibleAssignment)

    if (
      userRole === 'administrator' ||
      userRole === 'fleet manager' ||
      userRole === 'dispatcher'
    ) {
      return visibleAssignments
    }

    if (userRole === 'driver') {
      return visibleAssignments.filter(
        item => String(item.driver_id) === String(userId)
      )
    }

    return []
  }

  // =========================================
  // LOAD USER AND ASSIGNMENTS
  // =========================================

  useEffect(() => {
    let cancelled = false

    async function loadTrackingData() {
      try {
        setLoading(true)
        setError('')

        if (!token) {
          throw new Error('Please log in to access vehicle tracking.')
        }

        const userResponse = await fetch(`${API}/auth/me`, {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        })

        if (!userResponse.ok) {
          throw new Error('Unable to verify your account.')
        }

        const userData = await userResponse.json()

        if (cancelled) return

        setCurrentUser(userData)

        const assignmentResponse = await fetch(`${API}/assignments/`, {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        })

        if (!assignmentResponse.ok) {
          throw new Error('Unable to load your authorized trips.')
        }

        const assignmentData = await assignmentResponse.json()

        const list = Array.isArray(assignmentData)
          ? assignmentData
          : Array.isArray(assignmentData.assignments)
            ? assignmentData.assignments
            : []

        const authorized = getAuthorizedAssignments(list, userData)

        if (!cancelled) {
          setAssignments(authorized)
        }
      } catch (err) {
        if (!cancelled) {
          setError(err.message)
        }
      } finally {
        if (!cancelled) {
          setLoading(false)
        }
      }
    }

    loadTrackingData()

    return () => {
      cancelled = true
    }
  }, [token])

  // =========================================
  // CALCULATE ONE ROAD ROUTE
  // =========================================

  useEffect(() => {
    if (!currentAssignment || !token) {
      setRouteData(null)
      setLocation(null)
      setEta(null)
      setEtaError('')
      setDemoProgress(0)
      progressRef.current = 0
      return
    }

    let cancelled = false

    async function calculateRoute() {
      try {
        setRouteLoading(true)
        setError('')
        setRouteData(null)
        setLocation(null)
        setEta(null)
        setEtaError('')
        setDemoProgress(0)
        progressRef.current = 0

        const response = await fetch(`${API}/routes/calculate`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            starting_location: currentAssignment.starting_location,
            destination: currentAssignment.destination,
          }),
        })

        const data = await response.json()

        if (!response.ok) {
          throw new Error(
            data.detail || 'Unable to calculate road route.'
          )
        }

        if (!data.route) {
          throw new Error('No route information was returned.')
        }

        if (!cancelled) {
          setRouteData(data)

          const coordinates = getSingleRouteGeometry(data.route)

          if (coordinates.length < 2) {
            setError(
              'The routing service did not return a usable road route.'
            )
          }
        }
      } catch (err) {
        if (!cancelled) {
          setError(err.message)
        }
      } finally {
        if (!cancelled) {
          setRouteLoading(false)
        }
      }
    }

    calculateRoute()

    return () => {
      cancelled = true
    }
  }, [selectedAssignment, token])

  // =========================================
  // SINGLE ROUTE FOR MAP AND PROGRESS
  // =========================================

  const routeCoordinates = getSingleRouteGeometry(
    routeData?.route
  )

  // =========================================
  // WEBSOCKET CONNECTION
  // =========================================

  useEffect(() => {
    if (!selectedAssignment || !token || !tripIsActive) {
      setConnectionStatus('Disconnected')
      return
    }

    const socket = new WebSocket(
      `wss://fleetflow-fleet-management-logistics.onrender.com/ws/tracking/${selectedAssignment}?token=${encodeURIComponent(token)}`
    )

    socketRef.current = socket

    socket.onopen = () => {
      setConnectionStatus('Connected')
      setError('')
    }

    socket.onmessage = event => {
      try {
        const message = JSON.parse(event.data)

        if (message.type === 'location_update') {
          const newLocation = {
            ...message,
            latitude: Number(message.latitude),
            longitude: Number(message.longitude),
          }

          setLocation(newLocation)

          if (routeCoordinates.length >= 2) {
            const progress = calculateRouteProgress(
              newLocation,
              routeCoordinates
            )

            progressRef.current = Math.max(
              progressRef.current,
              progress
            )

            setDemoProgress(progressRef.current)
          }
        }

        if (message.type === 'error') {
          setError(message.message)
        }
      } catch {
        setError('Unable to read tracking update.')
      }
    }

    socket.onerror = () => {
      setConnectionStatus('Connection Error')
    }

    socket.onclose = event => {
      setConnectionStatus('Disconnected')

      if (event.reason) {
        setError(`Tracking disconnected: ${event.reason}`)
      }
    }

    return () => {
      socket.close()

      if (socketRef.current === socket) {
        socketRef.current = null
      }
    }
  }, [selectedAssignment, token, tripIsActive, routeData])

  // =========================================
  // FETCH LIVE ETA
  // =========================================

  useEffect(() => {
    if (!selectedAssignment || !token || !location || !tripIsActive) {
      setEta(null)
      setEtaError('')
      return
    }

    let cancelled = false
    let intervalId
    let requestInProgress = false

    async function fetchETA() {
      if (requestInProgress || cancelled) return

      requestInProgress = true

      try {
        setEtaLoading(true)
        setEtaError('')

        const response = await fetch(
          `${API}/tracking/eta/${selectedAssignment}`,
          {
            method: 'GET',
            headers: {
              Authorization: `Bearer ${token}`,
            },
          }
        )

        const data = await response.json()

        if (!response.ok) {
          throw new Error(
            data.detail || 'Unable to calculate ETA.'
          )
        }

        if (!cancelled) {
          setEta(data)
        }
      } catch (err) {
        if (!cancelled) {
          setEtaError(err.message)
        }
      } finally {
        requestInProgress = false

        if (!cancelled) {
          setEtaLoading(false)
        }
      }
    }

    fetchETA()
    intervalId = setInterval(fetchETA, 15000)

    return () => {
      cancelled = true
      clearInterval(intervalId)
    }
  }, [selectedAssignment, token, Boolean(location), tripIsActive])

  // =========================================
  // START SIMULATION
  // =========================================

  const startBackendSimulation = async () => {
    if (!selectedAssignment || !token) {
      setError('Please select a trip.')
      return
    }

    if (!tripIsActive) {
      setError('Start the trip before starting its simulation.')
      return
    }

    if (!routeData) {
      setError('Please wait until the route is calculated.')
      return
    }

    if (simulationStartedRef.current) return

    try {
      setSimulationLoading(true)
      setError('')

      const response = await fetch(
        `${API}/tracking/simulation/${selectedAssignment}/start`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      )

      const data = await response.json()

      if (!response.ok) {
        const alreadyRunning =
          response.status === 409 &&
          String(data.detail || '')
            .toLowerCase()
            .includes('already running')

        if (!alreadyRunning) {
          throw new Error(
            data.detail || 'Unable to start simulation.'
          )
        }
      }

      simulationStartedRef.current = true
      setSimulationRunning(true)
      setError('')
    } catch (err) {
      setError(err.message)
    } finally {
      setSimulationLoading(false)
    }
  }

  // =========================================
  // STOP SIMULATION
  // =========================================

  const stopBackendSimulation = async () => {
    if (!selectedAssignment || !token) return

    try {
      setSimulationLoading(true)
      setError('')

      const response = await fetch(
        `${API}/tracking/simulation/${selectedAssignment}/stop`,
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
          data.detail || 'Unable to stop simulation.'
        )
      }

      simulationStartedRef.current = false
      setSimulationRunning(false)
    } catch (err) {
      setError(err.message)
    } finally {
      setSimulationLoading(false)
    }
  }

  // =========================================
  // DRIVER GPS
  // =========================================

  const sendCurrentLocation = () => {
    if (!isDriver) {
      setError('Only the assigned Driver can send actual GPS updates.')
      return
    }

    if (!tripIsActive) {
      setError('Start your trip before sending GPS location.')
      return
    }

    if (!navigator.geolocation) {
      setError('GPS is not supported by this browser.')
      return
    }

    if (
      !socketRef.current ||
      socketRef.current.readyState !== WebSocket.OPEN
    ) {
      setError('GPS connection is not ready.')
      return
    }

    navigator.geolocation.getCurrentPosition(
      position => {
        if (
          !socketRef.current ||
          socketRef.current.readyState !== WebSocket.OPEN
        ) {
          setError('GPS connection was closed.')
          return
        }

        socketRef.current.send(
          JSON.stringify({
            latitude: position.coords.latitude,
            longitude: position.coords.longitude,
          })
        )

        setError('')
      },
      () => {
        setError(
          'Location permission is required to send GPS coordinates.'
        )
      },
      {
        enableHighAccuracy: true,
        timeout: 10000,
      }
    )
  }

  // =========================================
  // MAP POSITIONS
  // =========================================

  const startPoint = routeData?.starting_location
  const destinationPoint = routeData?.destination

  const sourcePosition =
    startPoint &&
    Number.isFinite(Number(startPoint.latitude)) &&
    Number.isFinite(Number(startPoint.longitude))
      ? [
          Number(startPoint.latitude),
          Number(startPoint.longitude),
        ]
      : null

  const destinationPosition =
    destinationPoint &&
    Number.isFinite(Number(destinationPoint.latitude)) &&
    Number.isFinite(Number(destinationPoint.longitude))
      ? [
          Number(destinationPoint.latitude),
          Number(destinationPoint.longitude),
        ]
      : null

  const hasValidLocation =
    location &&
    Number.isFinite(Number(location.latitude)) &&
    Number.isFinite(Number(location.longitude)) &&
    Number(location.latitude) >= -90 &&
    Number(location.latitude) <= 90 &&
    Number(location.longitude) >= -180 &&
    Number(location.longitude) <= 180

  const mapPosition = hasValidLocation
    ? [
        Number(location.latitude),
        Number(location.longitude),
      ]
    : null

  const distanceKm = routeData?.route?.distance_meters
    ? (
        Number(routeData.route.distance_meters) / 1000
      ).toFixed(1)
    : '--'

  // =========================================
  // ROLE DISPLAY
  // =========================================

  const roleLabel = {
    administrator: 'Administrator',
    'fleet manager': 'Fleet Manager',
    dispatcher: 'Dispatcher',
    driver: 'Driver',
  }[role] || 'User'

  // =========================================
  // DASHBOARD
  // =========================================

  return (
    <section className="tracking-dashboard">

      <div className="tracking-header">
        <div>
          <span className="tracking-eyebrow">
            FLEET OPERATIONS
          </span>

          <h2>Real-Time Vehicle Tracking</h2>

          <p>
            Monitor authorized vehicle movement and trip progress.
          </p>
        </div>

        <span
          className={`tracking-connection ${
            connectionStatus === 'Connected' ? 'online' : ''
          }`}
        >
          <span className="connection-dot"></span>
          {mode === 'demo' ? 'Simulation Mode' : connectionStatus}
        </span>
      </div>

      {/* SUMMARY CARDS */}

      <div className="tracking-stats">

        <div className="tracking-stat">
          <span className="tracking-stat-icon">🚛</span>
          <div>
            <p>{isDriver ? 'My Assigned Trips' : 'Authorized Trips'}</p>
            <h3>{loading ? '...' : assignments.length}</h3>
          </div>
        </div>

        <div className="tracking-stat">
          <span className="tracking-stat-icon">📍</span>
          <div>
            <p>Vehicles on Map</p>
            <h3>{mapPosition ? 1 : 0}</h3>
          </div>
        </div>

        <div className="tracking-stat">
          <span className="tracking-stat-icon">🛰️</span>
          <div>
            <p>Tracking Mode</p>
            <h3>{mode === 'demo' ? 'Simulation' : 'GPS'}</h3>
          </div>
        </div>

        <div className="tracking-stat">
          <span className="tracking-stat-icon">🛣️</span>
          <div>
            <p>Route Distance</p>
            <h3>{distanceKm} km</h3>
          </div>
        </div>

      </div>

      {/* MAIN WORKSPACE */}

      <div className="tracking-workspace">

        <div className="tracking-controls">

          {/* TRACKING CONFIGURATION */}

          <div className="tracking-panel">

            <h3>Tracking Configuration</h3>

            <p>
              Signed in as: <strong>{roleLabel}</strong>
            </p>

            <label htmlFor="tracking-mode">
              Tracking Mode
            </label>

            <select
              id="tracking-mode"
              value={mode}
              onChange={event => {
                setMode(event.target.value)
                setError('')
              }}
            >
              <option value="demo">Demo / Simulation</option>

              {isDriver && (
                <option value="actual">Actual GPS</option>
              )}
            </select>

            <label htmlFor="tracking-trip">
              {isDriver
                ? 'Select My Assigned Trip'
                : 'Select Authorized Trip'}
            </label>

            <select
              id="tracking-trip"
              value={selectedAssignment}
              onChange={event => {
                setSelectedAssignment(event.target.value)
                setLocation(null)
                setEta(null)
                setEtaError('')
                setError('')
                setDemoProgress(0)
                progressRef.current = 0
                simulationStartedRef.current = false
                setSimulationRunning(false)
              }}
            >
              <option value="">Choose a trip</option>

              {assignments.map(item => (
                <option key={item.id} value={item.id}>
                  Trip #{item.id} — {getVehicleNumber(item)}
                </option>
              ))}
            </select>

            {loading && <p>Loading your authorized trips...</p>}

            {!loading && assignments.length === 0 && (
              <p>
                {isDriver
                  ? 'You do not have any assigned trips available for tracking.'
                  : 'No authorized trips are currently available.'}
              </p>
            )}

            {currentAssignment && (
              <div className="tracking-trip-details">

                <p>
                  <strong>Driver:</strong>{' '}
                  {currentAssignment.driver_name || '-'}
                </p>

                <p>
                  <strong>Vehicle:</strong>{' '}
                  {getVehicleNumber(currentAssignment)}
                </p>

                <p>
                  <strong>Source:</strong>{' '}
                  {currentAssignment.starting_location}
                </p>

                <p>
                  <strong>Destination:</strong>{' '}
                  {currentAssignment.destination}
                </p>

                <p>
                  <strong>Status:</strong>{' '}
                  {currentAssignment.status}
                </p>

              </div>
            )}

            {!tripIsActive && currentAssignment && (
              <div className="demo-notice">
                <strong>TRIP NOT STARTED</strong>
                <p>
                  You can view the route now. Start the trip before
                  using simulation or live GPS tracking.
                </p>
              </div>
            )}

            {mode === 'actual' && isDriver && (
              <button
                type="button"
                className="gps-button"
                onClick={sendCurrentLocation}
                disabled={
                  !tripIsActive ||
                  connectionStatus !== 'Connected'
                }
              >
                📍 Send Current GPS Location
              </button>
            )}

            {mode === 'demo' && (
              <>
                <div className="demo-notice">
                  <strong>SIMULATION MODE</strong>
                  <p>
                    Vehicle movement is simulated along the
                    calculated road route. GPS permission is
                    not required.
                  </p>
                </div>

                <div className="simulation-controls">

                  <button
                    type="button"
                    className="gps-button"
                    onClick={startBackendSimulation}
                    disabled={
                      !selectedAssignment ||
                      !tripIsActive ||
                      simulationRunning ||
                      simulationLoading ||
                      routeLoading ||
                      !routeData
                    }
                  >
                    {simulationLoading
                      ? 'Please wait...'
                      : '▶ Start Simulation'}
                  </button>

                  <button
                    type="button"
                    className="gps-button"
                    onClick={stopBackendSimulation}
                    disabled={
                      !selectedAssignment ||
                      !simulationRunning ||
                      simulationLoading
                    }
                  >
                    {simulationLoading
                      ? 'Please wait...'
                      : '■ Stop Simulation'}
                  </button>

                  <p>
                    Simulation Status:{' '}
                    <strong>
                      {simulationLoading
                        ? 'Processing...'
                        : simulationRunning
                          ? 'Running'
                          : 'Stopped'}
                    </strong>
                  </p>

                </div>
              </>
            )}

            {error && (
              <div className="tracking-error">
                {error}
              </div>
            )}

          </div>

          {/* ETA INFORMATION */}

          <div className="tracking-panel eta-panel">

            <h3>Estimated Time of Arrival</h3>

            {!selectedAssignment && (
              <p>Select a trip to calculate ETA.</p>
            )}

            {selectedAssignment && !tripIsActive && (
              <p>
                ETA will be available after the trip starts
                and vehicle location is received.
              </p>
            )}

            {selectedAssignment && tripIsActive && !location && (
              <p>Waiting for vehicle location...</p>
            )}

            {etaLoading && (
              <p>Calculating estimated arrival...</p>
            )}

            {etaError && (
              <div className="tracking-error">
                {etaError}
              </div>
            )}

            {eta && (
              <>
                <div className="vehicle-info-row">
                  <span>Remaining Distance</span>
                  <strong>
                    {Number.isFinite(Number(eta.remaining_distance_km))
                      ? `${Number(eta.remaining_distance_km).toFixed(2)} km`
                      : '--'}
                  </strong>
                </div>

                <div className="vehicle-info-row">
                  <span>Remaining Travel Time</span>
                  <strong>
                    {formatDuration(eta.remaining_duration_minutes)}
                  </strong>
                </div>

                <div className="vehicle-info-row">
                  <span>Estimated Arrival</span>
                  <strong>
                    {formatArrivalTime(eta.estimated_arrival_time)}
                  </strong>
                </div>

                <div className="vehicle-info-row">
                  <span>ETA Provider</span>
                  <strong>OSRM Road Routing</strong>
                </div>

                <p className="eta-updated">
                  Last calculated:{' '}
                  {eta.calculated_at
                    ? new Date(eta.calculated_at).toLocaleTimeString()
                    : '--'}
                </p>
              </>
            )}

          </div>

        </div>

        {/* MAP: ONE ROUTE ONLY */}

        <div className="tracking-map-panel">

          <div className="map-heading">

            <div>
              <h3>Live Vehicle Map</h3>

              <p>
                {currentAssignment
                  ? `${currentAssignment.starting_location} → ${currentAssignment.destination}`
                  : 'Select a trip to display its route'}
              </p>
            </div>

            <span className="map-live-label">
              {mode === 'demo' ? 'SIMULATION' : 'LIVE GPS'}
            </span>

          </div>

          {routeLoading ? (
            <div className="map-placeholder">
              Calculating road route...
            </div>
          ) : routeData && sourcePosition && destinationPosition &&
            routeCoordinates.length >= 2 ? (
            <MapContainer
              key={`map-${selectedAssignment}`}
              center={sourcePosition}
              zoom={7}
              scrollWheelZoom={true}
              className="tracking-map"
            >

              <TileLayer
                attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
                url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
              />

              <FitRoute
                source={sourcePosition}
                destination={destinationPosition}
                routeCoordinates={routeCoordinates}
              />

              {/* PICKUP */}

              <Marker
                position={sourcePosition}
                icon={sourceIcon}
              >
                <Popup>
                  <strong>PICKUP LOCATION</strong>
                  <br />
                  {currentAssignment.starting_location}
                </Popup>
              </Marker>

              {/* DESTINATION */}

              <Marker
                position={destinationPosition}
                icon={destinationIcon}
              >
                <Popup>
                  <strong>DESTINATION</strong>
                  <br />
                  {currentAssignment.destination}
                </Popup>
              </Marker>

              {/* ONLY ONE PLANNED ROUTE */}

              <Polyline
                positions={routeCoordinates}
                pathOptions={{
                  color: '#2563eb',
                  weight: 6,
                  opacity: 0.9,
                  lineCap: 'round',
                  lineJoin: 'round',
                }}
              >
                <Popup>
                  <strong>Trip Route</strong>
                  <br />
                  {currentAssignment.starting_location}
                  {' → '}
                  {currentAssignment.destination}
                </Popup>
              </Polyline>

              {/* CURRENT VEHICLE GPS */}

              <LiveVehicleMarker
                position={mapPosition}
                location={location}
              />

            </MapContainer>
          ) : (
            <div className="map-placeholder">
              <span>📍</span>
              <strong>No route available</strong>
              <p>
                Select a trip to display its pickup, destination,
                and single planned route.
              </p>
            </div>
          )}

          {/* SIMPLE MAP LEGEND */}

          <div className="map-legend">
            <span>
              <i className="legend-source"></i>
              Pickup
            </span>

            <span>
              <i className="legend-vehicle"></i>
              Current Vehicle Location
            </span>

            <span>
              <i className="legend-destination"></i>
              Destination
            </span>

            <span>
              <i
                className="legend-route"
                style={{
                  backgroundColor: '#2563eb',
                  borderColor: '#2563eb',
                  borderStyle: 'solid',
                }}
              />
              Trip Route
            </span>
          </div>

        </div>

      </div>

      {/* TRIP PROGRESS */}

      <div className="tracking-progress-panel">
        <div>
          <strong>Trip Route Progress</strong>
          <span>{demoProgress}%</span>
        </div>

        <div className="tracking-progress-track">
          <div
            className="tracking-progress-fill"
            style={{
              width: `${demoProgress}%`,
            }}
          />
        </div>
      </div>

      <p className="tracking-map-note">
        Vehicle location is received through the existing tracking
        connection. This page displays one planned route between
        pickup and destination. The vehicle marker represents the
        latest received GPS location. Planned route information
        does not represent actual vehicle movement.
      </p>

    </section>
  )
}

export default RealTimeTracking