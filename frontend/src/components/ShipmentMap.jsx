import { useCallback, useEffect, useMemo, useState } from 'react'

import {
  MapContainer,
  TileLayer,
  CircleMarker,
  Polyline,
  Popup,
  Tooltip,
  useMap,
} from 'react-leaflet'

import 'leaflet/dist/leaflet.css'
import './ShipmentMap.css'

const API_URL = 'https://fleetflow-fleet-management-logistics.onrender.com'
const GPS_REFRESH_INTERVAL = 10000

const ROUTE_OPTIONS = [
  {
    key: 'shortest',
    label: 'Shortest Route',
    color: '#16a34a',
    description: 'Minimum road distance',
    dashArray: null,
  },
  {
    key: 'fastest',
    label: 'Fastest Route',
    color: '#2563eb',
    description: 'Minimum estimated travel time',
    dashArray: '12, 6',
  },
  {
    key: 'traffic_avoidance',
    label: 'Traffic Avoidance Route',
    color: '#ea580c',
    description: 'Highest estimated average road speed',
    dashArray: '3, 7',
  },
  {
    key: 'fuel_efficient',
    label: 'Fuel-Efficient Route',
    color: '#9333ea',
    description: 'Lowest relative distance-and-time score',
    dashArray: '12, 4, 3, 4',
  },
]

const isValidGPS = (latitude, longitude) => {
  if (
    latitude === null ||
    latitude === undefined ||
    longitude === null ||
    longitude === undefined ||
    latitude === '' ||
    longitude === ''
  ) {
    return false
  }

  const lat = Number(latitude)
  const lon = Number(longitude)

  return (
    Number.isFinite(lat) &&
    Number.isFinite(lon) &&
    lat >= -90 &&
    lat <= 90 &&
    lon >= -180 &&
    lon <= 180
  )
}

const normalizeLocation = location => {
  if (!location) return null

  const latitude = location.latitude ?? location.lat
  const longitude = location.longitude ?? location.lon

  if (!isValidGPS(latitude, longitude)) return null

  return {
    ...location,
    latitude: Number(latitude),
    longitude: Number(longitude),
    place: location.place || 'Location',
  }
}

const convertGeometry = geometry => {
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
        isValidGPS(point[1], point[0])
    )
    .map(([longitude, latitude]) => [
      Number(latitude),
      Number(longitude),
    ])
}

const getFuelScore = route => {
  const suppliedScore = Number(route?.fuel_efficiency_score)

  if (
    route?.fuel_efficiency_score !== null &&
    route?.fuel_efficiency_score !== undefined &&
    Number.isFinite(suppliedScore)
  ) {
    return suppliedScore
  }

  const distance = Number(route?.distance_meters || 0) / 1000
  const duration = Number(route?.duration_seconds || 0) / 3600

  return distance + duration * 0.15
}

const isUsableRoute = route => {
  if (!route || typeof route !== 'object') return false

  const distance = Number(route.distance_meters)
  const duration = Number(route.duration_seconds)

  return (
    convertGeometry(route.geometry).length >= 2 &&
    Number.isFinite(distance) &&
    distance > 0 &&
    Number.isFinite(duration) &&
    duration > 0
  )
}

const getRouteNumber = value => {
  if (
    typeof value === 'number' ||
    typeof value === 'string'
  ) {
    const number = Number(value)
    return Number.isFinite(number) ? number : null
  }

  if (value && typeof value === 'object') {
    const possibleNumber =
      value.route_number ??
      value.selected_route ??
      value.route_id ??
      value.route

    if (
      typeof possibleNumber === 'number' ||
      typeof possibleNumber === 'string'
    ) {
      const number = Number(possibleNumber)
      return Number.isFinite(number) ? number : null
    }
  }

  return null
}

const getRouteByNumber = (candidates, number) => {
  if (number === null) return null

  return (
    candidates.find(
      item => Number(item.route_number) === number
    ) || null
  )
}

