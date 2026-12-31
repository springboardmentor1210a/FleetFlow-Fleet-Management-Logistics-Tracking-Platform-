import { useEffect, useState } from 'react'
import { Activity, ArrowRight, ArrowUpRight, BadgeCheck, CarFront, CircleCheck, Clock3, Fuel, MapPinned, Package, Truck, Wrench } from 'lucide-react'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Link } from 'react-router-dom'
import api from '../api'
import Topbar from '../components/Topbar'
import { useAuth } from '../context/AuthContext'
import DriverDashboard from './DriverDashboard'
import './dashboard.css'

const deliveryStatuses = ['Created', 'Assigned', 'In Transit', 'Delayed', 'Delivered', 'Cancelled']
const activeDeliveryStatuses = new Set(['Assigned', 'In Transit', 'Delayed'])
const formatDate = value => value ? new Date(value).toLocaleString() : 'ETA not set'

function getEtaState(shipment, now) {
  if (shipment.status === 'Delayed') return { label: 'Delayed', tone: 'overdue' }
  if (!shipment.estimated_arrival) return { label: 'No ETA', tone: 'neutral' }
  const minutesUntilEta = (new Date(shipment.estimated_arrival).getTime() - now) / 60000
  if (minutesUntilEta <= 0) return { label: 'Overdue', tone: 'overdue' }
  if (minutesUntilEta <= 60) return { label: 'Due soon', tone: 'warning' }
  return { label: 'On schedule', tone: 'success' }
}

