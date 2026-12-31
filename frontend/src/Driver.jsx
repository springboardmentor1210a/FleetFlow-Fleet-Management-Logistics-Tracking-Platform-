import {useCallback, useEffect, useState} from 'react'
import {request, getTrips, getShipments, WS_URL} from './api'

export default function Driver({token}) {
  const [attendance, setAttendance] = useState(null)
  const [trips, setTrips] = useState([])
  const [shipments, setShipments] = useState([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const attendancePath = '/api/operations/attendance/me'
  const refresh = useCallback(async () => {
    const [mark, assignments, orders] = await Promise.all([
      request(attendancePath, {token}), getTrips(token), getShipments(token)
    ])
    setAttendance(mark)
    setTrips(assignments)
    setShipments(orders)
  }, [token])
  useEffect(() => {
    refresh().catch(err => setError(err.message))
    const socket = new WebSocket(WS_URL)
    socket.onopen = () => socket.send(JSON.stringify({token}))
    socket.onmessage = event => {
      const updates = JSON.parse(event.data).trips
      setTrips(previous => previous.filter(t => updates.some(u => u.id === t.id))
        .map(t => ({...t, ...updates.find(u => u.id === t.id)})))
    }
    return () => socket.close()
  }, [refresh, token])

  async function act(path, message, reason) {
    setBusy(true); setError(''); setNotice('')
    try {
      await request(path, {token, method:reason === undefined ? 'POST' : 'PATCH',
        ...(reason === undefined ? {} : {headers:{'Content-Type':'application/json'}, body:JSON.stringify({status:'Delayed',reason})})})
      await refresh()
      setNotice(message)
    } catch (err) {setError(err.message)}
    finally {setBusy(false)}
  }
  return <>
    <div className="heading"><div><span className="eyebrow">DRIVER WORKSPACE</span><h1>My shift</h1></div>
      <button className="outline" onClick={() => refresh().catch(err => setError(err.message))}>Refresh assignments</button>
    </div>
    {error && <p className="alert error" role="alert">{error}</p>}
    {notice && <p className="alert success" role="status">{notice}</p>}
    <section className="panel shift"><div><h2>Today’s attendance</h2><p>{attendance ? attendance.day + ' · ' + attendance.status : 'Waiting for check-in'}</p></div>
      <button className="primary" disabled={busy || !!attendance} onClick={() => act(attendancePath,'Attendance recorded')}>{attendance ? 'Recorded' : 'Mark present'}</button>
    </section>
    <h2>My shipments</h2>
    {!trips.length && <p className="empty">No trips assigned. Refresh after dispatch schedules a shipment.</p>}
    {trips.map(trip => {
      const order = shipments.find(s => s.id === trip.shipment_id)
      if (!order) return null
      const path = '/api/trips/' + trip.id + '/'
      const active = ['In Transit','Delayed','Stopped'].includes(trip.status)
      return <section key={trip.id} className="panel shipment-card">
        <div className="heading"><div><span className="eyebrow">{order.shipment_id}</span><h2>{order.origin} → {order.destination}</h2></div>
          <span className="badge">{trip.status}</span></div>
        <p>Departure {new Date(trip.scheduled_departure).toLocaleString()} · {order.weight_kg} kg</p>
        <div className="button-row">
          {trip.status === 'Scheduled' && <button className="primary" disabled={busy} onClick={() => act(path+'start','Shipment started')}>Start shipment</button>}
          {active && <>
            {trip.status !== 'Stopped' && <button className="outline" disabled={busy} onClick={() => act(path+'stop','Shipment stopped')}>Stop shipment</button>}
            {trip.status !== 'In Transit' && <button className="outline" disabled={busy} onClick={() => act(path+'resume','Shipment resumed')}>Resume shipment</button>}
            <button className="primary" disabled={busy} onClick={() => window.confirm('Confirm delivery of ' + order.shipment_id + '?') && act(path+'deliver','Delivery completed')}>Report completed delivery</button>
          </>}
        </div>
        {active && trip.status !== 'Delayed' && <form className="delay-form" onSubmit={event => {
          event.preventDefault()
          act('/api/shipments/' + encodeURIComponent(order.shipment_id) + '/status','Delay reported',event.currentTarget.reason.value.trim())
        }}><label>Delay reason<input name="reason" maxLength={300} placeholder="Road closure, breakdown or other reason"/></label>
          <button className="outline" disabled={busy}>Report delay</button></form>}
      </section>
    })}
  </>
}