// Resolve the backend's selected route number to its actual
// geometry in available_routes.
const buildOptimizationOptions = route => {
  const backendOptions = route?.optimization_options || {}

  const availableRoutes = Array.isArray(route?.available_routes)
    ? route.available_routes
    : []

  const candidates = availableRoutes
    .filter(isUsableRoute)
    .map((item, index) => {
      const distance = Number(item.distance_meters)
      const duration = Number(item.duration_seconds)
      const suppliedSpeed = Number(item.average_speed_kmh)

      return {
        ...item,
        route_number: item.route_number ?? index + 1,
        distance_meters: distance,
        duration_seconds: duration,
        average_speed_kmh:
          Number.isFinite(suppliedSpeed) && suppliedSpeed > 0
            ? suppliedSpeed
            : (distance / 1000) / (duration / 3600),
        fuel_efficiency_score: getFuelScore(item),
      }
    })

  const minimum = (items, selector) =>
    [...items].sort((a, b) => selector(a) - selector(b))[0] || null

  const maximum = (items, selector) =>
    [...items].sort((a, b) => selector(b) - selector(a))[0] || null

  const fallbackOptions = {
    shortest: minimum(candidates, item => item.distance_meters),
    fastest: minimum(candidates, item => item.duration_seconds),
    traffic_avoidance: maximum(
      candidates,
      item => item.average_speed_kmh
    ),
    fuel_efficient: minimum(
      candidates,
      item => item.fuel_efficiency_score
    ),
  }

  return ROUTE_OPTIONS.map(definition => {
    const backendOption = backendOptions[definition.key]

    // First, use the route number returned by the backend.
    const selectedNumber = getRouteNumber(backendOption)

    let selectedRoute = getRouteByNumber(
      candidates,
      selectedNumber
    )

    // Some backend versions may return the complete route object.
    if (!selectedRoute && isUsableRoute(backendOption)) {
      selectedRoute = backendOption
    }

    // Fall back to the corresponding optimization metric.
    if (!selectedRoute) {
      selectedRoute = fallbackOptions[definition.key]
    }

    if (!isUsableRoute(selectedRoute)) return null

    return {
      ...selectedRoute,
      ...definition,
      coordinates: convertGeometry(selectedRoute.geometry),
      distance_meters: Number(selectedRoute.distance_meters),
      duration_seconds: Number(selectedRoute.duration_seconds),
      fuel_efficiency_score: getFuelScore(selectedRoute),
      route_number: selectedRoute.route_number,
    }
  }).filter(Boolean)
}

// Calculate a small perpendicular visual offset so that route
// colors remain visible even when the backend returns overlapping
// or very similar road geometries.
const offsetRouteCoordinates = (coordinates, offsetMeters) => {
  if (!Array.isArray(coordinates) || coordinates.length < 2) {
    return coordinates
  }

  return coordinates.map((point, index) => {
    const latitude = point[0]
    const longitude = point[1]

    const previous = coordinates[Math.max(0, index - 1)]
    const next = coordinates[
      Math.min(coordinates.length - 1, index + 1)
    ]

    const latitudeScale = 110540
    const longitudeScale = Math.max(
      1000,
      111320 * Math.cos(latitude * Math.PI / 180)
    )

    const directionEast =
      (next[1] - previous[1]) * longitudeScale

    const directionNorth =
      (next[0] - previous[0]) * latitudeScale

    const length = Math.sqrt(
      directionEast * directionEast +
      directionNorth * directionNorth
    )

    if (length < 0.001) return point

    const normalEast = -directionNorth / length
    const normalNorth = directionEast / length

    return [
      latitude + (normalNorth * offsetMeters) / latitudeScale,
      longitude + (normalEast * offsetMeters) / longitudeScale,
    ]
  })
}

const buildDisplayRoutes = options => {
  // Every category receives its own small display offset.
  // This prevents one colored line from completely covering another.
  const offsets = [-45, -15, 15, 45]

  return ROUTE_OPTIONS.map((definition, index) => {
    const option = options.find(
      item => item.key === definition.key
    )

    if (!option) return null

    return {
      ...option,
      displayCoordinates: offsetRouteCoordinates(
        option.coordinates,
        offsets[index]
      ),
    }
  }).filter(Boolean)
}