function FleetDashboard() {
  const { user } = useAuth()
  const isAdmin = user?.role === 'Administrator'
  const isFleet = user?.role === 'Fleet Manager'
  const isDispatcher = user?.role === 'Dispatcher'
  const showFleet = isFleet || isAdmin
  const showLogistics = isDispatcher || isAdmin
  const [summary, setSummary] = useState(null)
  const [shipments, setShipments] = useState(null)
  const [vehicles, setVehicles] = useState(null)
  const [maintenanceSchedules, setMaintenanceSchedules] = useState([])
  const [fuelAnalytics, setFuelAnalytics] = useState(null)
  const [fuelRecords, setFuelRecords] = useState([])
  const [showFuelForm, setShowFuelForm] = useState(false)
  const [fuelForm, setFuelForm] = useState({ vehicle_id: '', liters: '', odometer_km: '', cost: '', recorded_at: '', notes: '' })
  const [fuelError, setFuelError] = useState('')
  const [fuelSaving, setFuelSaving] = useState(false)
  const canManageFuel = ['Administrator', 'Fleet Manager'].includes(user?.role)
  const [outcomeReadiness, setOutcomeReadiness] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!showFleet) return
    api.get('/maintenance').then(response => setMaintenanceSchedules(response.data)).catch(() => setMaintenanceSchedules([]))
  }, [showFleet])

  useEffect(() => {
    if (!canManageFuel) return
    api.get('/jobs/readiness')
      .then(response => setOutcomeReadiness(response.data))
      .catch(() => setOutcomeReadiness(null))
  }, [canManageFuel])

  useEffect(() => {
    let mounted = true

    async function loadSummary() {
      const requests = [
        api.get('/dashboard/summary'),
        api.get('/shipments/insights'),
        api.get('/shipments'),
        api.get('/vehicles'),
      ]
      if (canManageFuel) requests.push(api.get('/fuel/analytics'), api.get('/fuel'))
      const results = await Promise.allSettled(requests)
      if (!mounted) return

      const nextSummary = {}
      if (results[0].status === 'fulfilled') Object.assign(nextSummary, results[0].value.data)
      if (results[1].status === 'fulfilled') Object.assign(nextSummary, results[1].value.data)
      if (results[2].status === 'fulfilled') setShipments(results[2].value.data)
      if (results[3].status === 'fulfilled') setVehicles(results[3].value.data)
      if (results[4]?.status === 'fulfilled') setFuelAnalytics(results[4].value.data)
      if (results[5]?.status === 'fulfilled') setFuelRecords(results[5].value.data)
      if (Object.keys(nextSummary).length) setSummary(previous => ({ ...previous, ...nextSummary }))

      if (results.some(result => result.status === 'rejected')) {
        setError('Unable to load some dashboard data. Please try again.')
      } else {
        setError('')
      }
    }

    loadSummary()
    let refreshInterval = 8000
    try {
      const preferences = JSON.parse(localStorage.getItem('fleetflow_preferences') || '{}')
      refreshInterval = Number(preferences.refreshInterval || 8) * 1000
    } catch {
      refreshInterval = 8000
    }
    const interval = window.setInterval(loadSummary, refreshInterval)
    return () => {
      mounted = false
      window.clearInterval(interval)
    }
  }, [])

  const fleetStats = [
    { label: 'Active Vehicles', value: summary?.active_vehicles ?? '—', detail: 'Available for work', Icon: CarFront, color: 'green' },
    { label: 'Fleet Utilization', value: summary ? `${summary.fleet_utilization}%` : '—', detail: 'Active + in transit', Icon: BadgeCheck, color: 'orange' },
    { label: 'In Transit', value: summary?.in_transit_vehicles ?? '—', detail: 'Currently on trip', Icon: Package, color: 'purple' },
  ]
  const logisticsStats = [
    { label: 'Active Shipments', value: summary?.active_deliveries ?? '—', detail: 'Assigned or on the road', Icon: Package, color: 'cyan' },
    { label: 'Delayed Shipments', value: summary?.delayed_deliveries ?? '—', detail: 'Delayed or past ETA', Icon: Clock3, color: 'orange' },
    { label: 'Delivery Completion', value: shipments?.length ? `${Math.round((shipments.filter(item => item.status === 'Delivered').length / shipments.length) * 100)}%` : '—', detail: 'Completed shipments', Icon: CircleCheck, color: 'green' },
  ]
  const stats = showFleet && showLogistics ? [...fleetStats, ...logisticsStats] : showFleet ? fleetStats : logisticsStats

  const statuses = [
    { label: 'Active', count: summary?.active_vehicles, color: 'active-dot' },
    { label: 'In Transit', count: summary?.in_transit_vehicles, color: 'transit-dot' },
    { label: 'Maintenance', count: summary?.maintenance_vehicles, color: 'maintenance-dot' },
    { label: 'Idle', count: summary?.idle_vehicles, color: 'idle-dot' },
  ]

  const fuelTypes = Object.entries(summary?.fuel_type_distribution ?? {}).map(([fuelType, count]) => ({
    fuelType,
    count,
  }))
  const now = Date.now()
  const monitoredShipments = (shipments ?? [])
    .filter(shipment => activeDeliveryStatuses.has(shipment.status))
    .sort((left, right) => {
      const etaPriority = shipment => shipment.status === 'Delayed'
        ? Number.NEGATIVE_INFINITY
        : shipment.estimated_arrival
          ? new Date(shipment.estimated_arrival).getTime()
          : Number.POSITIVE_INFINITY
      return etaPriority(left) - etaPriority(right)
    })
    .slice(0, 6)
  const deliveredShipments = (shipments ?? []).filter(shipment => shipment.status === 'Delivered')
  const onTimeDelivered = deliveredShipments.filter(shipment =>
    shipment.delivered_at
    && shipment.estimated_arrival
    && new Date(shipment.delivered_at).getTime() <= new Date(shipment.estimated_arrival).getTime()
  )
  const optimizedRoutes = (shipments ?? []).filter(shipment => shipment.route_distance_meters != null)
  const totalRouteMeters = optimizedRoutes.reduce((total, shipment) => total + (shipment.route_distance_meters || 0), 0)
  const totalRouteSeconds = optimizedRoutes.reduce((total, shipment) => total + (shipment.route_duration_seconds || 0), 0)
  const averageRouteKm = optimizedRoutes.length ? totalRouteMeters / optimizedRoutes.length / 1000 : 0
  const averageRouteMinutes = optimizedRoutes.length ? totalRouteSeconds / optimizedRoutes.length / 60 : 0
  const deliveryCompletionRate = shipments?.length
    ? Math.round(deliveredShipments.length / shipments.length * 100)
    : 0
  const overallOnTimeRate = deliveredShipments.length
    ? Math.round(onTimeDelivered.length / deliveredShipments.length * 100)
    : 0

  const vehiclePerformance = (vehicles ?? []).map(vehicle => {
    const vehicleShipments = (shipments ?? []).filter(shipment =>
      shipment.assigned_vehicle_id === vehicle.id || shipment.assigned_vehicle_name === vehicle.vehicle_id
    )
    const active = vehicleShipments.filter(shipment =>
      ['Assigned', 'In Transit', 'Delayed'].includes(shipment.status)
    ).length
    const completed = vehicleShipments.filter(shipment => shipment.status === 'Delivered').length
    const assigned = active + completed
    const completionRate = assigned ? Math.round(completed / assigned * 100) : 0
    const score = vehicle.status === 'Active' ? 92 : vehicle.status === 'In Transit' ? 84 : vehicle.status === 'Maintenance' ? 68 : 76
    return { ...vehicle, active, completed, completionRate, score }
  }).sort((left, right) => right.completed - left.completed || right.active - left.active)

  async function saveFuelRecord(event) {
    event.preventDefault()
    setFuelSaving(true)
    setFuelError('')
    try {
      await api.post('/fuel', {
        vehicle_id: Number(fuelForm.vehicle_id),
        liters: Number(fuelForm.liters),
        odometer_km: Number(fuelForm.odometer_km),
        cost: Number(fuelForm.cost),
        recorded_at: new Date(fuelForm.recorded_at).toISOString(),
        notes: fuelForm.notes.trim() || null,
      })
      setFuelForm({ vehicle_id: '', liters: '', odometer_km: '', cost: '', recorded_at: '', notes: '' })
      setShowFuelForm(false)
      const [analyticsResponse, recordsResponse] = await Promise.all([api.get('/fuel/analytics'), api.get('/fuel')])
      setFuelAnalytics(analyticsResponse.data)
      setFuelRecords(recordsResponse.data)
    } catch (requestError) {
      setFuelError(requestError.response?.data?.detail || 'Unable to record fuel usage.')
    } finally {
      setFuelSaving(false)
    }
  }

  return <div className="page-content">
    <Topbar title={isAdmin ? 'Admin Dashboard' : isDispatcher ? 'Logistics Dashboard' : 'Fleet Dashboard'} subtitle={isAdmin ? 'Fleet, driver, shipment, maintenance, and system analytics.' : isDispatcher ? 'Monitor active shipments, delivery progress, routes, and ETAs.' : 'Monitor vehicle availability, utilization, fuel, and maintenance.'}/>
    {error && <div className="notice error" role="alert">{error}</div>}
    {(isAdmin || user?.role === 'Fleet Manager') && <div className="dispatch-shortcuts">
      <Link to="/dispatchers">Dispatcher Management</Link>
      <Link className="primary-button" to="/dispatchers?create=1">Create Dispatcher</Link>
    </div>}
    <section className="stats-grid">
      {stats.map(({ label, value, detail, Icon, color }) => (
        <article className="stat-card glass-panel" key={label}>
          <div className={`stat-icon ${color}`}><Icon size={24}/></div>
          <div className="stat-copy"><strong>{value}</strong><span>{label}</span><small>{detail}</small></div>
          <ArrowUpRight className="stat-arrow" size={17}/>
        </article>
      ))}
    </section>
    {showFleet && <section className="fleet-performance-card content-card glass-panel" aria-label="Fleet monitoring dashboard">
      <div className="fleet-performance-heading">
        <div><h2><BadgeCheck size={20}/> Fleet Monitoring</h2><p>Vehicle availability, status, and utilization</p></div>
        <span className="live-pill"><i/> Live</span>
      </div>
      <div className="fleet-performance-metrics">
        <article><span>Fleet utilization</span><strong>{summary ? `${summary.fleet_utilization}%` : '—'}</strong><small>{summary?.active_vehicles ?? 0} active · {summary?.in_transit_vehicles ?? 0} in transit</small></article>
        {isAdmin && <><article><span>Delivery completion</span><strong>{shipments ? `${deliveryCompletionRate}%` : '—'}</strong><small>{deliveredShipments.length} of {shipments?.length ?? 0} shipments</small></article>
        <article><span>On-time deliveries</span><strong>{deliveredShipments.length ? `${overallOnTimeRate}%` : '—'}</strong><small>{onTimeDelivered.length} delivered on schedule</small></article>
        <article><span>Average route</span><strong>{optimizedRoutes.length ? `${averageRouteKm.toFixed(1)} km` : '—'}</strong><small>{optimizedRoutes.length ? `${Math.round(averageRouteMinutes)} min estimated` : 'No routes optimized'}</small></article></>}
        {isAdmin && <><article><span>Driver performance</span><strong>{summary?.total_drivers ?? '—'}</strong><small>Active drivers</small></article>
        <article><span>Operational analytics</span><strong>{shipments?.length ?? '—'}</strong><small>Total shipments monitored</small></article></>}
      </div>
      <div className="fleet-performance-table-wrap">
        <div className="fleet-performance-table-heading"><strong>Vehicle performance ranking</strong><span>By completed assignments</span></div>
        <div className="fleet-performance-table">
          <div className="fleet-performance-table-row fleet-performance-table-head"><span>Vehicle</span><span>Status</span><span>Active</span><span>Completed</span><span>Completion</span><span>Score</span></div>
          {vehiclePerformance.slice(0, 6).map(vehicle => (
            <div className="fleet-performance-table-row" key={vehicle.id}>
              <span><strong>{vehicle.vehicle_id}</strong><small>{vehicle.registration_number}</small></span>
              <span><i className={`fleet-status-dot fleet-status-${vehicle.status.toLowerCase().replaceAll(' ', '-')}`}/>{vehicle.status}</span>
              <strong>{vehicle.active}</strong>
              <strong>{vehicle.completed}</strong>
              <span className="fleet-completion-bar"><i style={{ '--completion': `${vehicle.completionRate}%` }}/><small>{vehicle.completionRate}%</small></span>
              <strong>{vehicle.score}</strong>
            </div>
          ))}
          {vehicles && !vehiclePerformance.length && <div className="fleet-performance-empty">No vehicles registered.</div>}
          {!vehicles && <div className="fleet-performance-empty">Loading fleet performance…</div>}
        </div>
      </div>
    </section>}
    {showFleet && <section className="content-card glass-panel maintenance-panel" aria-label={isAdmin ? 'Maintenance analytics' : 'Maintenance schedules'}>
      <div className="card-heading"><div><h2><Wrench size={20}/>{isAdmin ? 'Maintenance Analytics' : 'Maintenance Schedules'}</h2><p>Scheduled and active vehicle maintenance</p></div><Link to="/maintenance">View maintenance <ArrowRight size={16}/></Link></div>
      <div className="delivery-status-counts">{['Scheduled', 'In Progress', 'Completed', 'Overdue'].map(status => {
        const count = status === 'Overdue'
          ? maintenanceSchedules.filter(item => item.status !== 'Completed' && new Date(item.scheduled_date) < new Date()).length
          : maintenanceSchedules.filter(item => item.status === status).length
        return <div className="delivery-status-count" key={status}><span>{status}</span><strong>{count}</strong></div>
      })}</div>
    </section>}
    {isAdmin && <section className="workflow-readiness-card content-card glass-panel" aria-label="System monitoring">
      <div className="workflow-readiness-heading">
        <div><h2><CircleCheck size={20}/> System Monitoring</h2><p>Operational service readiness</p></div>
        <span className={`workflow-readiness-state ${outcomeReadiness?.complete ? 'complete' : ''}`}>
          {outcomeReadiness ? (outcomeReadiness.complete ? 'Complete' : 'Action needed') : 'Checking'}
        </span>
      </div>
      <div className="workflow-readiness-grid">
        {[
          ['maintenance_and_drivers', 'Maintenance & drivers'],
          ['analytics_and_reporting', 'Analytics & reporting'],
          ['operational_monitoring', 'Operational monitoring'],
          ['end_to_end_workflows', 'End-to-end workflows'],
        ].map(([key, label]) => (
          <article key={key}>
            <span>{label}</span>
            <strong>{outcomeReadiness?.outcomes?.[key] ? 'Ready' : outcomeReadiness ? 'Incomplete' : 'Checking'}</strong>
          </article>
        ))}
      </div>
    </section>}
    {isFleet && <section className="fuel-monitoring-card content-card glass-panel" aria-label="Fuel consumption reports">
      <div className="fuel-monitoring-heading">
        <div><h2><Fuel size={20}/> Fuel Monitoring</h2><p>Fuel consumption, cost and vehicle efficiency</p></div>
        {canManageFuel && <button type="button" className="secondary-button" onClick={() => { setFuelError(''); setShowFuelForm(value => !value) }}>
          {showFuelForm ? 'Close form' : 'Record fuel'}
        </button>}
      </div>
      {showFuelForm && <form className="fuel-monitoring-form" onSubmit={saveFuelRecord}>
        <label>Vehicle<select required value={fuelForm.vehicle_id} onChange={event => setFuelForm(previous => ({ ...previous, vehicle_id: event.target.value }))}>
          <option value="">Select vehicle</option>
          {(vehicles ?? []).map(vehicle => <option key={vehicle.id} value={vehicle.id}>{vehicle.vehicle_id} · {vehicle.registration_number}</option>)}
        </select></label>
        <label>Liters<input required type="number" min="0.1" step="0.1" value={fuelForm.liters} onChange={event => setFuelForm(previous => ({ ...previous, liters: event.target.value }))}/></label>
        <label>Odometer (km)<input required type="number" min="0" step="0.1" value={fuelForm.odometer_km} onChange={event => setFuelForm(previous => ({ ...previous, odometer_km: event.target.value }))}/></label>
        <label>Total cost<input required type="number" min="0.01" step="0.01" value={fuelForm.cost} onChange={event => setFuelForm(previous => ({ ...previous, cost: event.target.value }))}/></label>
        <label>Recorded at<input required type="datetime-local" value={fuelForm.recorded_at} onChange={event => setFuelForm(previous => ({ ...previous, recorded_at: event.target.value }))}/></label>
        <label>Notes<input maxLength="500" value={fuelForm.notes} onChange={event => setFuelForm(previous => ({ ...previous, notes: event.target.value }))} placeholder="Optional"/></label>
        {fuelError && <div className="notice error fuel-form-error" role="alert">{fuelError}</div>}
        <button className="primary-button" type="submit" disabled={fuelSaving}>{fuelSaving ? 'Saving…' : 'Save fuel record'}</button>
      </form>}
      <div className="fuel-monitoring-metrics">
        <article><span>Total fuel</span><strong>{fuelAnalytics ? `${fuelAnalytics.total_liters} L` : '—'}</strong></article>
        <article><span>Total cost</span><strong>{fuelAnalytics ? `${fuelAnalytics.total_cost}` : '—'}</strong></article>
        <article><span>Average cost / L</span><strong>{fuelAnalytics ? `${fuelAnalytics.average_cost_per_liter}` : '—'}</strong></article>
        <article><span>Records</span><strong>{fuelAnalytics?.record_count ?? '—'}</strong></article>
      </div>
      <div className="fuel-monitoring-grid">
        <article>
          <strong>Fuel type usage</strong>
          <div className="fuel-type-list">
            {(fuelAnalytics?.fuel_type_distribution ?? []).map(item => {
              const maximum = Math.max(...(fuelAnalytics?.fuel_type_distribution ?? []).map(entry => entry.liters), 1)
              return <div key={item.fuel_type}><span>{item.fuel_type}</span><div><i style={{ width: `${(item.liters / maximum) * 100}%` }}/></div><strong>{item.liters} L</strong></div>
            })}
            {!fuelAnalytics?.fuel_type_distribution?.length && <p>No fuel records available.</p>}
          </div>
        </article>
        <article>
          <strong>Vehicle efficiency</strong>
          <div className="fuel-vehicle-list">
            {(fuelAnalytics?.vehicle_performance ?? []).slice(0, 5).map(item => (
              <div key={item.vehicle_id}><span><b>{item.vehicle_code}</b><small>{item.fuel_type}</small></span><strong>{item.efficiency_km_per_liter == null ? '—' : `${item.efficiency_km_per_liter} km/L`}</strong></div>
            ))}
            {!fuelAnalytics?.vehicle_performance?.length && <p>No vehicle efficiency data available.</p>}
          </div>
        </article>
      </div>
      {fuelRecords.length > 0 && <div className="fuel-record-list">
        <div className="fuel-record-row fuel-record-head"><span>Vehicle</span><span>Fuel</span><span>Odometer</span><span>Cost</span><span>Recorded</span></div>
        {fuelRecords.slice(0, 5).map(record => <div className="fuel-record-row" key={record.id}>
          <span><b>{record.vehicle_code}</b><small>{record.registration_number}</small></span>
          <span>{record.liters} L · {record.fuel_type}</span><span>{record.odometer_km.toLocaleString()} km</span>
          <span>{record.cost}</span><span>{new Date(record.recorded_at).toLocaleString()}</span>
        </div>)}
      </div>}
    </section>}
    {showLogistics && <section className="content-card glass-panel delivery-monitor-card" aria-label="Delivery status tracking">
      <div className="delivery-monitor-heading">
        <div><h2><Package size={20}/> Delivery Status Monitoring</h2><p>Live shipment status and estimated-arrival alerts · refreshes every 8 seconds</p></div>
        <div className="delivery-monitor-links">
          <Link to="/tracking"><MapPinned size={16}/> Live tracking</Link>
          <Link to="/shipments">All shipments <ArrowRight size={16}/></Link>
        </div>
      </div>
      <div className="delivery-status-counts">
        {deliveryStatuses.map(status => (
          <div className={`delivery-status-count status-${status.toLowerCase().replaceAll(' ', '-')}`} key={status}>
            <span>{status}</span>
            <strong>{shipments ? shipments.filter(shipment => shipment.status === status).length : '—'}</strong>
          </div>
        ))}
      </div>
      <div className="delivery-alert-summary">
        <span className="delivery-alert overdue"><Clock3 size={15}/><strong>{summary?.delayed_deliveries ?? '—'}</strong> delayed / overdue</span>
        <span className="delivery-alert warning"><Clock3 size={15}/><strong>{summary?.due_next_hour ?? '—'}</strong> due within 1 hour</span>
        <span className="delivery-alert success"><MapPinned size={15}/><strong>{summary?.locations_reporting ?? '—'}</strong> reporting GPS</span>
      </div>
      <div className="fleet-performance-metrics">
        <article><span>Route performance</span><strong>{optimizedRoutes.length ? `${averageRouteKm.toFixed(1)} km` : '—'}</strong><small>{optimizedRoutes.length ? `${Math.round(averageRouteMinutes)} min average route time` : 'No optimized routes'}</small></article>
        <article><span>ETA analytics</span><strong>{summary?.due_next_hour ?? '—'}</strong><small>Shipments due in the next hour</small></article>
        <article><span>Delivery completion</span><strong>{shipments?.length ? `${deliveryCompletionRate}%` : '—'}</strong><small>{deliveredShipments.length} of {shipments?.length ?? 0} shipments</small></article>
        <article><span>On-time completion</span><strong>{deliveredShipments.length ? `${overallOnTimeRate}%` : '—'}</strong><small>{onTimeDelivered.length} delivered on time</small></article>
      </div>
      <div className="delivery-monitor-list">
        {monitoredShipments.map(shipment => {
          const etaState = getEtaState(shipment, now)
          const locationAgeMinutes = shipment.location_updated_at
            ? Math.max(0, Math.floor((now - new Date(shipment.location_updated_at).getTime()) / 60000))
            : null
          return <article className="delivery-monitor-row" key={shipment.id}>
            <div className="delivery-monitor-route">
              <strong>{shipment.tracking_number}</strong>
              <span>{shipment.origin_name} <i>→</i> {shipment.destination_name}</span>
              <small>{shipment.assigned_driver_name || 'Unassigned driver'}</small>
            </div>
            <span className={`delivery-eta-state ${etaState.tone}`}>{etaState.label}</span>
            <div className="delivery-monitor-eta"><b>ETA</b><span>{formatDate(shipment.estimated_arrival)}</span></div>
            <div className="delivery-monitor-location"><b>Last GPS</b><span>{locationAgeMinutes == null ? 'No update' : locationAgeMinutes < 15 ? `${locationAgeMinutes}m ago` : `Stale · ${locationAgeMinutes}m ago`}</span></div>
            <span className={`shipment-status status-${shipment.status.toLowerCase().replaceAll(' ', '-')}`}>{shipment.status}</span>
          </article>
        })}
        {shipments && !monitoredShipments.length && <div className="delivery-monitor-empty">No active deliveries to monitor.</div>}
        {!shipments && <div className="delivery-monitor-empty">Loading delivery statuses…</div>}
      </div>
    </section>}
    {showFleet && <section className="dashboard-grid">
      <article className="content-card glass-panel recent-card">
        <div className="card-heading">
          <div><h2><Activity size={20}/> Vehicle Status</h2><p>Current counts from the fleet registry</p></div>
        </div>
        <div className="status-list">
          {statuses.map(({ label, count, color }) => (
            <div key={label}><span className={`status-dot ${color}`}/><b>{label}</b><strong>{count ?? '—'}</strong></div>
          ))}
        </div>
      </article>
      <article className="content-card glass-panel chart-card">
        <div className="card-heading">
          <div><h2><Fuel size={20}/> Fleet Fuel Types</h2><p>Vehicle count by registered fuel type</p></div>
        </div>
        {fuelTypes.length
          ? <div className="chart-wrap">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={fuelTypes} layout="vertical" margin={{ top: 8, right: 18, left: 8, bottom: 0 }}>
                  <CartesianGrid stroke="rgba(164,204,255,.13)" horizontal={false}/>
                  <XAxis type="number" allowDecimals={false} stroke="#b9d0f5" tickLine={false} axisLine={false}/>
                  <YAxis type="category" dataKey="fuelType" width={76} stroke="#b9d0f5" tickLine={false} axisLine={false}/>
                  <Tooltip cursor={{ fill: 'rgba(164,204,255,.08)' }} contentStyle={{ background: '#102b5b', border: '1px solid #438eff', borderRadius: 12, color: '#fff' }}/>
                  <Bar dataKey="count" name="Vehicles" fill="#29c5ff" radius={[0, 6, 6, 0]}/>
                </BarChart>
              </ResponsiveContainer>
            </div>
          : <div className="chart-empty">No registered vehicles yet.</div>}
      </article>
      {isAdmin && <article className="content-card glass-panel performance-card">
        <div className="card-heading">
          <div><h2><CircleCheck size={20}/> Operations Snapshot</h2><p>Fleet utilization and operational counts</p></div>
        </div>
        <div className="performance-ring" style={{ '--progress': `${summary?.fleet_utilization ?? 0}%` }}>
          <div><strong>{summary?.fleet_utilization ?? 0}%</strong><small>Utilization</small></div>
        </div>
        <div className="performance-notes">
          <span><Clock3 size={17}/> {summary?.total_drivers ?? '—'} active drivers</span>
          <span><Wrench size={17}/> {summary?.maintenance_vehicles ?? '—'} vehicles in maintenance</span>
        </div>
      </article>}
    </section>}
  </div>
}

export default function Dashboard() {
  const { user } = useAuth()
  return user?.role === 'Driver' ? <DriverDashboard/> : <FleetDashboard/>
}
