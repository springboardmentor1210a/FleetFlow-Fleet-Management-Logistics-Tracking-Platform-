import React, {useEffect, useState} from 'react'
import {BASE, request} from './api'

const groups = ['Overview', 'Maintenance', 'Drivers', 'Fuel', 'Activity', 'Reports', 'Account', 'Access']
const categories = ['Oil Change', 'Tire Replacement', 'Engine Service', 'Brake Service', 'General Inspection']
const reports = ['fleet', 'fuel', 'drivers', 'delivery', 'maintenance']
const today = () => {
  const date = new Date()
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 10)
}
const label = name => name.replaceAll('_', ' ').replace(/^./, c => c.toUpperCase())

function Grid({columns, rows}) {
  return <div className="table-scroll"><table><thead><tr>{columns.map(column => <th key={column}>{label(column)}</th>)}</tr></thead>
    <tbody>{rows.map((row, index) => <tr key={row.id ?? index}>{columns.map(column => <td key={column}>{row[column] ?? '—'}</td>)}</tr>)}</tbody></table>
    {!rows.length && <p className="empty">No records yet.</p>}</div>
}

function Form({fields, submit, onSubmit, busy}) {
  return <form className="ops-form" onSubmit={event => {
    event.preventDefault()
    const data = Object.fromEntries(new FormData(event.currentTarget))
    onSubmit(Object.fromEntries(Object.entries(data).map(([key, value]) => [key, value === '' ? null : value])))
  }}>
    {fields.map(([key, type, choices, display]) => <label key={key}>{display || label(key)}
      {type === 'select' ? <select name={key} required><option value="">Choose…</option>{choices.map(item => {
        const [value, name] = Array.isArray(item) ? item : [item, item]
        return <option key={value} value={value}>{name}</option>
      })}</select> : <input name={key} type={type} step={type === 'number' ? 'any' : undefined} defaultValue={choices || ''}
        required={!['notes','license_expires','current_password','new_password'].includes(key)}/>}
    </label>)}
    <button className="primary" disabled={busy}>{submit}</button>
  </form>
}

