import { useCallback, useEffect, useRef, useState } from 'react'
import { Clock3, LocateFixed, MapPinned, Radio, RadioTower, Route, Truck } from 'lucide-react'
import api from '../api'
import LiveShipmentMap from '../components/LiveShipmentMap'
import Topbar from '../components/Topbar'
import { useAuth } from '../context/AuthContext'
import './shipments.css'

const activeStatuses = new Set(['Assigned', 'In Transit', 'Delayed'])
const operationsRoles = new Set(['Administrator', 'Fleet Manager', 'Dispatcher'])
const formatDate = value => value ? new Date(value).toLocaleString() : 'No GPS update yet'
const mapLink = shipment => `https://www.google.com/maps/search/?api=1&query=${shipment.current_latitude},${shipment.current_longitude}`
const routeLink = shipment => {
  const query = new URLSearchParams({
    api: '1',
    origin: `${shipment.origin_latitude},${shipment.origin_longitude}`,
    destination: `${shipment.destination_latitude},${shipment.destination_longitude}`,
  })
  const waypoints = (shipment.stops || []).map(stop => `${stop.latitude},${stop.longitude}`).join('|')
  if (waypoints) query.set('waypoints', waypoints)
  return `https://www.google.com/maps/dir/?${query.toString()}`
}

