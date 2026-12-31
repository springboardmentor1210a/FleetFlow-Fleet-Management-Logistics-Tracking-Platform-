import { useEffect, useRef, useState, useCallback } from 'react'
import * as api from './api'

const locations = {
  Hyderabad: [17.385, 78.4867], Vijayawada: [16.5062, 80.648],
  Warangal: [17.9689, 79.5941], Bengaluru: [12.9716, 77.5946],
  Chennai: [13.0827, 80.2707], Mumbai: [19.076, 72.8777],
  Pune: [18.5204, 73.8567], Delhi: [28.6139, 77.209],
  Visakhapatnam: [17.6868, 83.2185], Nizamabad: [18.6725, 78.0941]
}
const choice = Object.keys(locations)
const emptyShipment = { shipment_id: '', origin: 'Hyderabad', destination: 'Vijayawada', weight_kg: 1000, priority: 'Normal' }
const dateLabel = d => d ? new Date(d).toLocaleString() : 'Not available'
const localDateInput = date => new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16)

function RoadMap({ path, start, end, current }) {
  const container = useRef(null)
  const instance = useRef(null)
  const overlays = useRef([])
  const [tilesAvailable, setTilesAvailable] = useState(true)
  useEffect(() => {
    const tryMap = () => {
      if (!container.current || !window.L || instance.current) return
      const L = window.L
      instance.current = L.map(container.current).setView([17.38, 78.48], 7)
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 18,
        attribution: '&copy; OpenStreetMap contributors' }).on('tileerror', () => setTilesAvailable(false)).addTo(instance.current)
    }
    tryMap()
    const id = setInterval(tryMap, 300)
    return () => { clearInterval(id); if (instance.current) { instance.current.remove(); instance.current = null } }
  }, [])
  useEffect(() => {
    if (!instance.current || !window.L) return
    const L = window.L
    overlays.current.forEach(layer => instance.current.removeLayer(layer)); overlays.current = []
    const add = layer => { layer.addTo(instance.current); overlays.current.push(layer) }
    if (path?.length) add(L.polyline(path.map(([lon,lat]) => [lat,lon]), { color: '#1277b8', weight: 5 }))
    if (start) add(L.circleMarker(start, { radius: 9, color: '#168763', fillOpacity: 1 }).bindPopup('Origin'))
    if (end) add(L.circleMarker(end, { radius: 9, color: '#df6b46', fillOpacity: 1 }).bindPopup('Destination'))
    if (current) add(L.circleMarker(current, { radius: 10, color: '#1b284e', fillColor: '#f8bf45', fillOpacity: 1 }).bindPopup('Live vehicle position'))
    const points = [...(start ? [start] : []), ...(end ? [end] : []), ...(current ? [current] : [])]
    if (points.length) instance.current.fitBounds(L.latLngBounds(points).pad(0.3), { maxZoom: 12 })
    setTimeout(() => instance.current?.invalidateSize(), 120)
  }, [path, start, end, current, tilesAvailable])
  return <div className="map-card"><div ref={container} className="road-map"/><p className="map-caption">Interactive map: origin (green), destination (orange), vehicle (yellow). {tilesAvailable ? 'Map tiles require internet.' : 'Map tile service unavailable. Tracking data remains available.'}</p></div>
}