export default function Operations({token, user, fleet, onProfile, onFleetRefresh}) {
  const manager = user.role === 'fleet_manager'
  const [section, setSection] = useState('Overview')
  const [data, setData] = useState({})
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const [version, setVersion] = useState(0)
  const [before, setBefore] = useState(null)
  const call = (path, method = 'GET', payload) => request('/api/operations' + path, {
    token, method, ...(payload ? {headers: {'Content-Type':'application/json'}, body: JSON.stringify(payload)} : {})
  })
  useEffect(() => {
    let active = true
    const paths = {Overview:['analytics'], Maintenance:['maintenance'], Drivers:['drivers','attendance'],
      Fuel:['fuel'], Activity:['events'], Access:['users']}[section] || []
    setData({})
    setError('')
    Promise.all(paths.map(async path => [path, await call('/' + path + (path === 'events' && before ? '?before=' + before : ''))]))
      .then(entries => { if (active) setData(Object.fromEntries(entries)) })
      .catch(err => {if (active) setError(err.message)})
    return () => { active = false }
  }, [section, version, token, before])

  async function save(path, payload, method = 'POST') {
    setBusy(true); setNotice(''); setError('')
    try {
      const result = await call(path, method, payload)
      if (path.includes('/vehicles/')) await onFleetRefresh()
      if (path === '/account') onProfile(result.full_name)
      setVersion(value => value + 1)
      setNotice('Saved.')
    } catch (err) {setError(err.message)}
    finally {setBusy(false)}
  }
  async function download(report, format) {
    try {
      const response = await fetch(BASE + '/api/operations/reports/' + report + '?format=' + format, {headers:{Authorization:'Bearer ' + token}})
      if (!response.ok) throw new Error('Report could not be downloaded.')
      const url = URL.createObjectURL(await response.blob())
      const anchor = document.createElement('a')
      anchor.href = url
      anchor.download = 'fleetflow-' + report + '.' + format
      anchor.click()
      setTimeout(() => URL.revokeObjectURL(url), 1000)
    } catch (err) {setError(err.message)}
  }
  const change = name => {setNotice(''); setBefore(null); setSection(name)}
  const vehicleChoices = fleet.map(v => [v.id,v.vehicle_id])
  const driverChoices = (data.drivers || []).map(d => [d.id,d.name])
  const vehicleName = id => fleet.find(v => v.id === id)?.vehicle_id || id
  const driverName = id => (data.drivers || []).find(d => d.id === id)?.name || id
  const stats = data.analytics
  return <>
    <div className="heading"><div><span className="eyebrow">{manager ? 'FLEET MANAGEMENT' : 'ADMIN OVERSIGHT'}</span><h1>Operations</h1><p>{manager ? 'Fleet performance, service schedules and dispatch activity.' : 'Review operations and manage user access.'}</p></div></div>
    <nav className="tabs" aria-label="Operations sections">{groups.filter(name => manager || !['Account','Reports'].includes(name)).map(name =>
      <button type="button" key={name} className={name === section ? 'active' : ''} onClick={() => change(name)}>{name}</button>)}</nav>
    {error && <p className="alert error" role="alert">{error}</p>}
    {notice && <p className="alert success" role="status">{notice}</p>}
    {section === 'Overview' && stats && <>
      <div className="ops-metrics">{[['Fleet utilization', stats.utilization_pct + '%'],['Delivery completion', stats.delivered_pct + '%'],
        ['Logged fuel', stats.fuel_liters + ' L'],['Services due (7 days)', stats.upcoming_maintenance],
        ['Completed trips', stats.completed_trips],['Planned ETA error', stats.planned_eta_error_minutes == null ? '—' : stats.planned_eta_error_minutes + ' min'],
        ['Fuel intensity', stats.fuel_l_per_100km == null ? '—' : stats.fuel_l_per_100km + ' L/100 km'],['Database', stats.database]].map(([name,value]) =>
        <article className="metric" key={name}><span>{name}</span><strong>{value}</strong></article>)}</div>
      <div className="two-columns">{[['Vehicle status', stats.fleet],['Shipment status', stats.shipments]].map(([name, values]) =>
        <section className="panel ops-panel" key={name}><h2>{name}</h2>{Object.entries(values).map(([state,count]) =>
          <label className="ops-bar" key={state}>{state}<progress value={count} max={Object.values(values).reduce((a,b) => a+b, 0)}/><strong>{count}</strong></label>)}</section>)}</div>
      <section className="panel ops-panel"><h2>Vehicle health</h2>
        <Grid columns={['vehicle','status','next_service','last_inspection']} rows={stats.health}/></section>
      <section className="panel ops-panel"><h2>Route performance</h2><Grid columns={['source','trips','distance_km']} rows={stats.routes}/></section>
    </>}
    {section === 'Maintenance' && <section className="panel ops-panel"><h2>Service schedule and inspection history</h2>
      {manager && <Form busy={busy} fields={[[ 'vehicle_id','select',vehicleChoices,'Vehicle'],['category','select',categories],['due_on','date',today()],['notes','text']]}
        submit="Schedule service" onSubmit={values => save('/maintenance',{...values, notes:values.notes || ''})}/>}
      <Grid columns={['vehicle','category','due_on','completed_on','notes','result']} rows={(data.maintenance || []).map(row => ({
        ...row, vehicle:vehicleName(row.vehicle_id), result:row.result || (manager ? <select aria-label={'Close service ' + row.id}
          defaultValue="" onChange={e => e.target.value && save('/maintenance/' + row.id + '/complete',{result:e.target.value})}><option value="">Record outcome…</option>
          {['Serviced','Passed','Needs repair'].map(result => <option key={result}>{result}</option>)}</select> : 'Pending')
      }))}/></section>}
    {section === 'Drivers' && <section className="panel ops-panel"><h2>Drivers and vehicle assignments</h2>
      {manager && <Form busy={busy} fields={[[ 'vehicle_id','select',vehicleChoices,'Vehicle'],['driver_id','select',[...driverChoices,['none','Remove driver']],'Driver']]}
        submit="Save assignment" onSubmit={({vehicle_id, driver_id}) => save('/vehicles/' + vehicle_id + '/driver',{driver_id:driver_id === 'none' ? null : driver_id})}/>}
      {manager && <><Form busy={busy} fields={[[ 'driver_id','select',driverChoices,'Driver'],['license_number','text'],['license_expires','date']]}
        submit="Save license" onSubmit={({driver_id,...values}) => save('/drivers/' + driver_id + '/license',values)}/>
        <Form busy={busy} fields={[[ 'driver_id','select',driverChoices,'Driver'],['day','date',today()],['status','select',['Present','Absent','On Leave']]]}
        submit="Record attendance" onSubmit={({driver_id,...values}) => save('/drivers/' + driver_id + '/attendance',values)}/></>}
      <Grid columns={['name','email','license','expires','vehicles','completed_trips']} rows={(data.drivers || []).map(row => ({...row,vehicles:row.vehicles.join(', ') || '—'}))}/>
      <h2>Attendance</h2><Grid columns={['driver','day','status']} rows={(data.attendance || []).map(row => ({...row,driver:driverName(row.driver_id)}))}/></section>}
    {section === 'Fuel' && <section className="panel ops-panel"><h2>Fuel ledger</h2>
      {manager && <Form busy={busy} fields={[[ 'vehicle_id','select',vehicleChoices,'Vehicle'],['recorded_on','date',today()],['liters','number'],['distance_km','number'],['cost','number']]}
      submit="Log fuel" onSubmit={values => save('/fuel',values)}/>}
      <Grid columns={['vehicle','recorded_on','liters','distance_km','cost','intensity']} rows={(data.fuel || []).map(row => ({...row,vehicle:vehicleName(row.vehicle_id),intensity:(100*row.liters/row.distance_km).toFixed(1)+' L/100 km'}))}/></section>}
    {section === 'Activity' && <section className="panel ops-panel"><div className="heading"><h2>Activity and alerts</h2><button className="outline" onClick={() => setVersion(v => v+1)}>Refresh</button></div>
      <div className="button-row">{before && <button className="outline" onClick={() => setBefore(null)}>Latest activity</button>}
      {data.events?.length === 100 && <button className="outline" onClick={() => setBefore(data.events.at(-1).id)}>Older activity</button>}</div>
      <Grid columns={['kind','subject','message','time']} rows={(data.events || []).map(row => ({...row,time:new Date(row.created_at).toLocaleString()}))}/></section>}
    {section === 'Reports' && <section className="panel ops-panel"><h2>Operational reports</h2>
      {reports.map(report => <div className="ops-report" key={report}><strong>{label(report)}</strong><button className="outline" onClick={() => download(report,'pdf')}>PDF</button><button className="outline" onClick={() => download(report,'xlsx')}>Excel</button></div>)}</section>}
    {section === 'Account' && <section className="panel ops-panel"><h2>Profile and password</h2><p>{user.email}</p>
      <Form busy={busy} fields={[[ 'full_name','text',user.full_name],['current_password','password'],['new_password','password']]} submit="Save profile"
        onSubmit={values => save('/account',values,'PATCH')}/></section>}
    {section === 'Access' && <section className="panel ops-panel"><h2>User management</h2>
      <p>Removing a user disables sign-in and preserves their records. Unassign vehicles before removing a driver.</p>
      <form className="ops-form" onSubmit={async event => {
        event.preventDefault()
        const form = event.currentTarget
        setBusy(true); setError(''); setNotice('')
        try {
          await request('/api/auth/register', {token, method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(Object.fromEntries(new FormData(form)))})
          form.reset()
          setVersion(v => v+1)
          setNotice('User added.')
        } catch (err) {setError(err.message)}
        finally {setBusy(false)}
      }}>
        <label>Full name<input name="full_name" required minLength={2} maxLength={100}/></label>
        <label>Email<input name="email" type="email" required/></label>
        <label>Role<select name="role"><option value="driver">Driver</option><option value="dispatcher">Dispatcher</option><option value="fleet_manager">Fleet manager</option><option value="admin">Fleet admin</option></select></label>
        <label>Initial password<input type="password" name="password" autoComplete="new-password" required minLength={12} maxLength={128} placeholder="12+ characters"/></label>
        <button className="primary" disabled={busy}>Add user</button>
      </form>
      {manager && <Form busy={busy} fields={[[ 'user_id','select',(data.users || []).filter(u => u.id !== user.id).map(u => [u.id,u.email]),'Account'],
      ['role','select',['admin','fleet_manager','dispatcher','driver']],['active','select',[['yes','Active'],['no','Inactive']],'Account status']]}
      submit="Update access" onSubmit={({user_id,role,active}) => save('/users/' + user_id,{role,is_active:active === 'yes'},'PATCH')}/> }
      <Grid columns={['name','email','role','status','action']} rows={(data.users || []).map(row => ({
        ...row, role:row.role === 'admin' ? 'Fleet admin' : label(row.role), status:row.active ? 'Active' : 'Removed',
        action:row.active && row.id !== user.id ? <button className="small-action danger" disabled={busy}
          onClick={() => window.confirm('Remove access for ' + row.email + '?') && save('/users/' + row.id, null, 'DELETE')}>Remove user</button> : '—'
      }))}/></section>}
  </>
}
