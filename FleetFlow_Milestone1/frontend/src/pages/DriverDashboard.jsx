import { useCallback, useEffect, useState } from 'react'
import { ArrowRight, Clock3, MapPinned, Package, Truck } from 'lucide-react'
import { Link } from 'react-router-dom'
import api from '../api'
import Topbar from '../components/Topbar'
import { useAuth } from '../context/AuthContext'
import './role-access.css'

const activeStatuses = new Set(['Assigned', 'In Transit', 'Delayed'])
const dateKey = () => {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
}

export default function DriverDashboard() {
  const { user } = useAuth()
  const [shipments, setShipments] = useState([])
  const [attendance, setAttendance] = useState(null)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    try {
      const [shipmentResponse, attendanceResponse] = await Promise.all([
        api.get('/shipments'),
        api.get('/attendance/me', { params: { attendance_date: dateKey() } }),
      ])
      setShipments(shipmentResponse.data)
      setAttendance(attendanceResponse.data)
      setError('')
    } catch (requestError) {
      setError(requestError.response?.data?.detail || 'Unable to load your driver workspace.')
    }
  }, [])

  useEffect(() => {
    load()
    const interval = window.setInterval(load, 15000)
    return () => window.clearInterval(interval)
  }, [load])

  const activeShipments = shipments.filter(shipment => activeStatuses.has(shipment.status))
  const delayedShipments = activeShipments.filter(shipment => shipment.status === 'Delayed')
  const assignedVehicles = [...new Set(shipments.map(shipment => shipment.assigned_vehicle_name).filter(Boolean))]

  return <div className="page-content driver-portal-page">
    <Topbar title="Driver Workspace" subtitle="Your assigned deliveries, route progress, and attendance."/>
    {error && <div className="notice error" role="alert">{error}</div>}
    <section className="driver-welcome-card content-card glass-panel">
      <div><span>Welcome back</span><h2>{user?.full_name}</h2><p>Here is your current work at a glance.</p></div>
      <span className="driver-role-pill"><Truck size={15}/> Driver</span>
    </section>
    <section className="driver-portal-stats">
      <article className="content-card glass-panel"><span className="driver-stat-icon cyan"><Package size={18}/></span><div><strong>{activeShipments.length}</strong><small>Active deliveries</small></div></article>
      <article className="content-card glass-panel"><span className="driver-stat-icon orange"><Clock3 size={18}/></span><div><strong>{delayedShipments.length}</strong><small>Delayed deliveries</small></div></article>
      <article className="content-card glass-panel"><span className="driver-stat-icon green"><Truck size={18}/></span><div><strong>{assignedVehicles.length}</strong><small>Assigned vehicles</small></div></article>
      <article className="content-card glass-panel"><span className="driver-stat-icon purple"><Clock3 size={18}/></span><div><strong>{attendance?.status || '—'}</strong><small>Today's attendance</small></div></article>
    </section>
    <section className="content-card glass-panel driver-today-card">
      <div className="driver-section-heading"><div><h2>My active deliveries</h2><p>Only shipments assigned to your driver account are shown.</p></div><Link to="/shipments">All deliveries <ArrowRight size={15}/></Link></div>
      <div className="driver-delivery-list">
        {activeShipments.slice(0, 5).map(shipment => (
          <article key={shipment.id} className="driver-delivery-row">
            <Package size={17}/>
            <div><strong>{shipment.tracking_number}</strong><span>{shipment.origin_name} → {shipment.destination_name}</span></div>
            <span className={`shipment-status status-${shipment.status.toLowerCase().replaceAll(' ', '-')}`}>{shipment.status}</span>
            <small>{shipment.estimated_arrival ? new Date(shipment.estimated_arrival).toLocaleString() : 'No ETA'}</small>
          </article>
        ))}
        {!activeShipments.length && <div className="driver-empty-state">No active deliveries are assigned to you.</div>}
      </div>
    </section>
    <div className="driver-portal-actions">
      <Link to="/tracking" className="content-card glass-panel driver-action-card"><MapPinned size={20}/><span><strong>Live tracking</strong><small>Share GPS and update your delivery progress.</small></span><ArrowRight size={16}/></Link>
      <Link to="/attendance" className="content-card glass-panel driver-action-card"><Clock3 size={20}/><span><strong>My attendance</strong><small>{attendance?.checked_in_at ? 'View today’s check-in and check-out.' : 'Check in for your shift.'}</small></span><ArrowRight size={16}/></Link>
    </div>
  </div>
}
