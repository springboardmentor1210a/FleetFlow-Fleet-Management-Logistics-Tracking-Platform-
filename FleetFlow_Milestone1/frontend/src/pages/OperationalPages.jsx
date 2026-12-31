import { useEffect, useMemo, useState } from 'react'
import { Bell, Clock3, Download, FileSpreadsheet, KeyRound, RotateCcw, Save, ShieldCheck, UserRound } from 'lucide-react'
import api from '../api'
import Topbar from '../components/Topbar'
import { useAuth } from '../context/AuthContext'
import './operational-pages.css'

const managementRoles = ['Administrator', 'Fleet Manager']
const formatDate = value => value ? new Date(value).toLocaleString() : 'Not set'

export default function OperationalPages({ mode }) {
  const { user } = useAuth()
  const [vehicles, setVehicles] = useState([])
  const [shipments, setShipments] = useState([])
  const [summary, setSummary] = useState(null)
  const [insights, setInsights] = useState(null)
  const [reportData, setReportData] = useState(null)
  const [exportBusy, setExportBusy] = useState('')
  const [period, setPeriod] = useState('30')
  const [shipmentStatus, setShipmentStatus] = useState('All')
  const [error, setError] = useState('')
  const canViewMaintenance = managementRoles.includes(user?.role)
  const [preferences, setPreferences] = useState(() => {
    const defaults = {
      refreshInterval: '8',
      emailNotifications: 'enabled',
      maintenanceAlerts: 'enabled',
      shipmentAlerts: 'enabled',
      timezone: 'Asia/Kolkata',
      dateFormat: 'local',
      compactRows: 'standard',
    }
    try { return { ...defaults, ...JSON.parse(localStorage.getItem('fleetflow_preferences') || '{}') } }
    catch { return defaults }
  })
  const [saved, setSaved] = useState('')
  const [passwordForm, setPasswordForm] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' })
  const [passwordError, setPasswordError] = useState('')
  const [passwordSaved, setPasswordSaved] = useState('')
  const [passwordBusy, setPasswordBusy] = useState(false)

  async function load() {
    setError('')
    try {
      const requests = [api.get('/vehicles')]
      if (mode === 'reports') {
        requests.push(api.get('/shipments'), api.get('/dashboard/summary'), api.get('/shipments/insights'))
      }
      const responses = await Promise.all(requests)
      setVehicles(responses[0].data)
      if (mode === 'reports') {
        setShipments(responses[1].data)
        setSummary(responses[2].data)
        setInsights(responses[3].data)
      }
    } catch (requestError) {
      setError(requestError.response?.data?.detail || 'Unable to load this module.')
    }
  }

  useEffect(() => { if (mode !== 'settings') load()   }, [mode, canViewMaintenance])
  useEffect(() => {
    if (mode !== 'reports') return undefined
    let active = true
    const days = period === 'All' ? 0 : Number(period)
    api.get('/reports/analytics', { params: { days } })
      .then(({ data }) => { if (active) setReportData(data) })
      .catch(requestError => {
        if (active) setError(requestError.response?.data?.detail || 'Unable to load report analytics.')
      })
    return () => { active = false }
  }, [mode, period])
  useEffect(() => {
    if (mode !== 'settings') return
    document.documentElement.dataset.rowDensity = preferences.compactRows
  }, [mode, preferences.compactRows])

  const filteredShipments = useMemo(() => {
    const now = Date.now()
    const periodDays = period === 'All' ? null : Number(period)
    return shipments.filter(shipment => {
      const periodMatches = periodDays === null
        || !shipment.created_at
        || new Date(shipment.created_at).getTime() >= now - periodDays * 24 * 60 * 60 * 1000
      const statusMatches = shipmentStatus === 'All' || shipment.status === shipmentStatus
      return periodMatches && statusMatches
    })
  }, [shipments, period, shipmentStatus])

  const shipmentStatusDistribution = useMemo(() => {
    const statuses = ['Created', 'Assigned', 'In Transit', 'Delayed', 'Delivered', 'Cancelled']
    return statuses.map(status => ({
      status,
      count: filteredShipments.filter(shipment => shipment.status === status).length,
    })).filter(item => item.count > 0)
  }, [filteredShipments])

  async function exportReports(format) {
    setExportBusy(format)
    setError('')
    try {
      const days = period === 'All' ? 0 : Number(period)
      const { data } = await api.get('/reports/export', {
        params: { format, days },
        responseType: 'blob',
      })
      const url = URL.createObjectURL(data)
      const link = document.createElement('a')
      link.href = url
      link.download = `fleetflow-reports-${new Date().toISOString().slice(0, 10)}.${format}`
      link.click()
      URL.revokeObjectURL(url)
    } catch (requestError) {
      setError(requestError.response?.data?.detail || `Unable to export ${format.toUpperCase()} report.`)
    } finally {
      setExportBusy('')
    }
  }

  function savePreferences(event) {
    event.preventDefault()
    localStorage.setItem('fleetflow_preferences', JSON.stringify(preferences))
    document.documentElement.dataset.rowDensity = preferences.compactRows
    setSaved('Preferences saved on this device.')
  }

  function updatePasswordField(field, value) {
    setPasswordError('')
    setPasswordSaved('')
    setPasswordForm(previous => ({ ...previous, [field]: value }))
  }

  async function changeDriverPassword(event) {
    event.preventDefault()
    setPasswordError('')
    setPasswordSaved('')
    if (passwordForm.newPassword !== passwordForm.confirmPassword) {
      setPasswordError('The new passwords do not match.')
      return
    }

    setPasswordBusy(true)
    try {
      await api.post('/auth/change-password', {
        current_password: passwordForm.currentPassword,
        new_password: passwordForm.newPassword,
      })
      setPasswordForm({ currentPassword: '', newPassword: '', confirmPassword: '' })
      setPasswordSaved('Your password has been changed.')
    } catch (requestError) {
      setPasswordError(requestError.response?.data?.detail || 'Unable to change your password.')
    } finally {
      setPasswordBusy(false)
    }
  }

  function resetPreferences() {
    const defaults = {
      refreshInterval: '8',
      emailNotifications: 'enabled',
      maintenanceAlerts: 'enabled',
      shipmentAlerts: 'enabled',
      timezone: 'Asia/Kolkata',
      dateFormat: 'local',
      compactRows: 'standard',
    }
    setPreferences(defaults)
    localStorage.setItem('fleetflow_preferences', JSON.stringify(defaults))
    delete document.documentElement.dataset.rowDensity
    setSaved('Default preferences restored.')
  }

  function updatePreference(name, value) {
    setSaved('')
    setPreferences(previous => ({ ...previous, [name]: value }))
  }

  if (mode === 'reports') return <div className="page-content">
    <Topbar title="Reports & Analytics" subtitle="Review fleet utilization, shipment operations, and vehicle maintenance."/>
    {error && <div className="notice error" role="alert">{error}</div>}
    <section className="analytics-toolbar glass-panel" aria-label="Operational analytics filters">
      <div>
        <strong>Operational analytics</strong>
        <span>Filter shipment activity and exports</span>
      </div>
      <div className="analytics-filter-controls">
        <label>Period
          <select value={period} onChange={event => setPeriod(event.target.value)}>
            <option value="7">Last 7 days</option>
            <option value="30">Last 30 days</option>
            <option value="90">Last 90 days</option>
            <option value="All">All time</option>
          </select>
        </label>
        <label>Status
          <select value={shipmentStatus} onChange={event => setShipmentStatus(event.target.value)}>
            <option>All</option>
            {['Created', 'Assigned', 'In Transit', 'Delayed', 'Delivered', 'Cancelled'].map(status => <option key={status}>{status}</option>)}
          </select>
        </label>
        <div className="analytics-export-controls" aria-label="Export reports">
          <button type="button" className="secondary-button" onClick={() => exportReports('pdf')} disabled={!!exportBusy}>
            <Download size={15}/>{exportBusy === 'pdf' ? 'Creating PDF…' : 'Export PDF'}
          </button>
          <button type="button" className="secondary-button" onClick={() => exportReports('xlsx')} disabled={!!exportBusy}>
            <FileSpreadsheet size={15}/>{exportBusy === 'xlsx' ? 'Creating Excel…' : 'Export Excel'}
          </button>
        </div>
      </div>
    </section>
    <div className="report-grid">
      <article className="content-card glass-panel report-card"><span>Total vehicles</span><strong>{reportData?.fleet_utilization.total_vehicles ?? summary?.total_vehicles ?? vehicles.length}</strong></article>
      <article className="content-card glass-panel report-card"><span>Fleet utilization</span><strong>{reportData ? `${reportData.fleet_utilization.utilization_percent}%` : '—'}</strong></article>
      <article className="content-card glass-panel report-card"><span>Fuel consumed</span><strong>{reportData?.fuel_report_available ? `${reportData.fuel_consumption.total_liters} L` : '—'}</strong></article>
      <article className="content-card glass-panel report-card"><span>On-time delivery rate</span><strong>{reportData?.delivery_performance.on_time_rate_percent == null ? '—' : `${reportData.delivery_performance.on_time_rate_percent}%`}</strong></article>
    </div>
    <section className="content-card glass-panel operational-card report-detail-card">
      <div className="section-title-row"><div><h2>Fleet Utilization Report</h2><p>Current utilization by vehicle operating status.</p></div></div>
      <div className="report-status-grid">
        {(reportData?.fleet_utilization.by_status || []).map(item => <article key={item.status}><span>{item.status}</span><strong>{item.count}</strong></article>)}
      </div>
      <div className="report-utilization-summary">
        <span>Utilization rate</span><strong>{reportData ? `${reportData.fleet_utilization.utilization_percent}%` : '—'}</strong>
        <small>Active or in-transit vehicles / total fleet</small>
      </div>
    </section>
    {canViewMaintenance && <section className="content-card glass-panel operational-card report-detail-card">
      <div className="section-title-row"><div><h2>Fuel Consumption Report</h2><p>Fuel records for the selected reporting period.</p></div></div>
      <div className="indicator-list report-fuel-summary">
        <div><span>Fuel records</span><strong>{reportData?.fuel_consumption.record_count ?? '—'}</strong></div>
        <div><span>Total consumed</span><strong>{reportData ? `${reportData.fuel_consumption.total_liters} L` : '—'}</strong></div>
        <div><span>Total cost</span><strong>{reportData ? reportData.fuel_consumption.total_cost.toLocaleString(undefined, { style: 'currency', currency: 'INR' }) : '—'}</strong></div>
      </div>
      <div className="table-scroll"><table className="data-table"><thead><tr><th>Vehicle</th><th>Fuel</th><th>Fills</th><th>Liters</th><th>Cost</th><th>Distance</th><th>Efficiency</th></tr></thead><tbody>
        {(reportData?.fuel_consumption.by_vehicle || []).map(row => <tr key={row.vehicle_code}>
          <td><strong className="strong-cell">{row.vehicle_code}</strong><small className="maintenance-report-subtext">{row.registration_number}</small></td>
          <td>{row.fuel_type}</td><td>{row.fill_count}</td><td>{row.liters} L</td>
          <td>{row.cost.toLocaleString(undefined, { style: 'currency', currency: 'INR' })}</td>
          <td>{row.distance_km} km</td><td>{row.efficiency_km_per_liter == null ? '—' : `${row.efficiency_km_per_liter} km/L`}</td>
        </tr>)}
        {!reportData?.fuel_consumption.by_vehicle?.length && <tr><td colSpan="7" className="empty-state">No fuel records for this period.</td></tr>}
      </tbody></table></div>
    </section>}
    {canViewMaintenance && <section className="content-card glass-panel operational-card report-detail-card">
      <div className="section-title-row"><div><h2>Driver Performance Report</h2><p>Delivery completion, punctuality, and attendance in the selected period.</p></div></div>
      <div className="table-scroll"><table className="data-table"><thead><tr><th>Driver ID</th><th>Driver</th><th>Assigned</th><th>Delivered</th><th>On-time rate</th><th>Attendance</th></tr></thead><tbody>
        {(reportData?.driver_performance || []).map(row => <tr key={row.driver_id}>
          <td className="strong-cell">{row.driver_id}</td><td>{row.driver_name}</td>
          <td>{row.assigned_shipments}</td><td>{row.delivered_shipments}</td>
          <td>{row.on_time_rate_percent == null ? '—' : `${row.on_time_rate_percent}%`}</td>
          <td>{row.attendance_present_or_late}/{row.attendance_days}{row.attendance_rate_percent == null ? '' : ` · ${row.attendance_rate_percent}%`}</td>
        </tr>)}
        {!reportData?.driver_performance?.length && <tr><td colSpan="6" className="empty-state">No driver activity for this period.</td></tr>}
      </tbody></table></div>
    </section>}
    <section className="content-card glass-panel operational-card report-detail-card">
      <div className="section-title-row"><div><h2>Delivery Performance Report</h2><p>Shipment volume, delivery timing, and current status counts for the selected period.</p></div></div>
      <div className="report-status-grid">
        <article><span>Shipments</span><strong>{reportData?.delivery_performance.total_shipments ?? '—'}</strong></article>
        <article><span>Delivered</span><strong>{reportData?.delivery_performance.delivered_shipments ?? '—'}</strong></article>
        <article><span>Delayed</span><strong>{reportData?.delivery_performance.delayed_shipments ?? '—'}</strong></article>
        <article><span>Avg. delivery</span><strong>{reportData?.delivery_performance.average_delivery_hours == null ? '—' : `${reportData.delivery_performance.average_delivery_hours} h`}</strong></article>
      </div>
      <div className="table-scroll"><table className="data-table"><thead><tr><th>Shipment status</th><th>Count</th></tr></thead><tbody>
        {(reportData?.delivery_performance.status_distribution || []).map(item => <tr key={item.status}><td>{item.status}</td><td>{item.count}</td></tr>)}
      </tbody></table></div>
    </section>
    <section className="analytics-grid">
      <article className="content-card glass-panel operational-card">
        <div className="section-title-row"><div><h2>Shipment status distribution</h2><p>Filtered operational volume</p></div></div>
        <div className="status-distribution" aria-label="Shipment status distribution">
          {shipmentStatusDistribution.map(item => {
            const maximum = Math.max(...shipmentStatusDistribution.map(entry => entry.count), 1)
            return <div className="distribution-row" key={item.status}>
              <span>{item.status}</span>
              <div className="distribution-track"><i style={{ width: `${(item.count / maximum) * 100}%` }}/></div>
              <strong>{item.count}</strong>
            </div>
          })}
          {!shipmentStatusDistribution.length && <p className="maintenance-alert-empty">No shipments match the selected filters.</p>}
        </div>
      </article>
      <article className="content-card glass-panel operational-card">
        <div className="section-title-row"><div><h2>Operational indicators</h2><p>Current delivery and maintenance risk</p></div></div>
        <div className="indicator-list">
          <div><span>Active deliveries</span><strong>{insights?.active_deliveries ?? '—'}</strong></div>
          <div><span>Delayed / overdue</span><strong>{insights?.delayed_deliveries ?? '—'}</strong></div>
          <div><span>Due within 1 hour</span><strong>{insights?.due_next_hour ?? '—'}</strong></div>
          <div><span>Vehicles in maintenance</span><strong>{summary?.maintenance_vehicles ?? '—'}</strong></div>
        </div>
      </article>
    </section>
    <section className="content-card glass-panel operational-card">
      <div className="section-title-row"><div><h2>Shipment Report</h2><p>{filteredShipments.length} filtered record{filteredShipments.length === 1 ? '' : 's'} · export with current period</p></div></div>
      <div className="table-scroll"><table className="data-table"><thead><tr><th>Tracking</th><th>Route</th><th>Driver</th><th>Status</th><th>ETA</th></tr></thead><tbody>
        {filteredShipments.map(shipment => <tr key={shipment.id}><td className="strong-cell">{shipment.tracking_number}</td><td>{shipment.origin_name} → {shipment.destination_name}</td><td>{shipment.assigned_driver_name || 'Unassigned'}</td><td>{shipment.status}</td><td>{shipment.estimated_arrival ? new Date(shipment.estimated_arrival).toLocaleString() : 'Not set'}</td></tr>)}
        {!filteredShipments.length && <tr><td colSpan="5" className="empty-state">No shipments match the selected filters.</td></tr>}
      </tbody></table></div>
    </section>
    {canViewMaintenance && <>
      <div className="report-grid maintenance-report-grid" aria-label="Maintenance report summary">
        <article className="content-card glass-panel report-card"><span>Total services</span><strong>{reportData?.maintenance.total_records ?? '—'}</strong></article>
        <article className="content-card glass-panel report-card"><span>Scheduled</span><strong>{reportData?.maintenance.scheduled_count ?? '—'}</strong></article>
        <article className="content-card glass-panel report-card"><span>In progress</span><strong>{reportData?.maintenance.in_progress_count ?? '—'}</strong></article>
        <article className="content-card glass-panel report-card"><span>Completed</span><strong>{reportData?.maintenance.completed_count ?? '—'}</strong></article>
        <article className="content-card glass-panel report-card"><span>Overdue</span><strong>{reportData?.maintenance.overdue_count ?? '—'}</strong></article>
      </div>
      <section className="content-card glass-panel operational-card maintenance-report">
        <div className="section-title-row"><div><h2>Maintenance Report</h2><p>Review service schedules and outcomes for the selected period. Use the export buttons above for PDF or Excel.</p></div></div>
        <div className="table-scroll"><table className="data-table"><thead><tr><th>Vehicle</th><th>Service</th><th>Scheduled</th><th>Status</th><th>Completed</th><th>Notes</th></tr></thead><tbody>
          {(reportData?.maintenance.records || []).map((schedule, index) => <tr key={`${schedule.vehicle_code}-${schedule.scheduled_at}-${index}`}>
            <td><strong className="strong-cell">{schedule.vehicle_code}</strong><small className="maintenance-report-subtext">{schedule.registration_number}</small></td>
            <td>{schedule.service_type}</td><td>{formatDate(schedule.scheduled_at)}</td><td>{schedule.status}</td>
            <td>{formatDate(schedule.completed_at)}</td><td>{schedule.notes || '—'}</td>
          </tr>)}
          {!reportData?.maintenance.records?.length && <tr><td colSpan="6" className="empty-state">No maintenance records for this period.</td></tr>}
        </tbody></table></div>
      </section>
    </>}
  </div>

  return <div className="page-content">
    <Topbar title="Settings" subtitle="Manage account details, notifications, display options, and operational preferences."/>
    <div className="settings-layout">
      <section className="content-card glass-panel settings-profile-card">
        <div className="settings-section-heading"><div><h2><UserRound size={18}/> Account profile</h2><p>Your signed-in FleetFlow identity</p></div><span className="settings-role-badge"><ShieldCheck size={14}/> {user?.role}</span></div>
        <div className="settings-profile">
          <span className="settings-avatar">{user?.role === 'Administrator' ? 'A' : user?.full_name?.slice(0, 1) || 'A'}</span>
          <div><h3>{user?.role === 'Administrator' ? 'Admin' : user?.full_name}</h3><p>{user?.email || 'No email configured'}</p><small>Account ID · {user?.id ?? '—'}</small></div>
        </div>
        <div className="settings-profile-facts">
          <div><span>Access level</span><strong>{user?.role}</strong></div>
          <div><span>Session</span><strong>Active</strong></div>
        </div>
      </section>

      <div className="settings-main-column">
        <form className="settings-preferences-form" onSubmit={savePreferences}>
        <section className="content-card glass-panel settings-section-card">
          <div className="settings-section-heading"><div><h2><Clock3 size={18}/> Operations</h2><p>Control refresh and regional display behavior</p></div></div>
          <div className="settings-form-grid">
            <label>Dashboard refresh interval
              <select value={preferences.refreshInterval} onChange={event => updatePreference('refreshInterval', event.target.value)}>
                <option value="8">Every 8 seconds</option>
                <option value="30">Every 30 seconds</option>
                <option value="60">Every minute</option>
              </select>
              <small>Controls live dashboard polling where supported.</small>
            </label>
            <label>Regional timezone
              <select value={preferences.timezone} onChange={event => updatePreference('timezone', event.target.value)}>
                <option value="Asia/Kolkata">Asia / Kolkata (IST)</option>
                <option value="UTC">UTC</option>
                <option value="America/New_York">America / New York (ET)</option>
                <option value="Europe/London">Europe / London (UK)</option>
              </select>
              <small>Stored as a browser display preference.</small>
            </label>
            <label>Date format
              <select value={preferences.dateFormat} onChange={event => updatePreference('dateFormat', event.target.value)}>
                <option value="local">Browser locale</option>
                <option value="day-month-year">DD/MM/YYYY</option>
                <option value="month-day-year">MM/DD/YYYY</option>
              </select>
              <small>Applies to future formatted settings views.</small>
            </label>
            <label>Row density
              <select value={preferences.compactRows} onChange={event => updatePreference('compactRows', event.target.value)}>
                <option value="standard">Standard</option>
                <option value="compact">Compact</option>
              </select>
              <small>Optimizes table spacing for larger worklists.</small>
            </label>
          </div>
        </section>

        <section className="content-card glass-panel settings-section-card">
          <div className="settings-section-heading"><div><h2><Bell size={18}/> Notifications</h2><p>Choose which operational notices are preferred</p></div></div>
          <div className="settings-toggle-list">
            <label className="settings-toggle-row">
              <div><strong>Email notifications</strong><span>Receive account and report notifications</span></div>
              <input type="checkbox" checked={preferences.emailNotifications === 'enabled'} onChange={event => updatePreference('emailNotifications', event.target.checked ? 'enabled' : 'disabled')}/>
            </label>
            <label className="settings-toggle-row">
              <div><strong>Maintenance alerts</strong><span>Highlight overdue and near-term vehicle service</span></div>
              <input type="checkbox" checked={preferences.maintenanceAlerts === 'enabled'} onChange={event => updatePreference('maintenanceAlerts', event.target.checked ? 'enabled' : 'disabled')}/>
            </label>
            <label className="settings-toggle-row">
              <div><strong>Shipment risk alerts</strong><span>Surface delayed deliveries and urgent ETA changes</span></div>
              <input type="checkbox" checked={preferences.shipmentAlerts === 'enabled'} onChange={event => updatePreference('shipmentAlerts', event.target.checked ? 'enabled' : 'disabled')}/>
            </label>
          </div>
        </section>

        {saved && <div className="notice success" role="status">{saved}</div>}
        <div className="settings-actions">
          <button type="button" className="secondary-button" onClick={resetPreferences}><RotateCcw size={16}/> Restore defaults</button>
          <button className="primary-button" type="submit"><Save size={16}/> Save preferences</button>
        </div>
        </form>
        {user?.role === 'Driver' && <form className="content-card glass-panel settings-password-form" onSubmit={changeDriverPassword}>
          <div className="settings-section-heading">
            <div><h2><KeyRound size={18}/> Change password</h2><p>Choose a password only you know for your Driver sign-in.</p></div>
          </div>
          <div className="settings-password-grid">
            <label>Current password
              <input type="password" autoComplete="current-password" required maxLength="128" value={passwordForm.currentPassword} onChange={event => updatePasswordField('currentPassword', event.target.value)}/>
            </label>
            <label>New password
              <input type="password" autoComplete="new-password" required minLength="8" maxLength="72" value={passwordForm.newPassword} onChange={event => updatePasswordField('newPassword', event.target.value)}/>
            </label>
            <label>Confirm new password
              <input type="password" autoComplete="new-password" required minLength="8" maxLength="72" value={passwordForm.confirmPassword} onChange={event => updatePasswordField('confirmPassword', event.target.value)}/>
            </label>
          </div>
          {passwordError && <div className="notice error" role="alert">{passwordError}</div>}
          {passwordSaved && <div className="notice success" role="status">{passwordSaved}</div>}
          <div className="settings-actions">
            <button className="primary-button" type="submit" disabled={passwordBusy}>
              <KeyRound size={16}/>{passwordBusy ? 'Changing password…' : 'Change password'}
            </button>
          </div>
        </form>}
      </div>
    </div>
  </div>
}