function FitRoutes({ vehicles }) {
  const map = useMap()

  useEffect(() => {
    const points = vehicles.flatMap(vehicle => [
      ...(vehicle.start
        ? [[vehicle.start.latitude, vehicle.start.longitude]]
        : []),

      ...(vehicle.destination
        ? [[
            vehicle.destination.latitude,
            vehicle.destination.longitude,
          ]]
        : []),

      ...(vehicle.roadRoute?.optimizationOptions || []).flatMap(
        option => option.coordinates || []
      ),
    ])

    if (points.length > 0) {
      map.fitBounds(points, {
        padding: [40, 40],
        maxZoom: 12,
      })
    }
  }, [vehicles, map])

  return null
}

function ShipmentMap() {
  const [vehicles, setVehicles] = useState([])
  const [routes, setRoutes] = useState([])

  const [loading, setLoading] = useState(true)
  const [routeLoading, setRouteLoading] = useState(false)

  const [error, setError] = useState('')
  const [routeErrors, setRouteErrors] = useState([])

  const [vehicleSearch, setVehicleSearch] = useState('')
  const [selectedVehicleId, setSelectedVehicleId] = useState('')
  const [selectedRouteTypes, setSelectedRouteTypes] = useState({})

  const fetchAssignedVehicles = useCallback(async () => {
    try {
      const token = localStorage.getItem('access_token')

      if (!token) {
        throw new Error('Please log in to view vehicle tracking.')
      }

      const headers = {
        Authorization: `Bearer ${token}`,
      }

      const [assignmentResponse, vehicleResponse] =
        await Promise.all([
          fetch(`${API_URL}/assignments/`, { headers }),
          fetch(`${API_URL}/vehicles/`, { headers }),
        ])

      if (!assignmentResponse.ok || !vehicleResponse.ok) {
        throw new Error(
          'Unable to load assignment or vehicle data.'
        )
      }

      const assignmentData = await assignmentResponse.json()
      const vehicleData = await vehicleResponse.json()

      const assignments = Array.isArray(assignmentData)
        ? assignmentData
        : assignmentData.assignments || []

      const allVehicles = Array.isArray(vehicleData)
        ? vehicleData
        : vehicleData.vehicles || []

      const activeAssignments = assignments.filter(assignment =>
        ['Active', 'In Progress'].includes(
          String(assignment.status || '').trim()
        )
      )

      const assignedVehicles = activeAssignments
        .map(assignment => {
          const vehicle = allVehicles.find(
            item =>
              String(item.id) === String(assignment.vehicle_id)
          )

          if (!vehicle) return null

          const validGPS = isValidGPS(
            vehicle.latitude,
            vehicle.longitude
          )

          return {
            ...assignment,
            registration_number: vehicle.registration_number,
            latitude: validGPS ? Number(vehicle.latitude) : null,
            longitude: validGPS ? Number(vehicle.longitude) : null,
            gps_updated_at: validGPS
              ? vehicle.gps_updated_at
              : null,
          }
        })
        .filter(Boolean)

      setVehicles(assignedVehicles)
      setError('')
    } catch (err) {
      setError(err.message || 'Unable to load vehicle data.')
    }
  }, [])

  useEffect(() => {
    let mounted = true

    const loadInitialData = async () => {
      setLoading(true)
      await fetchAssignedVehicles()

      if (mounted) setLoading(false)
    }

    loadInitialData()

    return () => {
      mounted = false
    }
  }, [fetchAssignedVehicles])

  useEffect(() => {
    const intervalId = setInterval(
      fetchAssignedVehicles,
      GPS_REFRESH_INTERVAL
    )

    return () => clearInterval(intervalId)
  }, [fetchAssignedVehicles])

  const routeKey = JSON.stringify(
    vehicles.map(vehicle => ({
      id: vehicle.id,
      starting_location: vehicle.starting_location,
      destination: vehicle.destination,
    }))
  )

  const calculateRoutes = useCallback(async () => {
    if (vehicles.length === 0) {
      setRoutes([])
      setRouteErrors([])
      setRouteLoading(false)
      return
    }

    const token = localStorage.getItem('access_token')

    if (!token) {
      setError('Please log in to calculate routes.')
      setRouteLoading(false)
      return
    }

    setRouteLoading(true)
    setRouteErrors([])

    const headers = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    }

    try {
      const results = await Promise.all(
        vehicles.map(async vehicle => {
          try {
            const response = await fetch(
              `${API_URL}/routes/calculate`,
              {
                method: 'POST',
                headers,
                body: JSON.stringify({
                  starting_location: vehicle.starting_location,
                  destination: vehicle.destination,
                }),
              }
            )

            if (!response.ok) {
              let message = 'Route calculation failed.'

              try {
                const errorData = await response.json()
                message = errorData.detail || message
              } catch {
                // Keep the default error.
              }

              throw new Error(message)
            }

            const data = await response.json()
            const route = data.route

            if (!route) {
              throw new Error('No route information was returned.')
            }

            const startLocation = normalizeLocation(
              data.starting_location
            )

            const destinationLocation = normalizeLocation(
              data.destination
            )

            if (!startLocation || !destinationLocation) {
              throw new Error(
                'Pickup or destination coordinates are invalid.'
              )
            }

            const optimizationOptions =
              buildOptimizationOptions(route)

            if (optimizationOptions.length === 0) {
              throw new Error(
                'No valid road routes were returned by the routing service.'
              )
            }

            return {
              success: true,
              vehicle: {
                ...vehicle,
                start: startLocation,
                destination: destinationLocation,
                roadRoute: {
                  distance: route.distance_meters,
                  duration: route.duration_seconds,
                  optimization_method:
                    route.optimization_method ||
                    'Multi-Objective Route Optimization',
                  total_routes_found:
                    route.total_routes_found ??
                    optimizationOptions.length,
                  optimizationOptions,
                },
              },
            }
          } catch (err) {
            return {
              success: false,
              error: {
                assignmentId: vehicle.id,
                vehicleNumber: vehicle.registration_number,
                message:
                  err.message || 'Route calculation failed.',
              },
            }
          }
        })
      )

      const successfulRoutes = results
        .filter(result => result.success)
        .map(result => result.vehicle)

      const failedRoutes = results
        .filter(result => !result.success)
        .map(result => result.error)

      setRoutes(successfulRoutes)
      setRouteErrors(failedRoutes)

      setSelectedRouteTypes(previous => {
        const updated = { ...previous }

        successfulRoutes.forEach(vehicle => {
          const options =
            vehicle.roadRoute.optimizationOptions

          const currentSelection = updated[vehicle.id]

          const exists = options.some(
            option => option.key === currentSelection
          )

          if (!exists) {
            updated[vehicle.id] =
              options.find(option => option.key === 'fastest')?.key ||
              options[0]?.key
          }
        })

        return updated
      })
    } catch (err) {
      setError(
        err.message || 'Unable to calculate vehicle routes.'
      )
    } finally {
      setRouteLoading(false)
    }
  }, [routeKey])

  useEffect(() => {
    calculateRoutes()
  }, [calculateRoutes])

  const selectRoute = (assignmentId, routeKey) => {
    setSelectedRouteTypes(previous => ({
      ...previous,
      [assignmentId]: routeKey,
    }))
  }

  const getSelectedOption = vehicle => {
    const options =
      vehicle.roadRoute?.optimizationOptions || []

    const selectedKey = selectedRouteTypes[vehicle.id]

    return (
      options.find(option => option.key === selectedKey) ||
      options.find(option => option.key === 'fastest') ||
      options[0] ||
      null
    )
  }

  const formatDistance = metres => {
    if (metres == null || !Number.isFinite(Number(metres))) {
      return 'Not available'
    }

    return Number(metres) >= 1000
      ? `${(Number(metres) / 1000).toFixed(1)} km`
      : `${Math.round(Number(metres))} m`
  }

  const formatDuration = seconds => {
    if (seconds == null || !Number.isFinite(Number(seconds))) {
      return 'Not available'
    }

    const minutes = Math.round(Number(seconds) / 60)

    if (minutes >= 60) {
      return `${Math.floor(minutes / 60)} hr ${minutes % 60} min`
    }

    return `${minutes} min`
  }

  const formatGPSDateTime = timestamp => {
    if (!timestamp) return 'Not available'

    const date = new Date(timestamp)

    if (Number.isNaN(date.getTime())) {
      return 'Invalid timestamp'
    }

    return date.toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    })
  }

  const displayedRoutes = useMemo(() => {
    return routes.map(route => {
      const latestVehicle = vehicles.find(
        vehicle => String(vehicle.id) === String(route.id)
      )

      return {
        ...route,
        latitude: latestVehicle?.latitude ?? null,
        longitude: latestVehicle?.longitude ?? null,
        gps_updated_at: latestVehicle?.gps_updated_at ?? null,
      }
    })
  }, [routes, vehicles])

  const filteredRoutes = useMemo(() => {
    const searchValue = vehicleSearch.trim().toLowerCase()

    if (!searchValue) return displayedRoutes

    return displayedRoutes.filter(vehicle =>
      String(vehicle.registration_number || '')
        .toLowerCase()
        .includes(searchValue)
    )
  }, [displayedRoutes, vehicleSearch])

  const selectedVehicle = useMemo(() => {
    if (!selectedVehicleId) return null

    return displayedRoutes.find(
      vehicle => String(vehicle.id) === String(selectedVehicleId)
    ) || null
  }, [displayedRoutes, selectedVehicleId])

  const selectedOption = selectedVehicle
    ? getSelectedOption(selectedVehicle)
    : null

  const selectedMapRoutes = selectedVehicle
    ? [selectedVehicle]
    : []

  const selectedGPSAvailable = Boolean(
    selectedVehicle &&
    isValidGPS(
      selectedVehicle.latitude,
      selectedVehicle.longitude
    )
  )

  const mapDisplayRoutes = useMemo(() => {
    if (!selectedVehicle) return []

    return buildDisplayRoutes(
      selectedVehicle.roadRoute.optimizationOptions
    )
  }, [selectedVehicle])

  return (
    <section className="shipment-map-section">
      <div className="shipment-map-heading">
        <div>
          <h2>Vehicle GPS Tracking &amp; Route Map</h2>
          <p>
            Track an active assigned vehicle and compare all
            available optimized road routes.
          </p>
        </div>

        <button
          type="button"
          onClick={async () => {
            setLoading(true)
            await fetchAssignedVehicles()
            setLoading(false)
          }}
          disabled={loading || routeLoading}
        >
          {loading ? 'Loading...' : '↻ Refresh'}
        </button>
      </div>

      <div className="vehicle-map-info">
        <div className="vehicle-summary-item">
          <strong>{loading ? '...' : vehicles.length}</strong>
          <span>Active Assigned Vehicles</span>
        </div>

        <div className="vehicle-summary-divider" />

        <div className="vehicle-summary-item">
          <strong>{displayedRoutes.length}</strong>
          <span>Routes Calculated</span>
        </div>
      </div>

      {error && <p className="map-error">{error}</p>}

      {routeLoading && (
        <div className="map-loading-message">
          Calculating available optimized routes...
        </div>
      )}

      {!loading && vehicles.length === 0 && !error && (
        <p className="map-empty-message">
          No active or in-progress assigned vehicles found.
        </p>
      )}

      <div className="vehicle-selector-panel">
        <h3>Select Vehicle to Track</h3>

        <label htmlFor="vehicle-number-search">
          Search Vehicle Number
        </label>

        <input
          id="vehicle-number-search"
          type="search"
          placeholder="Search registration number"
          value={vehicleSearch}
          onChange={event => {
            setVehicleSearch(event.target.value)
            setSelectedVehicleId('')
          }}
        />

        <label htmlFor="assigned-vehicle-dropdown">
          Available Active Assigned Vehicles
        </label>

        <select
          id="assigned-vehicle-dropdown"
          value={selectedVehicleId}
          onChange={event =>
            setSelectedVehicleId(event.target.value)
          }
          disabled={
            loading ||
            routeLoading ||
            filteredRoutes.length === 0
          }
        >
          <option value="">
            {routeLoading
              ? 'Loading vehicle routes...'
              : filteredRoutes.length === 0
                ? 'No matching active assigned vehicles'
                : '-- Select a vehicle --'}
          </option>

          {filteredRoutes.map(vehicle => (
            <option key={vehicle.id} value={String(vehicle.id)}>
              {vehicle.registration_number} — Assignment #{vehicle.id}
              {' — '}
              {vehicle.trip_status || vehicle.status}
            </option>
          ))}
        </select>

        <p className="selector-help-text">
          Only vehicles with Active or In Progress assignments
          and successfully calculated routes are listed.
        </p>

        {selectedVehicle && (
          <button
            type="button"
            className="clear-vehicle-button"
            onClick={() => {
              setSelectedVehicleId('')
              setVehicleSearch('')
            }}
          >
            Clear Vehicle Selection
          </button>
        )}
      </div>

      {routeErrors.map(item => (
        <p className="map-error" key={item.assignmentId}>
          {item.vehicleNumber}: {item.message}
        </p>
      ))}

      {vehicleSearch.trim() !== '' &&
        filteredRoutes.length === 0 &&
        !routeLoading && (
          <p className="map-empty-message">
            No matching active vehicle route found. Check the
            registration number or assignment status.
          </p>
        )}

      {selectedVehicle && (
        <div className="selected-vehicle-details">
          <div className="selected-vehicle-heading">
            <div>
              <span className="section-eyebrow">VEHICLE DETAILS</span>
              <h3>{selectedVehicle.registration_number}</h3>
            </div>
            <span className="assignment-id-badge">
              Assignment #{selectedVehicle.id}
            </span>
          </div>

          <div className="vehicle-details-grid">
            <div>
              <span>Driver</span>
              <strong>
                {selectedVehicle.driver_name || 'Not available'}
              </strong>
            </div>

            <div>
              <span>Trip Status</span>
              <strong>
                {selectedVehicle.trip_status || selectedVehicle.status}
              </strong>
            </div>

            <div>
              <span>Pickup</span>
              <strong>
                {selectedVehicle.start?.place || 'Not available'}
              </strong>
            </div>

            <div>
              <span>Destination</span>
              <strong>
                {selectedVehicle.destination?.place || 'Not available'}
              </strong>
            </div>
          </div>
        </div>
      )}

      <div className="map-title-row">
        <div>
          <h3>Live Vehicle Tracking Map</h3>
          <p>
            All available route categories are displayed in
            separate colors.
          </p>
        </div>

        {selectedVehicle && (
          <span className="map-route-count">
            {mapDisplayRoutes.length} / 4 route categories displayed
          </span>
        )}
      </div>

      <MapContainer
        center={[17.3850, 78.4867]}
        zoom={7}
        scrollWheelZoom={true}
        className="shipment-map"
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />

        <FitRoutes vehicles={selectedMapRoutes} />

        {selectedVehicle && selectedGPSAvailable && (
          <CircleMarker
            center={[
              selectedVehicle.latitude,
              selectedVehicle.longitude,
            ]}
            radius={11}
            pathOptions={{
              color: '#ffffff',
              fillColor: '#f59e0b',
              fillOpacity: 1,
              weight: 3,
            }}
          >
            <Popup>
              <strong>Actual GPS Position</strong>
              <br />
              Vehicle: {selectedVehicle.registration_number}
              <br />
              Latitude: {selectedVehicle.latitude}
              <br />
              Longitude: {selectedVehicle.longitude}
              <br />
              GPS Last Updated:
              <br />
              {formatGPSDateTime(selectedVehicle.gps_updated_at)}
            </Popup>
          </CircleMarker>
        )}

        {selectedVehicle && (
          <>
            {mapDisplayRoutes.map(option => {
              const isSelected =
                option.key === selectedOption?.key

              return (
                <Polyline
                  key={`${selectedVehicle.id}-${option.key}`}
                  positions={option.displayCoordinates}
                  pathOptions={{
                    color: option.color,
                    weight: isSelected ? 8 : 6,
                    opacity: 1,
                    dashArray: option.dashArray || undefined,
                    lineCap: 'round',
                    lineJoin: 'round',
                  }}
                >
                  <Tooltip sticky>
                    <strong>{option.label}</strong>
                    <br />
                    Distance: {formatDistance(option.distance_meters)}
                    <br />
                    Estimated Time:{' '}
                    {formatDuration(option.duration_seconds)}
                    <br />
                    {isSelected ? 'Currently selected' : 'Alternative route'}
                  </Tooltip>

                  <Popup>
                    <strong>{option.label}</strong>
                    <br />
                    Vehicle: {selectedVehicle.registration_number}
                    <br />
                    Distance: {formatDistance(option.distance_meters)}
                    <br />
                    Estimated Time:{' '}
                    {formatDuration(option.duration_seconds)}
                    <br />
                    Status: {isSelected ? 'Selected' : 'Alternative'}
                    <br />
                    Backend Route Number: {option.route_number ?? 'Not provided'}
                  </Popup>
                </Polyline>
              )
            })}

            <CircleMarker
              center={[
                selectedVehicle.start.latitude,
                selectedVehicle.start.longitude,
              ]}
              radius={9}
              pathOptions={{
                color: '#ffffff',
                fillColor: '#16a34a',
                fillOpacity: 1,
                weight: 2,
              }}
            >
              <Popup>
                <strong>Pickup Location</strong>
                <br />
                {selectedVehicle.start.place}
              </Popup>
            </CircleMarker>

            <CircleMarker
              center={[
                selectedVehicle.destination.latitude,
                selectedVehicle.destination.longitude,
              ]}
              radius={9}
              pathOptions={{
                color: '#ffffff',
                fillColor: '#dc2626',
                fillOpacity: 1,
                weight: 2,
              }}
            >
              <Popup>
                <strong>Destination</strong>
                <br />
                {selectedVehicle.destination.place}
              </Popup>
            </CircleMarker>
          </>
        )}
      </MapContainer>

      {!selectedVehicle && (
        <p className="map-empty-message map-selection-message">
          Select an active assigned vehicle above to display its
          pickup, destination, GPS position, and optimized routes.
        </p>
      )}

      <div className="vehicle-map-legend">
        <div className="legend-heading">
          <h4>Map Legend</h4>
          <span>Route colors and markers</span>
        </div>

        <div className="legend-items">
          <span>
            <i className="legend-dot pickup-dot" />
            Pickup Location
          </span>

          <span>
            <i className="legend-dot destination-dot" />
            Destination
          </span>

          <span>
            <i className="legend-dot gps-dot" />
            Actual Vehicle GPS
          </span>

          {ROUTE_OPTIONS.map(option => (
            <span key={option.key}>
              <i
                className={`route-legend-line ${
                  option.dashArray ? 'route-legend-dashed' : ''
                }`}
                style={{
                  backgroundColor: option.color,
                  borderColor: option.color,
                  borderStyle: option.dashArray ? 'dashed' : 'solid',
                }}
              />
              {option.label}
            </span>
          ))}
        </div>
      </div>

      {selectedVehicle && (
        <>
          <div className="route-results-heading">
            <div>
              <span className="section-eyebrow">ROUTE COMPARISON</span>
              <h3>Route Optimization Results</h3>
              <p>
                Compare the available routes and select the route
                you want to highlight on the map.
              </p>
            </div>

            <span className="route-category-count">
              {selectedVehicle.roadRoute.optimizationOptions.length} / 4
              Categories
            </span>
          </div>

          <div className="route-selection-panel">
            <label htmlFor="preferred-route-dropdown">
              Select Preferred Route
            </label>

            <select
              id="preferred-route-dropdown"
              value={selectedOption?.key || ''}
              onChange={event =>
                selectRoute(selectedVehicle.id, event.target.value)
              }
            >
              {ROUTE_OPTIONS.map(definition => {
                const available =
                  selectedVehicle.roadRoute.optimizationOptions.some(
                    option => option.key === definition.key
                  )

                return (
                  <option
                    key={definition.key}
                    value={definition.key}
                    disabled={!available}
                  >
                    {definition.label}
                    {!available ? ' (Unavailable)' : ''}
                  </option>
                )
              })}
            </select>

            <p>
              Selecting a route highlights it on the map. All
              available route colors remain visible.
            </p>
          </div>

          <div className="route-results-grid">
            {ROUTE_OPTIONS.map(definition => {
              const option =
                selectedVehicle.roadRoute.optimizationOptions.find(
                  item => item.key === definition.key
                )

              const isSelected =
                selectedOption?.key === definition.key

              return (
                <article
                  className={`route-result-card ${
                    isSelected ? 'route-result-selected' : ''
                  } ${!option ? 'route-result-unavailable' : ''}`}
                  key={definition.key}
                  style={{
                    '--route-color': definition.color,
                  }}
                >
                  <div className="route-result-top">
                    <div className="route-result-title">
                      <span className="route-color-indicator" />
                      <h4>{definition.label}</h4>
                    </div>

                    {isSelected && (
                      <span className="selected-route-badge">
                        Selected
                      </span>
                    )}
                  </div>

                  <p className="route-result-description">
                    {definition.description}
                  </p>

                  {option ? (
                    <>
                      <div className="route-metric-grid">
                        <div className="route-metric">
                          <span>Distance</span>
                          <strong>
                            {formatDistance(option.distance_meters)}
                          </strong>
                        </div>

                        <div className="route-metric">
                          <span>Estimated Time</span>
                          <strong>
                            {formatDuration(option.duration_seconds)}
                          </strong>
                        </div>
                      </div>

                      {definition.key === 'fuel_efficient' && (
                        <div className="fuel-score">
                          <span>Relative Efficiency Score</span>
                          <strong>
                            {Number.isFinite(
                              Number(option.fuel_efficiency_score)
                            )
                              ? Number(
                                  option.fuel_efficiency_score
                                ).toFixed(2)
                              : 'Not available'}
                          </strong>
                        </div>
                      )}

                      <button
                        type="button"
                        className={`route-select-button ${
                          isSelected ? 'route-selected-button' : ''
                        }`}
                        onClick={() =>
                          selectRoute(
                            selectedVehicle.id,
                            definition.key
                          )
                        }
                        disabled={isSelected}
                      >
                        {isSelected
                          ? 'Currently Selected'
                          : 'Select This Route'}
                      </button>
                    </>
                  ) : (
                    <div className="route-unavailable-message">
                      This category is not available from the returned
                      road routes.
                    </div>
                  )}
                </article>
              )
            })}
          </div>

          <div className="gps-information-panel">
            <div className="gps-panel-heading">
              <div>
                <span className="section-eyebrow">VEHICLE LOCATION</span>
                <h3>Actual GPS Information</h3>
              </div>

              <span
                className={`gps-status-badge ${
                  selectedGPSAvailable
                    ? 'gps-status-available'
                    : 'gps-status-missing'
                }`}
              >
                <i />
                {selectedGPSAvailable
                  ? 'Coordinates Available'
                  : 'GPS Unavailable'}
              </span>
            </div>

            <div className="gps-details-grid">
              <div className="gps-detail">
                <span>Vehicle Number</span>
                <strong>
                  {selectedVehicle.registration_number}
                </strong>
              </div>

              <div className="gps-detail">
                <span>Latitude</span>
                <strong>
                  {selectedGPSAvailable
                    ? selectedVehicle.latitude.toFixed(6)
                    : 'Not available'}
                </strong>
              </div>

              <div className="gps-detail">
                <span>Longitude</span>
                <strong>
                  {selectedGPSAvailable
                    ? selectedVehicle.longitude.toFixed(6)
                    : 'Not available'}
                </strong>
              </div>

              <div className="gps-detail">
                <span>Last GPS Update</span>
                <strong>
                  {formatGPSDateTime(selectedVehicle.gps_updated_at)}
                </strong>
              </div>
            </div>

            {!selectedGPSAvailable && (
              <p className="gps-warning">
                The vehicle's current GPS coordinates are not available.
                Planned routes can still be displayed, but an actual
                vehicle position cannot be shown until GPS coordinates
                are received.
              </p>
            )}
          </div>
        </>
      )}

      <p className="map-note">
        Vehicle GPS coordinates refresh every 10 seconds. All four
        route categories are drawn with separate display offsets to
        make their colors visible. The offsets are visual only and
        do not change the routing service's original road geometry.
        Actual movement requires GPS coordinates from a GPS device
        or driver application. Traffic avoidance uses estimated
        road-profile speed, not verified live traffic. Fuel efficiency
        uses a relative distance-and-time score, not measured fuel
        consumption.
      </p>
    </section>
  )
}

export default ShipmentMap