export default function Tracking() {
  const { user } = useAuth()
  const [shipments, setShipments] = useState([])
  const [insights, setInsights] = useState(null)
  const [error, setError] = useState('')
  const [connectionState, setConnectionState] = useState('connecting')
  const [optimizingId, setOptimizingId] = useState(null)
  const [routePreferences, setRoutePreferences] = useState({})
  const [sharing, setSharing] = useState(false)
  const [shareMessage, setShareMessage] = useState('')
  const [lastPosition, setLastPosition] = useState(null)
  const watchId = useRef(null)
  const lastSentAt = useRef(0)
  const shipmentsRef = useRef([])
  const isDriver = user?.role === 'Driver'
  const canOptimizeRoutes = operationsRoles.has(user?.role)

  const load = useCallback(async () => {
    try {
      const [shipmentResponse, insightResponse] = await Promise.all([
        api.get('/shipments'),
        api.get('/shipments/insights'),
      ])
      setShipments(shipmentResponse.data)
      shipmentsRef.current = shipmentResponse.data
      setInsights(insightResponse.data)
      setError('')
    } catch (requestError) {
      setError(requestError.response?.data?.detail || 'Unable to load live tracking data.')
    }
  }, [])

  const applyShipmentUpdate = useCallback(updatedShipment => {
    setShipments(current => {
      const exists = current.some(shipment => shipment.id === updatedShipment.id)
      const next = exists
        ? current.map(shipment => shipment.id === updatedShipment.id ? updatedShipment : shipment)
        : [updatedShipment, ...current]
      shipmentsRef.current = next
      return next
    })
  }, [])

  useEffect(() => {
    load()
    const timer = window.setInterval(load, 30000)
    let disposed = false
    let socket
    let retryTimer
    let retryDelay = 1000
    const heartbeat = window.setInterval(() => {
      if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify({ type: 'ping' }))
    }, 25000)

    function connect() {
      if (disposed) return
      const token = localStorage.getItem('fleetflow_token') || sessionStorage.getItem('fleetflow_token')
      if (!token) {
        setConnectionState('disconnected')
        return
      }
      setConnectionState('connecting')
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
      socket = new WebSocket(`${protocol}//${window.location.host}/api/ws/tracking`)
      socket.onopen = () => socket.send(JSON.stringify({ type: 'authenticate', token }))
      socket.onmessage = event => {
        let message
        try {
          message = JSON.parse(event.data)
        } catch {
          setError('Received an invalid live tracking update.')
          return
        }
        if (message.type === 'connected') {
          retryDelay = 1000
          setConnectionState('live')
        } else if (message.type === 'shipment_updated' && message.shipment) {
          applyShipmentUpdate(message.shipment)
          if (message.event !== 'location') {
            api.get('/shipments/insights')
              .then(response => setInsights(response.data))
              .catch(requestError => setError(requestError.response?.data?.detail || 'Unable to refresh delivery insights.'))
          }
        }
      }
      socket.onerror = () => socket.close()
      socket.onclose = () => {
        if (disposed) return
        setConnectionState('reconnecting')
        retryTimer = window.setTimeout(connect, retryDelay)
        retryDelay = Math.min(retryDelay * 2, 30000)
      }
    }

    connect()
    return () => {
      disposed = true
      window.clearInterval(timer)
      window.clearInterval(heartbeat)
      window.clearTimeout(retryTimer)
      socket?.close()
      if (watchId.current != null && navigator.geolocation) navigator.geolocation.clearWatch(watchId.current)
    }
  }, [applyShipmentUpdate, load])

  function stopSharing() {
    if (watchId.current != null && navigator.geolocation) navigator.geolocation.clearWatch(watchId.current)
    watchId.current = null
    setSharing(false)
    setShareMessage('Location sharing stopped.')
  }

  function startSharing() {
    if (!navigator.geolocation) {
      setShareMessage('This browser does not support GPS location sharing.')
      return
    }
    const activeShipments = shipmentsRef.current.filter(shipment => activeStatuses.has(shipment.status))
    if (!activeShipments.length) {
      setShareMessage('There are no active assigned shipments to update.')
      return
    }
    setShareMessage('Waiting for location permission…')
    watchId.current = navigator.geolocation.watchPosition(async position => {
      const now = Date.now()
      if (now - lastSentAt.current < 15000) return
      lastSentAt.current = now
      const { latitude, longitude, accuracy, speed, heading } = position.coords
      setLastPosition({ latitude, longitude, accuracy, recordedAt: new Date().toISOString() })
      const currentShipments = shipmentsRef.current.filter(shipment => activeStatuses.has(shipment.status))
      try {
        await Promise.all(currentShipments.map(shipment => api.post(`/shipments/${shipment.id}/location`, {
          latitude,
          longitude,
          accuracy_meters: accuracy,
          speed_kph: speed == null ? null : speed * 3.6,
          heading_degrees: heading,
        })))
        setShareMessage(`Location sent for ${currentShipments.length} active shipment${currentShipments.length === 1 ? '' : 's'}.`)
        await load()
      } catch (requestError) {
        setShareMessage(requestError.response?.data?.detail || 'Unable to send location update.')
      }
    }, locationError => {
      setShareMessage(locationError.message || 'Unable to read device location.')
      stopSharing()
    }, { enableHighAccuracy: true, maximumAge: 10000, timeout: 20000 })
    setSharing(true)
    setShareMessage('Live sharing is active while this page remains open.')
  }

  async function optimizeRoute(shipmentId) {
    setOptimizingId(shipmentId)
    setError('')
    try {
      const routePreference = routePreferences[shipmentId] || 'Fastest'
      const { data } = await api.post(`/shipments/${shipmentId}/optimize-route`, null, {
        params: { route_preference: routePreference },
      })
      applyShipmentUpdate(data)
    } catch (requestError) {
      setError(requestError.response?.data?.detail || 'Unable to calculate the best route.')
    } finally {
      setOptimizingId(null)
    }
  }

  const activeShipments = shipments.filter(shipment => activeStatuses.has(shipment.status))
  const locatedShipments = activeShipments.filter(shipment => shipment.current_latitude != null && shipment.current_longitude != null)

  return <div className="page-content shipment-page">
    <Topbar title="Live Tracking" subtitle="Monitor driver GPS reports, shipment progress and delivery risk."/>
    {error && <div className="notice error" role="alert">{error}</div>}
    {isDriver && <section className="content-card glass-panel gps-share-card">
      <div className="gps-share-copy">
        <span className="shipment-metric-icon cyan"><LocateFixed size={21}/></span>
        <div><h2>Share device location</h2><p>GPS is reported to your currently assigned active shipments every 15 seconds while this page is open.</p></div>
      </div>
      <button className={`primary-button ${sharing ? 'stop-share-button' : ''}`} onClick={sharing ? stopSharing : startSharing}>
        {sharing ? <Radio size={17}/> : <RadioTower size={17}/>} {sharing ? 'Stop sharing' : 'Start live sharing'}
      </button>
      {(shareMessage || lastPosition) && <div className="gps-share-status" role="status">
        <span>{shareMessage}</span>
        {lastPosition && <small>Device: {lastPosition.latitude.toFixed(5)}, {lastPosition.longitude.toFixed(5)} · ±{Math.round(lastPosition.accuracy)} m</small>}
      </div>}
    </section>}

    <section className="tracking-summary">
      <article className="shipment-metric glass-panel"><span className="shipment-metric-icon cyan"><Truck size={19}/></span><div><strong>{insights?.active_deliveries ?? '—'}</strong><small>Active deliveries</small></div></article>
      <article className="shipment-metric glass-panel"><span className="shipment-metric-icon green"><MapPinned size={19}/></span><div><strong>{locatedShipments.length}</strong><small>Active shipments with coordinates</small></div></article>
      <article className="shipment-metric glass-panel"><span className="shipment-metric-icon orange"><Clock3 size={19}/></span><div><strong>{insights?.delayed_deliveries ?? '—'}</strong><small>Delayed / overdue</small></div></article>
    </section>

    <section className="content-card glass-panel shipment-board live-map-card">
      <div className="section-title-row"><div><h2>Live shipment map</h2><p>Small pins show every shipment destination; colored lines show optimized best routes.</p></div><span className={`live-pill ${connectionState !== 'live' ? 'reconnecting' : ''}`} role="status"><i/> {connectionState === 'live' ? 'Live' : connectionState === 'connecting' ? 'Connecting' : connectionState === 'reconnecting' ? 'Reconnecting' : 'Offline'}</span></div>
      <LiveShipmentMap shipments={shipments}/>
    </section>

    <section className="content-card glass-panel shipment-board">
      <div className="section-title-row"><div><h2>Shipment locations</h2><p>Latest GPS reports · updates stream in real time</p></div><span className={`live-pill ${connectionState !== 'live' ? 'reconnecting' : ''}`}><i/> {connectionState === 'live' ? 'Live' : 'Reconnecting'}</span></div>
      <div className="tracking-list">
        {activeShipments.map(shipment => {
          const hasLocation = shipment.current_latitude != null && shipment.current_longitude != null
          return <article className="tracking-card" key={shipment.id}>
            <div className="tracking-card-icon"><Truck size={20}/></div>
            <div className="tracking-card-main">
              <div className="tracking-card-heading"><strong>{shipment.tracking_number}</strong><span className={`shipment-status status-${shipment.status.toLowerCase().replaceAll(' ', '-')}`}>{shipment.status}</span></div>
              <p>{shipment.origin_name} <span>→</span> {shipment.destination_name}</p>
              <small>{shipment.assigned_vehicle_name || 'No vehicle'} · Driver: {shipment.assigned_driver_name || 'Unassigned'}</small>
            </div>
            <div className="tracking-position">
              {hasLocation ? <>
                <strong>{shipment.current_latitude.toFixed(5)}, {shipment.current_longitude.toFixed(5)}</strong>
                <small>Updated {formatDate(shipment.location_updated_at)}</small>
                <a href={mapLink(shipment)} target="_blank" rel="noreferrer">Open location map</a>
              </> : <><strong>Waiting for GPS</strong><small>No location reported for this shipment</small></>}
              <div className="tracking-route-summary">
                <b><Route size={13}/> Best route</b>
                {shipment.route_distance_meters != null ? <>
                  <span>{(shipment.route_distance_meters / 1000).toFixed(1)} km{shipment.route_duration_seconds != null ? ` · ${Math.round(shipment.route_duration_seconds / 60)} min` : ''}</span>
                  {shipment.route_updated_at && <small>Updated {formatDate(shipment.route_updated_at)}</small>}
                  <a href={routeLink(shipment)} target="_blank" rel="noreferrer">Open planned route</a>
                </> : <small>No optimized route calculated yet</small>}
                {canOptimizeRoutes && <div className="tracking-route-controls">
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
                  <button type="button" className="tracking-route-button" disabled={optimizingId === shipment.id} onClick={() => optimizeRoute(shipment.id)}>
                    <Route size={14}/>{optimizingId === shipment.id ? 'Calculating route…' : shipment.route_updated_at ? 'Refresh route' : 'Calculate route'}
                  </button>
                </div>}
              </div>
            </div>
            <div className="tracking-eta"><b>ETA</b><span>{formatDate(shipment.estimated_arrival)}</span></div>
          </article>
        })}
        {!activeShipments.length && <div className="shipment-empty">No active deliveries to track.</div>}
      </div>
    </section>
  </div>
}