export default function Logistics({ token, fleet, role, onFleetRefresh }) {
  const canManage = ['fleet_manager','dispatcher'].includes(role)
  const [shipments, setShipments] = useState([])
  const [trips, setTrips] = useState([])
  const [form, setForm] = useState(emptyShipment)
  const [selected, setSelected] = useState('')
  const [route, setRoute] = useState(null)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [live, setLive] = useState(false)
  const [auto, setAuto] = useState(false)
  const [departure, setDeparture] = useState(() => localDateInput(new Date(Date.now() + 600000)))
  const timer = useRef(null)
  const working = useRef(false)

  const refresh = useCallback(async () => {
    const [s, t] = await Promise.all([api.getShipments(token), api.getTrips(token)])
    setShipments(s); setTrips(t)
  }, [token])
  useEffect(() => { refresh().catch(e => setError(e.message)) }, [refresh])
  useEffect(() => {
    let closed = false; let socket; let reconnect
    const connect = () => {
      if (closed) return
      socket = new WebSocket(api.WS_URL)
      socket.onopen = () => { setLive(true); socket.send(JSON.stringify({ token })) }
      socket.onmessage = event => {
        const msg = JSON.parse(event.data)
        if (msg.type === 'trip_snapshot') {
          setShipments(previous => previous.map(s => {
            const trip = msg.trips.find(t => t.shipment_id === s.id)
            return trip && trip.status !== 'Scheduled' ? {...s,status:trip.status} : s
          }))
          setTrips(previous => previous.map(t => ({ ...t, ...(msg.trips.find(x => x.id === t.id) || {}) })))
        }
      }
      socket.onclose = () => { setLive(false); if (!closed) reconnect = setTimeout(connect, 5000) }
      socket.onerror = () => socket.close()
    }
    connect()
    return () => { closed = true; clearTimeout(reconnect); socket?.close() }
  }, [token])
  const [routeMode, setRouteMode] = useState('fastest')
  const currentTrip = trips.find(t => t.id === selected)
  const currentShipment = shipments.find(s => s.id === currentTrip?.shipment_id)
  useEffect(() => {
    if (!selected) return
    api.tripRoute(token, selected).then(setRoute).catch(e => setError(e.message))
  }, [token, selected])

  async function action(fn, success) {
    setBusy(true); setError(''); setNotice('')
    try { await fn(); await refresh(); await onFleetRefresh(); setNotice(success) }
    catch (e) { setError(e.message) }
    finally { setBusy(false) }
  }
  async function create(e) {
    e.preventDefault()
    const origin = locations[form.origin], destination = locations[form.destination]
    if (form.origin === form.destination) { setError('Origin and destination must differ'); return }
    await action(() => api.createShipment(token, { ...form, origin_lat: origin[0], origin_lon: origin[1], destination_lat: destination[0], destination_lon: destination[1], weight_kg: Number(form.weight_kg) }), 'Shipment created')
    setForm(emptyShipment)
  }
  async function preview() {
    const start = locations[form.origin], end = locations[form.destination]
    if (form.origin === form.destination) { setError('Choose different locations'); return }
    setBusy(true); setError('')
    try { setSelected(''); setRoute(await api.previewRoute(token, { start_lat: start[0], start_lon: start[1], end_lat: end[0], end_lon: end[1], mode: routeMode })) }
    catch (e) { setError(e.message) }
    finally { setBusy(false) }
  }
  async function step() {
    if (!selected || working.current) return
    working.current = true
    try { await api.simulateStep(token, selected); await refresh(); await onFleetRefresh() }
    catch (e) { setError(e.message); setAuto(false) }
    finally { working.current = false }
  }
  useEffect(() => {
    if (!auto || !selected || !currentTrip || !['In Transit','Delayed'].includes(currentTrip.status)) {
      clearInterval(timer.current); timer.current = null; setAuto(false); return
    }
    timer.current = setInterval(step, 1300)
    return () => clearInterval(timer.current)
  }, [auto, selected, currentTrip?.status, token])
  const pickedStart = currentShipment ? [currentShipment.origin_lat, currentShipment.origin_lon] : route?.geometry?.length ? [route.geometry[0][1],route.geometry[0][0]] : null
  const pickedEnd = currentShipment ? [currentShipment.destination_lat, currentShipment.destination_lon] : route?.geometry?.length ? [route.geometry.at(-1)[1],route.geometry.at(-1)[0]] : null
  const liveLocation = currentTrip?.current_lat != null ? [currentTrip.current_lat, currentTrip.current_lon] : null

  return <div className="logistics">
    <div className="heading"><div><span className="eyebrow">SHIPMENTS + TRACKING</span><h1>Logistics control</h1><p>{canManage ? 'Create consignments, assign vehicles, schedule trips and monitor movements.' : 'Review shipment status, routes and arrival estimates.'}</p></div><button className="outline" onClick={() => refresh().catch(e => setError(e.message))}>Refresh</button></div>
    <p className="live-label">{live ? '● Connected: WebSocket trip updates every 2 seconds' : '○ Tracking stream disconnected. Check the backend.'}</p>
    {error && <div className="alert error">{error}</div>}{notice && <div className="alert success">{notice}</div>}
    <section className="cards logistics-stats">
      <article className="metric"><span>Shipments</span><strong>{shipments.length}</strong></article>
      <article className="metric"><span>In transit</span><strong>{shipments.filter(s => ['In Transit','Delayed'].includes(s.status)).length}</strong></article>
      <article className="metric"><span>Delivered</span><strong>{shipments.filter(s => s.status === 'Delivered').length}</strong></article>
      <article className="metric"><span>Scheduled trips</span><strong>{trips.filter(t => t.status === 'Scheduled').length}</strong></article>
    </section>
    {canManage && <section className="panel"><div className="panel-heading"><div><h2>New shipment + route preview</h2><p>Select preset cities for reliable demo coordinates</p></div></div>
      <form className="vehicle-form" onSubmit={create}>
        <label>Shipment ID<input required placeholder="SH001" value={form.shipment_id} onChange={e => setForm({ ...form, shipment_id: e.target.value })}/></label>
        {['origin','destination'].map(field => <label key={field}>{field === 'origin' ? 'Origin' : 'Destination'}<select value={form[field]} onChange={e => setForm({ ...form, [field]: e.target.value })}>{choice.map(city => <option key={city}>{city}</option>)}</select></label>)}
        <label>Weight (kg)<input type="number" min="1" required value={form.weight_kg} onChange={e => setForm({ ...form, weight_kg: e.target.value })}/></label>
        <label>Priority<select value={form.priority} onChange={e => setForm({ ...form, priority: e.target.value })}>{['Low','Normal','High'].map(s => <option key={s}>{s}</option>)}</select></label>
        <div className="button-row"><button type="button" className="outline" disabled={busy} onClick={preview}>Preview route</button><button className="primary" disabled={busy}>Create shipment</button></div>
      </form></section>}
    <section className="panel"><div className="panel-heading"><div><h2>Shipment registry</h2><p>Assign only available vehicles with sufficient capacity</p></div><span className="pill">{shipments.length} records</span></div>
      <div className="table-scroll"><table><thead><tr><th>ID</th><th>Route</th><th>Weight</th><th>Priority</th><th>Status</th><th>Assigned vehicle</th><th>Action</th></tr></thead><tbody>
        {shipments.length === 0 && <tr><td colSpan="7" className="empty">No shipments yet.</td></tr>}
        {shipments.map(s => { const vehicle = fleet.find(v => v.id === s.vehicle_id); const trip = trips.find(t => t.shipment_id === s.id); return <tr key={s.id}>
          <td className="strong">{s.shipment_id}</td><td>{s.origin} → {s.destination}</td><td>{s.weight_kg} kg</td><td>{s.priority}</td><td><span className="badge">{s.status}</span></td><td>{vehicle?.vehicle_id || 'Unassigned'}</td>
          <td className="actions">{canManage && ['Created','Assigned'].includes(s.status) && !trip && <select aria-label={`Assign vehicle to ${s.shipment_id}`} value={vehicle?.vehicle_id || ''} disabled={busy} onChange={e => e.target.value && action(() => api.assignShipment(token, s.shipment_id, e.target.value), 'Vehicle assigned')}><option value="">Assign vehicle...</option>{fleet.filter(v => (v.status === 'Available' && v.capacity >= s.weight_kg) || v.id === s.vehicle_id).map(v => <option key={v.id} value={v.vehicle_id}>{v.vehicle_id}</option>)}</select>}
            {canManage && s.status === 'Assigned' && !trip && <button className="small-action" disabled={busy} onClick={() => action(() => api.scheduleTrip(token, s.shipment_id, new Date(departure).toISOString(), routeMode), 'Trip scheduled')}>Schedule trip</button>}
            {canManage && ['Created','Assigned'].includes(s.status) && <button className="small-action danger" disabled={busy} onClick={() => action(() => api.changeShipmentStatus(token, s.shipment_id, 'Cancelled'), 'Shipment cancelled')}>Cancel</button>}
            {canManage && s.status === 'In Transit' && <button className="small-action" disabled={busy} onClick={() => action(() => api.changeShipmentStatus(token, s.shipment_id, 'Delayed'), 'Marked delayed')}>Mark delayed</button>}
            {trip && <button className="small-action" onClick={() => setSelected(trip.id)}>Track</button>}
          </td></tr> })}
      </tbody></table></div>
      {canManage && <div className="schedule-row"><label>Route preference<select value={routeMode} onChange={e => setRouteMode(e.target.value)}><option value="fastest">Fastest</option><option value="shortest">Shortest</option><option value="traffic">Traffic avoidance</option><option value="eco">Fuel efficient</option></select></label><label>Scheduled departure time (local)<input type="datetime-local" value={departure} onChange={e => setDeparture(e.target.value)}/></label><span>Used when you click “Schedule trip” above.</span></div>}
    </section>
    <div className="two-columns"><section className="panel"><div className="panel-heading"><div><h2>{canManage ? 'Trips + GPS simulator' : 'Trip monitoring'}</h2><p>{canManage ? 'Simulation advances 5% per step' : 'Select a trip to view its progress.'}</p></div></div><div className="trip-list">
      {trips.length === 0 && <p className="empty">No scheduled trips.</p>}
      {trips.map(t => {const s = shipments.find(x => x.id === t.shipment_id);return <div key={t.id} className={'trip-row ' + (selected === t.id ? 'trip-selected':'')}>
        <button className="trip-picker" onClick={() => setSelected(t.id)}><strong>{s?.shipment_id || t.id.slice(0,8)}</strong><span>{t.status} · {t.progress}%</span><small>{t.routing_source}</small></button>
        {canManage && t.status === 'Scheduled' && <button disabled={busy} className="small-action" onClick={() => action(() => api.startTrip(token,t.id), 'Trip started')}>Start</button>}
      </div>})}
    </div>
      {currentTrip && <div className="trip-details"><p><strong>Status:</strong> {currentTrip.status} | <strong>Progress:</strong> {currentTrip.progress}%</p><p><strong>ETA:</strong> {dateLabel(currentTrip.estimated_arrival)}</p><p><strong>Scheduled:</strong> {dateLabel(currentTrip.scheduled_departure)}</p><p><strong>Route:</strong> {currentTrip.distance_km} km, {currentTrip.duration_minutes} min</p><p><strong>Data:</strong> {currentTrip.routing_source} · Traffic: {currentTrip.traffic_source}</p>
      {canManage && ['Stopped','Delayed'].includes(currentTrip.status) && <button className="outline" onClick={() => action(() => api.request('/api/trips/' + selected + '/resume', {token, method:'POST'}), 'Trip resumed')}>Resume trip</button>}
      {canManage && currentTrip.status === 'Stopped' && <button className="outline" onClick={() => action(() => api.request('/api/trips/' + selected + '/deliver', {token, method:'POST'}), 'Delivered')}>Confirm delivery</button>}
      {canManage && ['In Transit','Delayed'].includes(currentTrip.status) && <div className="button-row"><button className="outline" disabled={busy} onClick={() => action(async () => {
        const result = await api.request('/api/trips/' + selected + '/recalculate?mode=' + routeMode, {token, method:'POST'})
        setRoute(result)
      }, 'Route updated')}>Recalculate route</button><button className="outline" disabled={busy} onClick={() => action(
        () => api.request('/api/trips/' + selected + '/deliver', {token, method:'POST'}), 'Delivered')}>Confirm delivery</button><button className="primary" onClick={step}>Simulate next GPS point</button><button className="outline" onClick={() => setAuto(x => !x)}>{auto ? 'Stop auto simulation' : 'Auto simulate'}</button></div>}
      </div>}
      </section><section className="panel"><div className="panel-heading"><div><h2>Route + live vehicle map</h2><p>Road routing if provider is reachable; simulation clearly labeled</p></div></div>
      <RoadMap path={route?.geometry} start={pickedStart} end={pickedEnd} current={liveLocation}/>
      {route && <div className="route-info"><strong>{route.distance_km} km · {route.duration_minutes} min</strong><span>Routing: {route.routing_source} | Traffic: {route.traffic_source}</span>{route.warning && <p className="alert error">{route.warning}</p>}</div>}
      </section></div>
    <p className="disclaimer">Demo GPS uses simulated positions. ETA after movement uses straight-line distance at 40 km/h and is illustrative. Live traffic is only available when TomTom is configured. The OSRM demo service may be temporarily unavailable.</p>
  </div>
}
