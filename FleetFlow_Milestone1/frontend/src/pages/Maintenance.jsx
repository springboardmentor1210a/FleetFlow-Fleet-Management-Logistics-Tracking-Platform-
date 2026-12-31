import { useCallback, useEffect, useMemo, useState } from 'react'
import { AlertTriangle, Bell, Check, Clock, Download, Plus, Play, RefreshCw, Wrench, X } from 'lucide-react'
import api from '../api'
import Topbar from '../components/Topbar'
import { useAuth } from '../context/AuthContext'
import './maintenance.css'

const managementRoles = ['Administrator', 'Fleet Manager']
const maintenanceCategories = [
  'Oil Change',
  'Tire Replacement',
  'Engine Service',
  'Brake Service',
  'General Inspection',
  'Other',
]
const emptyForm = { vehicle_id: '', service_type: '', custom_service_type: '', scheduled_at: '', notes: '' }
const statusTone = {
  Scheduled: 'info',
  'In Progress': 'warning',
  Completed: 'success',
  Cancelled: 'neutral',
}
const formatDate = value => value ? new Date(value).toLocaleString() : 'Not set'
const csvEscape = value => `"${String(value ?? '').replaceAll('"', '""')}"`

export default function Maintenance() {
  const { user } = useAuth()
  const [vehicles, setVehicles] = useState([])
  const [schedules, setSchedules] = useState([])
  const [form, setForm] = useState(emptyForm)
  const [showForm, setShowForm] = useState(false)
  const [loading, setLoading] = useState(false)
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const canManage = managementRoles.includes(user?.role)

  const load = useCallback(async () => {
    if (!canManage) return
    setLoading(true)
    setError('')
    try {
      const [vehicleResponse, scheduleResponse] = await Promise.all([
        api.get('/vehicles'),
        api.get('/maintenance'),
      ])
      setVehicles(vehicleResponse.data)
      setSchedules(scheduleResponse.data)
    } catch (requestError) {
      setError(requestError.response?.data?.detail || 'Unable to load maintenance schedules.')
    } finally {
      setLoading(false)
    }
  }, [canManage])

  useEffect(() => { load() }, [load])

  const scheduledCount = useMemo(() => schedules.filter(schedule => schedule.status === 'Scheduled').length, [schedules])
  const inProgressCount = useMemo(() => schedules.filter(schedule => schedule.status === 'In Progress').length, [schedules])
  const overdueCount = useMemo(() => schedules.filter(schedule =>
    schedule.status === 'Scheduled' && new Date(schedule.scheduled_at) < new Date()).length, [schedules])
  const maintenanceAlerts = useMemo(() => {
    const now = Date.now()
    const nextWeek = now + 7 * 24 * 60 * 60 * 1000
    return schedules
      .filter(schedule => schedule.status === 'Scheduled' && new Date(schedule.scheduled_at).getTime() <= nextWeek)
      .map(schedule => ({
        ...schedule,
        overdue: new Date(schedule.scheduled_at).getTime() < now,
      }))
  }, [schedules])

  function updateForm(name, value) {
    setForm(previous => ({ ...previous, [name]: value }))
  }

  async function createSchedule(event) {
    event.preventDefault()
    const serviceType = form.service_type === 'Other'
      ? form.custom_service_type.trim()
      : form.service_type
    if (!serviceType || serviceType.length < 2) {
      setError(form.service_type === 'Other'
        ? 'Enter a custom maintenance category.'
        : 'Select a maintenance category.')
      return
    }
    setBusy('create')
    setError('')
    try {
      const { custom_service_type, ...scheduleDetails } = form
      await api.post('/maintenance', {
        ...scheduleDetails,
        vehicle_id: Number(scheduleDetails.vehicle_id),
        service_type: serviceType,
        scheduled_at: new Date(scheduleDetails.scheduled_at).toISOString(),
        notes: scheduleDetails.notes.trim() || null,
      })
      setForm(emptyForm)
      setShowForm(false)
      await load()
    } catch (requestError) {
      setError(requestError.response?.data?.detail || 'Unable to schedule maintenance.')
    } finally {
      setBusy('')
    }
  }

  async function changeStatus(schedule, status) {
    setBusy(schedule.id)
    setError('')
    try {
      await api.patch(`/maintenance/${schedule.id}`, { status })
      await load()
    } catch (requestError) {
      setError(requestError.response?.data?.detail || 'Unable to update maintenance status.')
    } finally {
      setBusy('')
    }
  }

  function exportMaintenanceReport() {
    const header = ['Vehicle ID', 'Registration', 'Vehicle type', 'Service type', 'Scheduled at', 'Status', 'Completed at', 'Notes']
    const rows = schedules.map(schedule => [
      schedule.vehicle_code,
      schedule.registration_number,
      schedule.vehicle_type,
      schedule.service_type,
      schedule.scheduled_at,
      schedule.status,
      schedule.completed_at,
      schedule.notes,
    ])
    const csv = [header, ...rows].map(row => row.map(csvEscape).join(',')).join('\n')
    const url = URL.createObjectURL(new Blob(['\ufeff', csv], { type: 'text/csv;charset=utf-8' }))
    const link = document.createElement('a')
    link.href = url
    link.download = `fleetflow-maintenance-${new Date().toISOString().slice(0, 10)}.csv`
    link.click()
    URL.revokeObjectURL(url)
  }

  if (!canManage) return <div className="page-content">
    <Topbar title="Maintenance" subtitle="Schedule and track vehicle service."/>
    <div className="notice error" role="alert">Only Administrators and Fleet Managers can manage maintenance schedules.</div>
  </div>

  return <div className="page-content">
    <Topbar title="Maintenance" subtitle="Schedule vehicle service and track work through completion."/>
    {error && <div className="notice error" role="alert">{error}</div>}
    <section className="maintenance-summary" aria-label="Maintenance summary">
      <article className="content-card glass-panel maintenance-summary-card"><span>Scheduled</span><strong>{scheduledCount}</strong></article>
      <article className="content-card glass-panel maintenance-summary-card"><span>In progress</span><strong>{inProgressCount}</strong></article>
      <article className="content-card glass-panel maintenance-summary-card"><span>Overdue</span><strong>{overdueCount}</strong></article>
    </section>
    <section className="content-card glass-panel maintenance-alerts" aria-label="Maintenance alerts">
      <div className="section-title-row">
        <div><h2><Bell size={20}/> Maintenance alerts</h2><p>Overdue service and work scheduled in the next 7 days.</p></div>
        <span className="maintenance-alert-count">{maintenanceAlerts.length} alert{maintenanceAlerts.length === 1 ? '' : 's'}</span>
      </div>
      {maintenanceAlerts.length ? <ul className="maintenance-alert-list">
        {maintenanceAlerts.map(schedule => <li key={schedule.id} className={schedule.overdue ? 'overdue' : ''}>
          {schedule.overdue ? <AlertTriangle size={17}/> : <Clock size={17}/>}
          <div><strong>{schedule.overdue ? 'Overdue maintenance' : 'Upcoming maintenance'} · {schedule.vehicle_code}</strong>
            <span>{schedule.service_type} · {formatDate(schedule.scheduled_at)} · {schedule.registration_number}</span></div>
        </li>)}
      </ul> : <p className="maintenance-alert-empty">No overdue or upcoming maintenance alerts.</p>}
    </section>
    <section className="content-card glass-panel operational-card maintenance-board">
      <div className="section-title-row">
        <div><h2><Wrench size={20}/> Maintenance schedule</h2><p>Plan vehicle service, start work, and record completion.</p></div>
        <div className="maintenance-toolbar">
          <button type="button" className="secondary-button" onClick={load} disabled={loading}><RefreshCw size={15}/>{loading ? 'Refreshing…' : 'Refresh'}</button>
          <button type="button" className="secondary-button" onClick={exportMaintenanceReport} disabled={!schedules.length}><Download size={15}/> Export report</button>
          <button type="button" className="primary-button" onClick={() => { setError(''); setForm(emptyForm); setShowForm(value => !value) }}>
            {showForm ? <X size={16}/> : <Plus size={16}/>} {showForm ? 'Close form' : 'Schedule service'}
          </button>
        </div>
      </div>
      {showForm && <form className="maintenance-form-card" onSubmit={createSchedule}>
        <h3>Schedule vehicle service</h3>
        <div className="maintenance-form-grid">
          <label>Vehicle<select required value={form.vehicle_id} onChange={event => updateForm('vehicle_id', event.target.value)}>
            <option value="">Select a vehicle</option>
            {vehicles.map(vehicle => <option key={vehicle.id} value={vehicle.id}>{vehicle.vehicle_id} · {vehicle.registration_number}</option>)}
          </select></label>
          <label>Maintenance category<select required value={form.service_type} onChange={event => updateForm('service_type', event.target.value)}>
            <option value="">Select a category</option>
            {maintenanceCategories.map(category => <option key={category} value={category}>{category}</option>)}
          </select></label>
          {form.service_type === 'Other' && <label className="maintenance-custom-category">Custom maintenance category<input required minLength="2" maxLength="100" value={form.custom_service_type} onChange={event => updateForm('custom_service_type', event.target.value)} placeholder="Enter maintenance category"/></label>}
          <label>Scheduled date and time<input required type="datetime-local" value={form.scheduled_at} onChange={event => updateForm('scheduled_at', event.target.value)}/></label>
          <label className="maintenance-notes-field">Notes (optional)<textarea maxLength="1000" rows="2" value={form.notes} onChange={event => updateForm('notes', event.target.value)} placeholder="Describe the planned work"/></label>
        </div>
        <div className="maintenance-form-actions"><button type="submit" className="primary-button" disabled={busy === 'create' || !vehicles.length}>{busy === 'create' ? 'Scheduling…' : 'Save schedule'}</button></div>
      </form>}
      <div className="table-scroll"><table className="data-table maintenance-table">
        <thead><tr><th>Vehicle</th><th>Service</th><th>Scheduled</th><th>Notes</th><th>Status</th><th>Actions</th></tr></thead>
        <tbody>
          {schedules.map(schedule => {
            const isOverdue = schedule.status === 'Scheduled' && new Date(schedule.scheduled_at) < new Date()
            return <tr key={schedule.id}>
              <td><strong className="strong-cell">{schedule.vehicle_code}</strong><small className="maintenance-subtext">{schedule.registration_number}</small></td>
              <td>{schedule.service_type}</td>
              <td>{formatDate(schedule.scheduled_at)}{isOverdue && <span className="maintenance-overdue">Overdue</span>}</td>
              <td className="maintenance-notes">{schedule.notes || '—'}</td>
              <td><span className={`status-badge ${statusTone[schedule.status] || 'neutral'}`}><i/>{schedule.status}</span></td>
              <td><div className="maintenance-actions">
                {schedule.status === 'Scheduled' && <>
                  <button type="button" className="secondary-button" disabled={busy === schedule.id} onClick={() => changeStatus(schedule, 'In Progress')}><Play size={14}/> Start</button>
                  <button type="button" className="secondary-button" disabled={busy === schedule.id} onClick={() => changeStatus(schedule, 'Cancelled')}><X size={14}/> Cancel</button>
                </>}
                {schedule.status === 'In Progress' && <button type="button" className="primary-button" disabled={busy === schedule.id} onClick={() => changeStatus(schedule, 'Completed')}><Check size={14}/> Complete</button>}
                {schedule.status === 'Completed' && <small className="maintenance-subtext">Completed {formatDate(schedule.completed_at)}</small>}
                {busy === schedule.id && <small className="maintenance-subtext">Updating…</small>}
              </div></td>
            </tr>
          })}
          {!schedules.length && <tr><td colSpan="6" className="empty-state">{loading ? 'Loading maintenance schedules…' : 'No maintenance schedules yet.'}</td></tr>}
        </tbody>
      </table></div>
    </section>
  </div>
}
