import { useCallback, useEffect, useMemo, useState } from 'react'
import { ArrowUpRight, Clock3, MapPinned, Package, Plus, Route, Search, Truck, X } from 'lucide-react'
import api from '../api'
import Topbar from '../components/Topbar'
import { useAuth } from '../context/AuthContext'
import './shipments.css'

const operationsRoles = ['Administrator', 'Fleet Manager', 'Dispatcher']
const statusTransitions = {
  Created: ['Assigned', 'Cancelled'],
  Assigned: ['In Transit', 'Cancelled'],
  'In Transit': ['Delivered', 'Delayed'],
  Delayed: ['In Transit', 'Delivered', 'Cancelled'],
  Delivered: [],
  Cancelled: [],
}
const freshForm = () => ({
  tracking_number: '',
  package_description: '',
  weight_kg: '',
  origin_name: '',
  origin_latitude: '',
  origin_longitude: '',
  destination_name: '',
  destination_latitude: '',
  destination_longitude: '',
  assigned_driver_id: '',
  assigned_vehicle_id: '',
  scheduled_departure_at: '',
  estimated_arrival: '',
  stops: [],
})
const formatDate = value => value ? new Date(value).toLocaleString() : 'Not set'
const toDateTimeLocal = value => {
  if (!value) return ''
  const date = new Date(value)
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
}
const routeLink = shipment => {
  const origin = `${shipment.origin_latitude},${shipment.origin_longitude}`
  const destination = `${shipment.destination_latitude},${shipment.destination_longitude}`
  const waypoints = (shipment.stops || []).map(stop => `${stop.latitude},${stop.longitude}`).join('|')
  const query = new URLSearchParams({ api: '1', origin, destination })
  if (waypoints) query.set('waypoints', waypoints)
  return `https://www.google.com/maps/dir/?${query.toString()}`
}

