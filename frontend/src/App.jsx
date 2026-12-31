import { useCallback, useEffect, useState } from 'react'
import * as api from './api'
import Logistics from './Logistics'
import Operations from './Operations'
import Driver from './Driver'

const EMPTY = { vehicle_id: '', registration_number: '', vehicle_type: 'Truck', capacity: 1000, fuel_type: 'Diesel', status: 'Available' }
const statuses = ['Available', 'In Transit', 'Maintenance']

export default function App() {
  const [token, setToken] = useState(() => sessionStorage.getItem('fleetflow_token') || '')
  const [user, setUser] = useState(null)
  const [fleet, setFleet] = useState([])
  const [drivers, setDrivers] = useState([])
  const [credentials, setCredentials] = useState({email: '', password: ''})
  const [form, setForm] = useState(EMPTY)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const [tab, setTab] = useState('operations')
  const canManage = ['dispatcher', 'fleet_manager'].includes(user?.role)
  const roles = {admin: 'Fleet admin', fleet_manager: 'Fleet manager', dispatcher: 'Dispatcher', driver: 'Driver'}
  const navigation = [
    ['fleet','Fleet'], ['logistics','Dispatch & tracking'],
    ...(user?.role === 'dispatcher' ? [] : [['operations','Operations']])
  ]

  const signOut = useCallback(() => {
    sessionStorage.removeItem('fleetflow_token')
    setToken(''); setUser(null); setFleet([]); setCredentials({email:'', password:''}); setNotice('')
  }, [])
  const refresh = useCallback(async (accessToken) => {
    const result = await api.vehicles(accessToken)
    setFleet(result.vehicles)
  }, [])
  useEffect(() => {
    if (!token) return
    let active = true
    api.profile(token).then(async person => {
      const data = person.role === 'driver' ? {vehicles:[]} : await api.vehicles(token)
      if (!active) return
      setUser(person)
      setFleet(data.vehicles)
      setTab(person.role === 'driver' ? 'driver' : person.role === 'dispatcher' ? 'logistics' : 'operations')
      setError('')
    })
      .catch(err => { if (active) { setError(err.message); signOut() } })
    return () => { active = false }
  }, [token, signOut])

  useEffect(() => {
    if (!canManage || tab !== 'fleet') return
    api.request('/api/operations/assignable-drivers', {token}).then(setDrivers).catch(err => setError(err.message))
  }, [canManage, tab, token])

  async function assignDriver(id, driver_id) {
    try {
      await api.request('/api/operations/vehicles/' + id + '/driver', {
        token, method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({driver_id:driver_id || null})
      })
      await refresh(token)
      setError('')
    } catch (err) {setError(err.message)}
  }

  async function authenticate(event) {
    event.preventDefault(); setBusy(true); setError(''); setNotice('')
    try {
      const result = await api.login(credentials.email, credentials.password)
      sessionStorage.setItem('fleetflow_token', result.access_token)
      setToken(result.access_token)
    } catch (err) { setError(err.message) }
    finally { setBusy(false) }
  }
  async function createVehicle(event) {
    event.preventDefault(); setBusy(true); setError(''); setNotice('')
    try {
      await api.addVehicle(token, { ...form, capacity: Number(form.capacity) })
      setForm(EMPTY); await refresh(token); setNotice('Vehicle registered successfully.')
    } catch (err) { setError(err.message) }
    finally { setBusy(false) }
  }
  async function changeStatus(vehicleId, value) {
    setError(''); setNotice('')
    try { await api.setVehicleStatus(token, vehicleId, value); await refresh(token) }
    catch (err) { setError(err.message) }
  }
  const count = (state) => fleet.filter(v => v.status === state).length

  return <div className="shell">
    <header className="topbar"><div className="brand"><span className="brand-icon">F</span><div><strong>FleetFlow</strong><small>OPERATIONS CONSOLE</small></div></div>
      {user && <div className="identity"><span>{user.full_name}<small>{roles[user.role]}</small></span><button className="ghost" onClick={signOut}>Sign out</button></div>}
    </header>
    {!token || !user ? <main className="auth-wrap"><section className="auth-card"><span className="eyebrow">WELCOME TO FLEETFLOW</span><h1>Sign in to your fleet</h1><p>Use your FleetFlow account to open your workspace.</p>
      <form onSubmit={authenticate}>
        <label>Email<input type="email" required value={credentials.email} onChange={e => setCredentials({ ...credentials, email: e.target.value })}/></label>
        <label>Password<input type="password" required autoComplete="current-password" value={credentials.password} onChange={e => setCredentials({ ...credentials, password: e.target.value })}/></label>
        {error && <div className="alert error" role="alert">{error}</div>}{notice && <div className="alert success">{notice}</div>}
        <button className="primary full" disabled={busy}>{busy ? 'Please wait...' : 'Sign in'}</button>
      </form><p className="hint">Contact your fleet admin or manager for an account.</p></section></main> :
    <main className="content">{user.role !== "driver" && <nav className="tabs main-nav" aria-label="FleetFlow">
      {navigation.map(([key,name]) =>
        <button key={key} className={tab === key ? 'active' : ''} onClick={() => setTab(key)}>{name}</button>)}
    </nav>}{tab === 'driver' ? <Driver token={token}/> : tab === 'operations' ? <Operations token={token} user={user} fleet={fleet} onFleetRefresh={() => refresh(token)} onProfile={full_name => setUser(value => ({...value, full_name}))} /> : tab === 'logistics' ? <Logistics token={token} fleet={fleet} role={user.role} onFleetRefresh={() => refresh(token)} /> : <><div className="heading"><div><span className="eyebrow">FLEET INTELLIGENCE</span><h1>Fleet overview</h1><p>Track vehicles, availability, and operational status.</p></div><button className="outline" onClick={() => refresh(token).catch(err => setError(err.message))}>↻ Refresh</button></div>
      {error && <div className="alert error" role="alert">{error}</div>}{notice && <div className="alert success">{notice}</div>}
      <section className="cards"><article className="metric"><span>Total vehicles</span><strong>{fleet.length}</strong><small>Registered in your fleet</small></article><article className="metric"><span>Available</span><strong>{count('Available')}</strong><small>Ready for assignment</small></article><article className="metric"><span>In transit</span><strong>{count('In Transit')}</strong><small>Currently on the road</small></article><article className="metric"><span>Maintenance</span><strong>{count('Maintenance')}</strong><small>Temporarily unavailable</small></article></section>
      <section className="panel"><div className="panel-heading"><div><h2>Vehicle registry</h2><p>Live data from the FleetFlow API</p></div><span className="pill">{fleet.length} vehicles</span></div><div className="table-scroll"><table><thead><tr><th>Vehicle ID</th><th>Registration</th><th>Type</th><th>Capacity</th><th>Fuel</th><th>Driver</th><th>Status</th></tr></thead><tbody>{fleet.length === 0 ? <tr><td colSpan="7" className="empty">No vehicles registered yet. {canManage ? 'Add one below.' : 'Ask your fleet manager to add vehicles.'}</td></tr> : fleet.map(v => <tr key={v.id}><td className="strong">{v.vehicle_id}</td><td>{v.registration_number}</td><td>{v.vehicle_type}</td><td>{v.capacity.toLocaleString()} kg</td><td>{v.fuel_type}</td><td>{canManage ? <select aria-label={'Driver for ' + v.vehicle_id} disabled={v.status === 'In Transit'} value={v.assigned_driver_id || ''} onChange={e => assignDriver(v.id,e.target.value)}>
      <option value="">Unassigned</option>{drivers.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
      </select> : v.assigned_driver_id ? 'Assigned' : 'Unassigned'}</td><td>{canManage ? <select aria-label={`Status for ${v.vehicle_id}`} value={v.status} onChange={e => changeStatus(v.vehicle_id, e.target.value)}>{statuses.map(s => <option key={s}>{s}</option>)}</select> : <span className={'badge ' + v.status.toLowerCase().replace(' ', '-')}>{v.status}</span>}</td></tr>)}</tbody></table></div></section>
      {canManage && <section className="panel register-panel"><div className="panel-heading"><div><h2>Register a vehicle</h2><p>Add a new asset to the fleet database</p></div></div><form className="vehicle-form" onSubmit={createVehicle}>
        <label>Vehicle ID<input required value={form.vehicle_id} onChange={e => setForm({ ...form, vehicle_id: e.target.value })} placeholder="VH004" /></label>
        <label>Registration number<input required value={form.registration_number} onChange={e => setForm({ ...form, registration_number: e.target.value })} placeholder="TS11GH3456" /></label>
        <label>Vehicle type<input required value={form.vehicle_type} onChange={e => setForm({ ...form, vehicle_type: e.target.value })} /></label>
        <label>Capacity (kg)<input type="number" min="1" required value={form.capacity} onChange={e => setForm({ ...form, capacity: e.target.value })}/></label>
        <label>Fuel type<select value={form.fuel_type} onChange={e => setForm({ ...form, fuel_type: e.target.value })}><option>Diesel</option><option>Petrol</option><option>Electric</option><option>CNG</option></select></label>
        <label>Status<select value={form.status} onChange={e => setForm({ ...form, status: e.target.value })}>{statuses.map(s => <option key={s}>{s}</option>)}</select></label>
        <button className="primary" disabled={busy}>{busy ? 'Saving...' : '+ Register vehicle'}</button>
      </form></section>}
      </>}<footer>FleetFlow · Fleet and logistics operations</footer>
    </main>}
  </div>
}
