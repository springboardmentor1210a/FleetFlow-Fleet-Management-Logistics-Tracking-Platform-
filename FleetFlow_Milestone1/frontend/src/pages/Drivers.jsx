import { useCallback, useEffect, useMemo, useState } from 'react'
import { CalendarDays, Check, Clock3, Pencil, Plus, Search, UserRound, UserPlus, X } from 'lucide-react'
import api from '../api'
import Modal from '../components/Modal'
import Topbar from '../components/Topbar'
import { useAuth } from '../context/AuthContext'
import './drivers.css'

const emptyForm = {
  username: '',
  full_name: '',
  email: '',
  password: '',
  license_number: '',
  license_category: '',
  license_expiry: '',
  phone_number: '',
  assigned_vehicle_id: '',
}
const attendanceStatuses = ['Present', 'Late', 'Absent', 'On Leave']
const localDateInput = () => {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
}
const formatAttendanceTime = value => value
  ? new Date(value).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  : '—'

export default function Drivers() {
  const { user } = useAuth()
  const [drivers, setDrivers] = useState([])
  const [vehicles, setVehicles] = useState([])
  const [fleetManagers, setFleetManagers] = useState([])
  const [registrations, setRegistrations] = useState([])
  const [managerModal, setManagerModal] = useState(false)
  const [managerForm, setManagerForm] = useState({ username: '', full_name: '', email: '', phone_number: '', password: '' })
  const [managerBusy, setManagerBusy] = useState(false)
  const [reviewBusy, setReviewBusy] = useState('')
  const [managerError, setManagerError] = useState('')
  const [attendance, setAttendance] = useState([])
  const [attendanceDrafts, setAttendanceDrafts] = useState({})
  const [attendanceDate, setAttendanceDate] = useState(localDateInput)
  const [attendanceBusy, setAttendanceBusy] = useState('')
  const [attendanceError, setAttendanceError] = useState('')
  const [activeTab, setActiveTab] = useState('drivers')
  const [search, setSearch] = useState('')
  const [modal, setModal] = useState(false)
  const [editing, setEditing] = useState(null)
  const [form, setForm] = useState(emptyForm)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const canManage = ['Administrator', 'Fleet Manager'].includes(user?.role)
  const isAdmin = user?.role === 'Administrator'

  const load = useCallback(async () => {
    try {
      const [driverResponse, vehicleResponse] = await Promise.all([
        api.get('/users/drivers/manage'),
        api.get('/vehicles'),
      ])
      setDrivers(driverResponse.data)
      setVehicles(vehicleResponse.data)
      setError('')
    } catch (requestError) {
      setError(requestError.response?.data?.detail || 'Unable to load drivers.')
    }
  }, [])

  const loadAccountAdminData = useCallback(async () => {
    try {
      const [managerResponse, registrationResponse] = await Promise.all([
        isAdmin ? api.get('/users/fleet-managers') : { data: [] },
        api.get('/auth/registrations'),
      ])
      setFleetManagers(managerResponse.data)
      setRegistrations(registrationResponse.data)
      setManagerError('')
    } catch (requestError) {
      setManagerError(requestError.response?.data?.detail || 'Unable to load registration requests.')
    }
  }, [isAdmin])

  const loadAttendance = useCallback(async () => {
    try {
      const { data } = await api.get('/attendance', { params: { attendance_date: attendanceDate } })
      setAttendance(data)
      setAttendanceDrafts(Object.fromEntries(data.map(record => [
        record.driver_id,
        { status: record.status === 'Not marked' ? '' : record.status, note: record.note || '' },
      ])))
      setAttendanceError('')
    } catch (requestError) {
      setAttendanceError(requestError.response?.data?.detail || 'Unable to load driver attendance.')
    }
  }, [attendanceDate])

  useEffect(() => {
    load()
  }, [load])

  useEffect(() => {
    loadAttendance()
  }, [loadAttendance])

  useEffect(() => {
    if (canManage) loadAccountAdminData()
  }, [canManage, loadAccountAdminData])

  useEffect(() => {
    if (!canManage || activeTab !== 'managers') return undefined
    const timer = window.setInterval(loadAccountAdminData, 15000)
    return () => window.clearInterval(timer)
  }, [activeTab, canManage, loadAccountAdminData])

  const filteredDrivers = useMemo(() => {
    const query = search.trim().toLowerCase()
    if (!query) return drivers
    return drivers.filter(driver => [
      driver.username,
      driver.full_name,
      driver.email,
      driver.driver_id,
      driver.license_number,
      driver.assigned_vehicle_name,
      driver.assigned_vehicle_registration,
    ]
      .some(value => value?.toLowerCase().includes(query)))
  }, [drivers, search])

  function openAdd() {
    setEditing(null)
    setForm(emptyForm)
    setError('')
    setModal(true)
  }

  function openEdit(driver) {
    setEditing(driver)
    setForm({
      username: driver.username,
      full_name: driver.full_name,
      email: driver.email,
      password: '',
      license_number: driver.license_number || '',
      license_category: driver.license_category || '',
      license_expiry: driver.license_expiry || '',
      phone_number: driver.phone_number || '',
      assigned_vehicle_id: driver.assigned_vehicle_id || '',
    })
    setError('')
    setModal(true)
  }

  function setField(name, value) {
    setForm(previous => ({ ...previous, [name]: value }))
  }

  async function save(event) {
    event.preventDefault()
    setBusy(true)
    setError('')
    const payload = {
      username: form.username.trim(),
      full_name: form.full_name.trim(),
      email: form.email.trim(),
      license_number: form.license_number.trim() || null,
      license_category: form.license_category.trim() || null,
      license_expiry: form.license_expiry || null,
      phone_number: form.phone_number.trim() || null,
      assigned_vehicle_id: form.assigned_vehicle_id ? Number(form.assigned_vehicle_id) : null,
    }
    if (!editing || form.password) payload.password = form.password

    try {
      if (editing) await api.patch(`/users/drivers/${editing.id}`, payload)
      else await api.post('/users/drivers', payload)
      setModal(false)
      await load()
    } catch (requestError) {
      setError(requestError.response?.data?.detail || 'Unable to save driver.')
    } finally {
      setBusy(false)
    }
  }

  async function toggleActive(driver) {
    const action = driver.is_active ? 'deactivate' : 'activate'
    if (!window.confirm(`${action[0].toUpperCase()}${action.slice(1)} driver ${driver.full_name}?`)) return
    setError('')
    try {
      await api.patch(`/users/drivers/${driver.id}`, { is_active: !driver.is_active })
      await load()
    } catch (requestError) {
      setError(requestError.response?.data?.detail || `Unable to ${action} driver.`)
    }
  }

  async function saveAttendance(driverId) {
    const draft = attendanceDrafts[driverId]
    if (!draft?.status) return
    setAttendanceBusy(String(driverId))
    setAttendanceError('')
    try {
      await api.put(`/attendance/${driverId}`, {
        attendance_date: attendanceDate,
        status: draft.status,
        note: draft.note.trim() || null,
      })
      await loadAttendance()
    } catch (requestError) {
      setAttendanceError(requestError.response?.data?.detail || 'Unable to save attendance.')
    } finally {
      setAttendanceBusy('')
    }
  }

  async function checkOut(driverId) {
    setAttendanceBusy(String(driverId))
    setAttendanceError('')
    try {
      await api.post(`/attendance/${driverId}/check-out`, null, { params: { attendance_date: attendanceDate } })
      await loadAttendance()
    } catch (requestError) {
      setAttendanceError(requestError.response?.data?.detail || 'Unable to check out driver.')
    } finally {
      setAttendanceBusy('')
    }
  }

  async function createFleetManager(event) {
    event.preventDefault()
    setManagerBusy(true)
    setManagerError('')
    try {
      await api.post('/users/fleet-managers', {
        ...managerForm,
        username: managerForm.username.trim(),
        full_name: managerForm.full_name.trim(),
        email: managerForm.email.trim(),
      })
      setManagerModal(false)
      setManagerForm({ username: '', full_name: '', email: '', phone_number: '', password: '' })
      await loadAccountAdminData()
      if (!isAdmin) await load()
    } catch (requestError) {
      setManagerError(requestError.response?.data?.detail || 'Unable to create Fleet Manager account.')
    } finally {
      setManagerBusy(false)
    }
  }

  async function reviewRegistration(registration, action) {
    if (action === 'reject' && !window.confirm(`Reject registration for ${registration.full_name}?`)) return
    setReviewBusy(`${registration.id}-${action}`)
    setManagerError('')
    try {
      if (action === 'approve') await api.post(`/auth/registrations/${registration.id}/approve`)
      else await api.post(`/auth/registrations/${registration.id}/reject`, {})
      await loadAccountAdminData()
      if (!isAdmin) await load()
    } catch (requestError) {
      setManagerError(requestError.response?.data?.detail || `Unable to ${action} this registration.`)
    } finally {
      setReviewBusy('')
    }
  }

  const attendanceCounts = {
    present: attendance.filter(record => record.status === 'Present').length,
    late: attendance.filter(record => record.status === 'Late').length,
    absent: attendance.filter(record => record.status === 'Absent').length,
    leave: attendance.filter(record => record.status === 'On Leave').length,
    unmarked: attendance.filter(record => record.status === 'Not marked').length,
  }

  return <div className="page-content">
    <Topbar title="Driver Management" subtitle="Manage driver accounts and availability."/>
    {canManage && <div className="driver-page-tabs" role="tablist" aria-label="Driver management views">
      <button type="button" role="tab" aria-selected={activeTab === 'drivers'} className={activeTab === 'drivers' ? 'active' : ''} onClick={() => setActiveTab('drivers')}>Driver directory</button>
      <button type="button" role="tab" aria-selected={activeTab === 'attendance'} className={activeTab === 'attendance' ? 'active' : ''} onClick={() => setActiveTab('attendance')}>Attendance</button>
      {canManage && <button type="button" role="tab" aria-selected={activeTab === 'managers'} className={activeTab === 'managers' ? 'active' : ''} onClick={() => setActiveTab('managers')}>{isAdmin ? 'Fleet Managers' : `Driver requests (${registrations.length})`}</button>}
    </div>}
    {activeTab === 'drivers' && <section className="content-card glass-panel vehicle-page-card">
      <div className="section-title-row">
        <div><h2>Drivers</h2><p>{drivers.filter(driver => driver.is_active).length} active · {drivers.length} total</p></div>
        {canManage && <button className="primary-button add-button" onClick={openAdd}><Plus size={19}/> Add Driver</button>}
      </div>
      {error && <div className="notice error" role="alert">{error}</div>}
      {!canManage && !error && <div className="notice error" role="alert">You do not have permission to manage drivers.</div>}
      {canManage && <>
        <label className="table-search">
          <Search size={18}/>
          <input value={search} onChange={event => setSearch(event.target.value)} placeholder="Search by name, username or email"/>
          <button type="button" onClick={() => setSearch('')} aria-label="Clear search"><X size={16}/></button>
        </label>
        <div className="table-scroll"><table className="data-table">
          <thead><tr><th>Driver ID</th><th>Driver</th><th>License details</th><th>Assigned vehicle</th><th>Attendance</th><th>Performance</th><th>Status</th><th>Actions</th></tr></thead>
          <tbody>
            {filteredDrivers.map((driver, index) => <tr key={driver.id}>
              <td><strong className="strong-cell">{driver.driver_id || `DRV-${String(driver.id).padStart(4, '0')}`}</strong></td>
              <td><span className="driver-name-cell"><UserRound size={17}/>{driver.full_name}</span></td>
              <td>
                <strong className="strong-cell">{driver.license_number || 'Not set'}</strong>
                <small className="attendance-username">{driver.license_category || 'Category not set'}{driver.license_expiry ? ` · Exp. ${new Date(`${driver.license_expiry}T00:00:00`).toLocaleDateString()}` : ''}</small>
              </td>
              <td>
                <strong className="strong-cell">{driver.assigned_vehicle_name || 'Unassigned'}</strong>
                {driver.assigned_vehicle_registration && <small className="attendance-username">{driver.assigned_vehicle_registration}</small>}
              </td>
              <td>
                <strong className="strong-cell">{driver.performance?.attendance_present_last_30 ?? 0} present/late</strong>
                <small className="attendance-username">Last 30 records</small>
              </td>
              <td>
                <strong className="strong-cell">{driver.performance?.on_time_rate == null ? '—' : `${driver.performance.on_time_rate}%`} on-time</strong>
                <small className="attendance-username">{driver.performance?.delivered_shipments ?? 0} delivered · {driver.performance?.assigned_shipments ?? 0} assigned</small>
              </td>
              <td><span className={`status-badge ${driver.is_active ? 'success' : 'neutral'}`}><i/>{driver.is_active ? 'Active' : 'Inactive'}</span></td>
              <td><div className="row-actions">
                <button className="action-btn edit" onClick={() => openEdit(driver)} title="Edit driver"><Pencil size={16}/></button>
                <button className={`driver-toggle-button ${driver.is_active ? 'deactivate' : 'activate'}`} onClick={() => toggleActive(driver)}>{driver.is_active ? 'Deactivate' : 'Activate'}</button>
              </div></td>
            </tr>)}
            {!filteredDrivers.length && <tr><td colSpan="8" className="empty-state">{search ? 'No drivers match your search.' : 'No driver accounts yet. Add a driver to get started.'}</td></tr>}
          </tbody>
        </table></div>
      </>}
    </section>}
    {canManage && activeTab === 'attendance' && <section className="content-card glass-panel attendance-page-card">
      <div className="section-title-row attendance-title-row">
        <div><h2>Driver Attendance</h2><p>Record daily status and check-in/check-out times.</p></div>
        <label className="attendance-date-picker"><CalendarDays size={17}/><span>Attendance date</span><input type="date" value={attendanceDate} onChange={event => setAttendanceDate(event.target.value)}/></label>
      </div>
      {attendanceError && <div className="notice error" role="alert">{attendanceError}</div>}
      <div className="attendance-summary">
        <article><span>Drivers</span><strong>{attendance.length}</strong></article>
        <article><span>Present / Late</span><strong>{attendanceCounts.present + attendanceCounts.late}</strong></article>
        <article><span>Absent</span><strong>{attendanceCounts.absent}</strong></article>
        <article><span>On leave</span><strong>{attendanceCounts.leave}</strong></article>
        <article><span>Not marked</span><strong>{attendanceCounts.unmarked}</strong></article>
      </div>
      <div className="table-scroll"><table className="data-table attendance-table">
        <thead><tr><th>Driver</th><th>Status</th><th>Check in</th><th>Check out</th><th>Note</th><th>Actions</th></tr></thead>
        <tbody>
          {attendance.map(record => {
            const draft = attendanceDrafts[record.driver_id] || { status: '', note: '' }
            const savedStatus = record.status === 'Not marked' ? '' : record.status
            const unchanged = draft.status === savedStatus && draft.note === (record.note || '')
            const canCheckOut = ['Present', 'Late'].includes(record.status) && record.checked_in_at && !record.checked_out_at
            return <tr key={record.driver_id}>
              <td><span className="driver-name-cell"><UserRound size={17}/>{record.driver_name}</span><small className="attendance-username">{record.username}</small></td>
              <td><select className="attendance-status-select" value={draft.status} onChange={event => setAttendanceDrafts(previous => ({
                ...previous,
                [record.driver_id]: { ...draft, status: event.target.value },
              }))}>
                <option value="">Select status</option>
                {attendanceStatuses.map(status => <option key={status} value={status}>{status}</option>)}
              </select></td>
              <td><span className="attendance-time"><Clock3 size={14}/>{formatAttendanceTime(record.checked_in_at)}</span></td>
              <td><span className="attendance-time"><Check size={14}/>{formatAttendanceTime(record.checked_out_at)}</span></td>
              <td><input className="attendance-note-input" maxLength="500" value={draft.note} onChange={event => setAttendanceDrafts(previous => ({
                ...previous,
                [record.driver_id]: { ...draft, note: event.target.value },
              }))} placeholder="Optional"/></td>
              <td><div className="row-actions">
                <button type="button" className="secondary-button attendance-save-button" disabled={!draft.status || unchanged || !!attendanceBusy} onClick={() => saveAttendance(record.driver_id)}>
                  {attendanceBusy === String(record.driver_id) ? 'Saving…' : 'Save'}
                </button>
                {canCheckOut && <button type="button" className="attendance-checkout-button" disabled={!!attendanceBusy} onClick={() => checkOut(record.driver_id)}>Check out</button>}
              </div></td>
            </tr>
          })}
          {!attendance.length && <tr><td colSpan="6" className="empty-state">No driver accounts to record attendance for.</td></tr>}
        </tbody>
      </table></div>
    </section>}
    {canManage && activeTab === 'managers' && <section className="content-card glass-panel vehicle-page-card">
      {isAdmin && <div className="section-title-row">
        <div><h2>Fleet Managers</h2><p>{fleetManagers.length} accounts · {registrations.filter(item => item.status === 'Pending').length} requests awaiting approval</p></div>
        <button className="primary-button add-button" onClick={() => { setManagerError(''); setManagerModal(true) }}><UserPlus size={18}/> Create Fleet Manager</button>
      </div>}
      {managerError && <div className="notice error" role="alert">{managerError}</div>}
      <h3 className="manager-section-title">Pending registration requests</h3>
      <div className="table-scroll"><table className="data-table manager-table">
        <thead><tr><th>Applicant</th><th>Username</th><th>Contact</th>{!isAdmin && <th>Driving license</th>}<th>Requested</th><th>Actions</th></tr></thead>
        <tbody>
          {registrations.filter(item => item.status === 'Pending').map(registration => <tr key={registration.id}>
            <td><strong className="strong-cell">{registration.full_name}</strong></td>
            <td>{registration.username}</td>
            <td>{registration.email}<br/>{registration.phone_number}</td>
            {!isAdmin && <td>{registration.license_number} ({registration.license_category})<br/>Expires {registration.license_expiry}</td>}
            <td>{new Date(registration.created_at).toLocaleDateString()}</td>
            <td><div className="row-actions">
              <button type="button" className="secondary-button manager-review-button" disabled={!!reviewBusy} onClick={() => reviewRegistration(registration, 'approve')}>{reviewBusy === `${registration.id}-approve` ? 'Approving…' : 'Approve'}</button>
              <button type="button" className="driver-toggle-button" disabled={!!reviewBusy} onClick={() => reviewRegistration(registration, 'reject')}>{reviewBusy === `${registration.id}-reject` ? 'Rejecting…' : 'Reject'}</button>
            </div></td>
          </tr>)}
          {!registrations.some(item => item.status === 'Pending') && <tr><td colSpan={isAdmin ? 5 : 6} className="empty-state">No registration requests are waiting for approval.</td></tr>}
        </tbody>
      </table></div>
      {isAdmin && <>
      <h3 className="manager-section-title">Created Fleet Manager accounts</h3>
      <div className="table-scroll"><table className="data-table manager-table">
        <thead><tr><th>Name</th><th>Username</th><th>Email</th><th>Status</th></tr></thead>
        <tbody>
          {fleetManagers.map(manager => <tr key={manager.id}>
            <td><strong className="strong-cell">{manager.full_name}</strong></td>
            <td>{manager.username}</td>
            <td>{manager.email}</td>
            <td><span className={`status-badge ${manager.is_active ? 'success' : 'neutral'}`}><i/>{manager.is_active ? 'Active' : 'Inactive'}</span></td>
          </tr>)}
          {!fleetManagers.length && <tr><td colSpan="4" className="empty-state">No Fleet Manager accounts yet.</td></tr>}
        </tbody>
      </table></div>
      </>}
    </section>}
    {managerModal && <Modal title="Create Fleet Manager account" onClose={() => setManagerModal(false)}>
      <form className="vehicle-form" onSubmit={createFleetManager}>
        <div className="form-grid">
          <label>Full name<input required minLength="2" maxLength="120" autoComplete="name" value={managerForm.full_name} onChange={event => setManagerForm(previous => ({ ...previous, full_name: event.target.value }))}/></label>
          <label>Username<input required minLength="2" maxLength="50" autoComplete="username" value={managerForm.username} onChange={event => setManagerForm(previous => ({ ...previous, username: event.target.value }))}/></label>
          <label>Email<input type="email" required autoComplete="email" value={managerForm.email} onChange={event => setManagerForm(previous => ({ ...previous, email: event.target.value }))}/></label>
          <label>Phone number<input type="tel" required minLength="8" maxLength="30" autoComplete="tel" value={managerForm.phone_number} onChange={event => setManagerForm(previous => ({ ...previous, phone_number: event.target.value }))}/></label>
          <label>Temporary password<input type="password" required minLength="8" maxLength="72" autoComplete="new-password" value={managerForm.password} onChange={event => setManagerForm(previous => ({ ...previous, password: event.target.value }))}/></label>
        </div>
        {managerError && <div className="form-error" role="alert">{managerError}</div>}
        <div className="modal-actions">
          <button type="button" className="secondary-button" onClick={() => setManagerModal(false)}>Cancel</button>
          <button className="primary-button" disabled={managerBusy}>{managerBusy ? 'Creating…' : 'Create account'}</button>
        </div>
      </form>
    </Modal>}
    {modal && <Modal title={editing ? 'Edit Driver' : 'Add Driver'} onClose={() => setModal(false)}>
      <form className="vehicle-form" onSubmit={save}>
        <div className="form-grid">
          <label>Full name<input required minLength="2" maxLength="120" value={form.full_name} onChange={event => setField('full_name', event.target.value)} autoComplete="name"/></label>
          <label>Username<input required minLength="2" maxLength="50" value={form.username} onChange={event => setField('username', event.target.value)} autoComplete="username"/></label>
          <label>Email<input type="email" required value={form.email} onChange={event => setField('email', event.target.value)} autoComplete="email"/></label>
          <label>{editing ? 'New password (optional)' : 'Temporary password'}<input type="password" minLength="8" maxLength="72" required={!editing} value={form.password} onChange={event => setField('password', event.target.value)} autoComplete="new-password"/></label>
          <label>License number<input maxLength="50" value={form.license_number} onChange={event => setField('license_number', event.target.value)} placeholder="e.g. DL-2026-001"/></label>
          <label>License category<input maxLength="50" value={form.license_category} onChange={event => setField('license_category', event.target.value)} placeholder="e.g. Heavy Vehicle"/></label>
          <label>License expiry<input type="date" value={form.license_expiry} onChange={event => setField('license_expiry', event.target.value)}/></label>
          <label>Phone number<input type="tel" required minLength="8" maxLength="30" value={form.phone_number} onChange={event => setField('phone_number', event.target.value)} placeholder="Phone number with country code"/></label>
          <label>Assigned vehicle<select value={form.assigned_vehicle_id} onChange={event => setField('assigned_vehicle_id', event.target.value)}>
            <option value="">Unassigned</option>
            {vehicles.filter(vehicle =>
              !vehicle.assigned_driver_id || Number(vehicle.assigned_driver_id) === Number(editing?.id)
            ).map(vehicle => <option key={vehicle.id} value={vehicle.id}>{vehicle.vehicle_id} · {vehicle.registration_number}</option>)}
          </select></label>
        </div>
        {error && <div className="form-error" role="alert">{error}</div>}
        <div className="modal-actions">
          <button type="button" className="secondary-button" onClick={() => setModal(false)}>Cancel</button>
          <button className="primary-button" disabled={busy}>{busy ? 'Saving…' : editing ? 'Save Changes' : 'Create Driver'}</button>
        </div>
      </form>
    </Modal>}
  </div>
}