export default function Shipments() {
  const { user } = useAuth()
  const [shipments, setShipments] = useState([])
  const [insights, setInsights] = useState(null)
  const [drivers, setDrivers] = useState([])
  const [vehicles, setVehicles] = useState([])
  const [search, setSearch] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [form, setForm] = useState(freshForm)
  const [scheduleDrafts, setScheduleDrafts] = useState({})
  const [routePreferences, setRoutePreferences] = useState({})
  const [error, setError] = useState('')
  const [busy, setBusy] = useState('')
  const isOperations = operationsRoles.includes(user?.role)

  const load = useCallback(async () => {
    try {
      const [shipmentResponse, insightResponse] = await Promise.all([
        api.get('/shipments'),
        api.get('/shipments/insights'),
      ])
      setShipments(shipmentResponse.data)
      setInsights(insightResponse.data)
      setError('')
    } catch (requestError) {
      setError(requestError.response?.data?.detail || 'Unable to load shipment monitoring data.')
    }
  }, [])

  useEffect(() => {
    load()
    const timer = window.setInterval(load, 8000)
    return () => window.clearInterval(timer)
  }, [load])

  useEffect(() => {
    if (!isOperations) return
    Promise.all([api.get('/users/drivers'), api.get('/vehicles')])
      .then(([driverResponse, vehicleResponse]) => {
        setDrivers(driverResponse.data)
        setVehicles(vehicleResponse.data)
      })
      .catch(requestError => setError(requestError.response?.data?.detail || 'Unable to load assignment options.'))
  }, [isOperations])

  const filteredShipments = useMemo(() => {
    const query = search.trim().toLowerCase()
    if (!query) return shipments
    return shipments.filter(shipment => [
      shipment.tracking_number,
      shipment.package_description,
      shipment.origin_name,
      shipment.destination_name,
      shipment.assigned_driver_name,
      shipment.status,
    ].some(value => value?.toLowerCase().includes(query)))
  }, [search, shipments])

  function updateForm(name, value) {
    setForm(previous => ({ ...previous, [name]: value }))
  }

  function updateStop(index, name, value) {
    setForm(previous => ({
      ...previous,
      stops: previous.stops.map((stop, stopIndex) => stopIndex === index ? { ...stop, [name]: value } : stop),
    }))
  }

  async function createShipment(event) {
    event.preventDefault()
    setError('')
    const locations = [
      ['origin', form.origin_latitude, form.origin_longitude],
      ['destination', form.destination_latitude, form.destination_longitude],
      ...form.stops.map((stop, index) => [`stop ${index + 1}`, stop.latitude, stop.longitude]),
    ]
    const missingLocation = locations.find(([, latitude, longitude]) =>
      latitude === '' || longitude === '' || !Number.isFinite(Number(latitude)) || !Number.isFinite(Number(longitude)))
    if (missingLocation) {
      setError(`Enter latitude and longitude for the ${missingLocation[0]} before creating the shipment.`)
      return
    }
    setBusy('create')
    const numericFields = [
      'origin_latitude',
      'origin_longitude',
      'destination_latitude',
      'destination_longitude',
    ]
    const payload = { ...form }
    numericFields.forEach(field => { payload[field] = Number(form[field]) })
    payload.weight_kg = form.weight_kg === '' ? null : Number(form.weight_kg)
    payload.assigned_driver_id = form.assigned_driver_id ? Number(form.assigned_driver_id) : null
    payload.assigned_vehicle_id = form.assigned_vehicle_id ? Number(form.assigned_vehicle_id) : null
    payload.scheduled_departure_at = form.scheduled_departure_at ? new Date(form.scheduled_departure_at).toISOString() : null
    payload.estimated_arrival = form.estimated_arrival ? new Date(form.estimated_arrival).toISOString() : null
    payload.stops = form.stops.map(stop => ({
      ...stop,
      latitude: Number(stop.latitude),
      longitude: Number(stop.longitude),
    }))
    if (!payload.tracking_number) delete payload.tracking_number
    try {
      await api.post('/shipments', payload)
      setForm(freshForm())
      setShowForm(false)
      await load()
    } catch (requestError) {
      setError(requestError.response?.data?.detail || 'Unable to create shipment.')
    } finally {
      setBusy('')
    }
  }

  async function optimizeRoute(shipmentId) {
    setBusy(`route-${shipmentId}`)
    setError('')
    try {
      const routePreference = routePreferences[shipmentId] || 'Fastest'
      await api.post(`/shipments/${shipmentId}/optimize-route`, null, {
        params: { route_preference: routePreference },
      })
      await load()
    } catch (requestError) {
      setError(requestError.response?.data?.detail || 'Unable to optimize this route.')
    } finally {
      setBusy('')
    }
  }

  async function changeStatus(shipmentId, nextStatus) {
    setBusy(`status-${shipmentId}`)
    setError('')
    try {
      await api.post(`/shipments/${shipmentId}/status`, { status: nextStatus })
      await load()
    } catch (requestError) {
      setError(requestError.response?.data?.detail || 'Unable to update shipment status.')
    } finally {
      setBusy('')
    }
  }

  async function changeAssignment(shipment, field, value) {
    setBusy(`assignment-${shipment.id}`)
    setError('')
    try {
      await api.patch(`/shipments/${shipment.id}`, { [field]: value ? Number(value) : null })
      await load()
    } catch (requestError) {
      setError(requestError.response?.data?.detail || 'Unable to update shipment assignment.')
    } finally {
      setBusy('')
    }
  }

  async function saveSchedule(shipment) {
    const draft = Object.prototype.hasOwnProperty.call(scheduleDrafts, shipment.id)
      ? scheduleDrafts[shipment.id]
      : toDateTimeLocal(shipment.scheduled_departure_at)
    setBusy(`schedule-${shipment.id}`)
    setError('')
    try {
      await api.patch(`/shipments/${shipment.id}`, {
        scheduled_departure_at: draft ? new Date(draft).toISOString() : null,
      })
      setScheduleDrafts(previous => {
        const next = { ...previous }
        delete next[shipment.id]
        return next
      })
      await load()
    } catch (requestError) {
      setError(requestError.response?.data?.detail || 'Unable to save trip schedule.')
    } finally {
      setBusy('')
    }
  }

  const metricCards = [
    { label: 'Active Deliveries', value: insights?.active_deliveries ?? '—', Icon: Truck, tone: 'cyan' },
    { label: 'Delivered Today', value: insights?.delivered_today ?? '—', Icon: Package, tone: 'green' },
    { label: 'Delayed / Overdue', value: insights?.delayed_deliveries ?? '—', Icon: Clock3, tone: 'orange' },
    { label: 'Due Within 1 Hour', value: insights?.due_next_hour ?? '—', Icon: ArrowUpRight, tone: 'purple' },
    { label: 'Reporting Locations', value: insights?.locations_reporting ?? '—', Icon: MapPinned, tone: 'cyan' },
    { label: 'On-time Rate', value: insights?.on_time_rate == null ? '—' : `${insights.on_time_rate}%`, Icon: Route, tone: 'green' },
  ]

  return <div className="page-content shipment-page">
    <Topbar title="Shipment Tracking" subtitle="Dispatch shipments, optimize routes and monitor delivery progress."/>
    <section className="shipment-metrics" aria-label="Delivery monitoring insights">
      {metricCards.map(({ label, value, Icon, tone }) => (
        <article className="shipment-metric glass-panel" key={label}>
          <span className={`shipment-metric-icon ${tone}`}><Icon size={19}/></span>
          <div><strong>{value}</strong><small>{label}</small></div>
        </article>
      ))}
    </section>

    <section className="content-card glass-panel shipment-board">
      <div className="section-title-row">
        <div><h2>Delivery Operations</h2><p>{insights?.total_shipments ?? 0} shipment records · refreshes every 8 seconds</p></div>
        {isOperations && <button className="primary-button add-button" onClick={() => { setError(''); setShowForm(value => !value) }}>
          {showForm ? <X size={18}/> : <Plus size={18}/>} {showForm ? 'Close Form' : 'New Shipment'}
        </button>}
      </div>
      {error && <div className="notice error" role="alert">{error}</div>}

      {showForm && <form className="shipment-form-card" onSubmit={createShipment}>
        <div className="shipment-form-heading"><h3>Create shipment</h3><span>Enter addresses and coordinates for road routing.</span></div>
        <div className="shipment-form-grid">
          <label>Tracking number (optional)<input value={form.tracking_number} onChange={event => updateForm('tracking_number', event.target.value.toUpperCase())} placeholder="Auto-generated if blank"/></label>
          <label>Package description<input required minLength="2" value={form.package_description} onChange={event => updateForm('package_description', event.target.value)} placeholder="e.g. Medical supplies"/></label>
          <label>Weight (kg)<input type="number" min="0" step="0.1" value={form.weight_kg} onChange={event => updateForm('weight_kg', event.target.value)} placeholder="Optional"/></label>
          <label>Scheduled departure<input type="datetime-local" value={form.scheduled_departure_at} onChange={event => updateForm('scheduled_departure_at', event.target.value)}/></label>
          <label>Estimated arrival<input type="datetime-local" value={form.estimated_arrival} onChange={event => updateForm('estimated_arrival', event.target.value)}/></label>
          <div className="coordinate-group">
            <label>Origin name<input required value={form.origin_name} onChange={event => updateForm('origin_name', event.target.value)} placeholder="Warehouse / address"/></label>
            <label>Latitude<input required type="number" step="any" min="-90" max="90" value={form.origin_latitude} onChange={event => updateForm('origin_latitude', event.target.value)} placeholder="e.g. 19.0760"/></label>
            <label>Longitude<input required type="number" step="any" min="-180" max="180" value={form.origin_longitude} onChange={event => updateForm('origin_longitude', event.target.value)} placeholder="e.g. 72.8777"/></label>
          </div>
          <div className="coordinate-group">
            <label>Destination name<input required value={form.destination_name} onChange={event => updateForm('destination_name', event.target.value)} placeholder="Delivery address"/></label>
            <label>Latitude<input required type="number" step="any" min="-90" max="90" value={form.destination_latitude} onChange={event => updateForm('destination_latitude', event.target.value)} placeholder="e.g. 12.9716"/></label>
            <label>Longitude<input required type="number" step="any" min="-180" max="180" value={form.destination_longitude} onChange={event => updateForm('destination_longitude', event.target.value)} placeholder="e.g. 77.5946"/></label>
          </div>
          {isOperations && <>
            <label>Assign driver<select value={form.assigned_driver_id} onChange={event => updateForm('assigned_driver_id', event.target.value)}><option value="">Unassigned</option>{drivers.map(driver => <option key={driver.id} value={driver.id}>{driver.full_name}</option>)}</select></label>
            <label>Assign vehicle<select value={form.assigned_vehicle_id} onChange={event => updateForm('assigned_vehicle_id', event.target.value)}><option value="">Unassigned</option>{vehicles.filter(vehicle => vehicle.status !== 'Maintenance').map(vehicle => <option key={vehicle.id} value={vehicle.id}>{vehicle.vehicle_id} · {vehicle.registration_number}</option>)}</select></label>
          </>}
        </div>
        <div className="shipment-stops-editor">
          <div><strong>Optional delivery stops</strong><button type="button" className="text-button" onClick={() => setForm(previous => ({ ...previous, stops: [...previous.stops, { name: '', latitude: '', longitude: '' }] }))}>Add stop</button></div>
          {form.stops.map((stop, index) => <div className="shipment-stop-row" key={index}>
            <input aria-label={`Stop ${index + 1} name`} required minLength="2" value={stop.name} onChange={event => updateStop(index, 'name', event.target.value)} placeholder={`Stop ${index + 1} name`}/>
            <input aria-label={`Stop ${index + 1} latitude`} required type="number" step="any" min="-90" max="90" value={stop.latitude} onChange={event => updateStop(index, 'latitude', event.target.value)} placeholder="Latitude"/>
            <input aria-label={`Stop ${index + 1} longitude`} required type="number" step="any" min="-180" max="180" value={stop.longitude} onChange={event => updateStop(index, 'longitude', event.target.value)} placeholder="Longitude"/>
            <button type="button" className="secondary-button" onClick={() => setForm(previous => ({ ...previous, stops: previous.stops.filter((_, stopIndex) => stopIndex !== index) }))}>Remove</button>
          </div>)}
        </div>
        <div className="shipment-form-actions"><button type="submit" className="primary-button" disabled={busy === 'create'}>{busy === 'create' ? 'Creating…' : 'Create Shipment'}</button></div>
      </form>}

      <label className="table-search shipment-search"><Search size={18}/><input value={search} onChange={event => setSearch(event.target.value)} placeholder="Search tracking number, route, driver or status"/><button type="button" onClick={() => setSearch('')} aria-label="Clear search"><X size={16}/></button></label>
      <div className="shipment-list">
        {filteredShipments.map(shipment => {
          const transitions = statusTransitions[shipment.status] || []
          const hasLocation = shipment.current_latitude != null && shipment.current_longitude != null
          return <article className="shipment-card" key={shipment.id}>
            <div className="shipment-card-top">
              <div><span className="shipment-tracking">{shipment.tracking_number}</span><p>{shipment.package_description}{shipment.weight_kg != null ? ` · ${shipment.weight_kg} kg` : ''}</p></div>
              <span className={`shipment-status status-${shipment.status.toLowerCase().replaceAll(' ', '-')}`}>{shipment.status}</span>
            </div>
            <div className="shipment-route-pair">
              <div><i className="route-dot origin-dot"/><span><small>ORIGIN</small><strong>{shipment.origin_name}</strong></span></div>
              <div className="route-line"/>
              <div><i className="route-dot destination-dot"/><span><small>DESTINATION</small><strong>{shipment.destination_name}</strong></span></div>
            </div>
            <div className="shipment-details">
              <span><b>Driver</b>{shipment.assigned_driver_name || 'Unassigned'}</span>
              <span><b>Vehicle</b>{shipment.assigned_vehicle_name || 'Unassigned'}</span>
              <span><b>Scheduled departure</b>{formatDate(shipment.scheduled_departure_at)}</span>
              <span><b>ETA{shipment.route_updated_at ? ' · Traffic' : ''}</b>{formatDate(shipment.estimated_arrival)}</span>
              <span><b>Last location</b>{hasLocation ? `${shipment.current_latitude.toFixed(5)}, ${shipment.current_longitude.toFixed(5)}` : 'Not reported'}</span>
              <span><b>Location updated</b>{formatDate(shipment.location_updated_at)}</span>
              <span><b>Stops</b>{shipment.stops?.length || 0}</span>
            </div>
            <div className="shipment-card-actions">
              {isOperations && !['Delivered', 'Cancelled'].includes(shipment.status) && <div className="trip-schedule-control">
                <label>Trip departure<input
                  type="datetime-local"
                  aria-label={`Scheduled departure for ${shipment.tracking_number}`}
                  value={Object.prototype.hasOwnProperty.call(scheduleDrafts, shipment.id)
                    ? scheduleDrafts[shipment.id]
                    : toDateTimeLocal(shipment.scheduled_departure_at)}
                  onChange={event => setScheduleDrafts(previous => ({ ...previous, [shipment.id]: event.target.value }))}
                /></label>
                <button className="secondary-button" disabled={busy === `schedule-${shipment.id}`} onClick={() => saveSchedule(shipment)}>
                  {busy === `schedule-${shipment.id}` ? 'Saving…' : 'Save schedule'}
                </button>
              </div>}
              {isOperations && <div className="route-preference-control">
                <label>Route option
                  <select
                    aria-label={`Route preference for ${shipment.tracking_number}`}
                    value={routePreferences[shipment.id] || shipment.route_preference || 'Fastest'}
                    onChange={event => setRoutePreferences(previous => ({ ...previous, [shipment.id]: event.target.value }))}
                  >
                    <option value="Shortest">Shortest Route</option>
                    <option value="Fastest">Fastest Route</option>
                    <option value="Traffic Avoidance">Traffic Avoidance</option>
                    <option value="Fuel Efficient">Fuel Efficient Route</option>
                  </select>
                </label>
                <button className="secondary-button" disabled={busy === `route-${shipment.id}`} onClick={() => optimizeRoute(shipment.id)}>
                  <Route size={16}/>{busy === `route-${shipment.id}` ? 'Calculating route…' : shipment.route_updated_at ? 'Refresh route' : 'Calculate route'}
                </button>
              </div>}
              {shipment.route_distance_meters != null && <span className="route-result">
                <Route size={14}/><strong>{shipment.route_preference || 'Traffic-aware'}</strong>
                {(shipment.route_distance_meters / 1000).toFixed(1)} km
                {shipment.route_duration_seconds != null && ` · ${Math.round(shipment.route_duration_seconds / 60)} min`}
                {shipment.estimated_arrival && <> · ETA {new Date(shipment.estimated_arrival).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</>}
                {shipment.route_updated_at && <small>Updated {formatDate(shipment.route_updated_at)}</small>}
              </span>}
              {(shipment.route_distance_meters != null || shipment.stops?.length) && <a className="secondary-button" href={routeLink(shipment)} target="_blank" rel="noreferrer"><MapPinned size={16}/> {shipment.route_updated_at ? 'Open Planned Route' : 'Open Navigation'}</a>}
              {transitions.length > 0 && <select aria-label={`Update status for ${shipment.tracking_number}`} value="" disabled={busy === `status-${shipment.id}`} onChange={event => event.target.value && changeStatus(shipment.id, event.target.value)}>
                <option value="">Update status…</option>{transitions.map(next => <option key={next} value={next}>{next}</option>)}
              </select>}
              {isOperations && <select aria-label={`Assign driver for ${shipment.tracking_number}`} value={shipment.assigned_driver_id || ''} disabled={busy === `assignment-${shipment.id}`} onChange={event => changeAssignment(shipment, 'assigned_driver_id', event.target.value)}>
                <option value="">Unassigned driver</option>{drivers.map(driver => <option key={driver.id} value={driver.id}>{driver.full_name}</option>)}
              </select>}
            </div>
          </article>
        })}
        {!filteredShipments.length && <div className="shipment-empty">{search ? 'No shipments match your search.' : 'No shipments yet. Create a shipment to start tracking deliveries.'}</div>}
      </div>
    </section>
  </div>
}
