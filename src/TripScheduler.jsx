
import { useState } from 'react'

export default function TripScheduler() {
  const [vehicle, setVehicle] = useState('VH-101')
  const [driver, setDriver] = useState('')
  const [origin, setOrigin] = useState('')
  const [destination, setDestination] = useState('')
  const [date, setDate] = useState('')
  const [time, setTime] = useState('')
  const [trips, setTrips] = useState([])
  const [message, setMessage] = useState('')

  const scheduleTrip = (e) => {
    e.preventDefault()

    if (!driver || !origin || !destination || !date || !time) {
      setMessage('Please fill in all trip details.')
      return
    }

    const newTrip = {
      id: Date.now(),
      vehicle,
      driver,
      origin,
      destination,
      date,
      time,
      status: 'Scheduled'
    }

    setTrips(prev => [...prev, newTrip])
    setMessage('Trip scheduled successfully!')
    setDriver('')
    setOrigin('')
    setDestination('')
    setDate('')
    setTime('')
  }

  const updateStatus = (id, newStatus) => {
    setTrips(prev =>
      prev.map(trip =>
        trip.id === id ? { ...trip, status: newStatus } : trip
      )
    )
  }

  const deleteTrip = (id) => {
    setTrips(prev => prev.filter(trip => trip.id !== id))
  }

  const totalTrips = trips.length
  const scheduledTrips = trips.filter(t => t.status === 'Scheduled').length
  const activeTrips = trips.filter(t => t.status === 'In Progress').length
  const completedTrips = trips.filter(t => t.status === 'Completed').length

  const fieldStyle = {
    width: '100%',
    boxSizing: 'border-box',
    padding: 11,
    marginTop: 6,
    border: '1px solid #cbd5e1',
    borderRadius: 8
  }

  const cardStyle = {
    padding: 18,
    background: '#fff',
    border: '1px solid #e2e8f0',
    borderRadius: 12
  }

  return (
    <div style={{ padding: 24, color: '#1e293b' }}>
      <h2>Trip Scheduling</h2>
      <p>Create, assign and manage fleet trips.</p>

      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))',
        gap: 14,
        margin: '20px 0'
      }}>
        <div style={cardStyle}>
          <p>Total Trips</p>
          <h2>{totalTrips}</h2>
        </div>
        <div style={cardStyle}>
          <p>Scheduled</p>
          <h2>{scheduledTrips}</h2>
        </div>
        <div style={cardStyle}>
          <p>In Progress</p>
          <h2>{activeTrips}</h2>
        </div>
        <div style={cardStyle}>
          <p>Completed</p>
          <h2>{completedTrips}</h2>
        </div>
      </div>

      <form onSubmit={scheduleTrip} style={{ ...cardStyle, marginBottom: 24 }}>
        <h3>Schedule New Trip</h3>

        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
          gap: 16
        }}>
          <label>
            Vehicle
            <select style={fieldStyle} value={vehicle} onChange={e => setVehicle(e.target.value)}>
              <option>VH-101</option>
              <option>VH-102</option>
              <option>VH-103</option>
              <option>VH-104</option>
              <option>VH-105</option>
            </select>
          </label>

          <label>
            Driver Name
            <input style={fieldStyle} placeholder="Enter driver name" value={driver}
              onChange={e => setDriver(e.target.value)} />
          </label>

          <label>
            Origin
            <input style={fieldStyle} placeholder="Starting location" value={origin}
              onChange={e => setOrigin(e.target.value)} />
          </label>

          <label>
            Destination
            <input style={fieldStyle} placeholder="Destination location" value={destination}
              onChange={e => setDestination(e.target.value)} />
          </label>

          <label>
            Departure Date
            <input style={fieldStyle} type="date" value={date}
              onChange={e => setDate(e.target.value)} />
          </label>

          <label>
            Departure Time
            <input style={fieldStyle} type="time" value={time}
              onChange={e => setTime(e.target.value)} />
          </label>
        </div>

        {message && <p style={{ marginTop: 12 }}>{message}</p>}

        <button type="submit" style={{
          marginTop: 18,
          padding: '12px 20px',
          background: '#2563eb',
          color: 'white',
          border: 'none',
          borderRadius: 8,
          cursor: 'pointer'
        }}>
          Schedule Trip
        </button>
      </form>

      <div style={cardStyle}>
        <h3>Scheduled Trips</h3>

        {trips.length === 0 ? (
          <p>No trips scheduled yet. Create your first trip above.</p>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 700 }}>
              <thead>
                <tr>
                  {['Vehicle', 'Driver', 'Route', 'Date / Time', 'Status', 'Actions'].map(item => (
                    <th key={item} style={{ padding: 12, textAlign: 'left', borderBottom: '1px solid #e2e8f0' }}>
                      {item}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {trips.map(trip => (
                  <tr key={trip.id}>
                    <td style={{ padding: 12 }}>{trip.vehicle}</td>
                    <td style={{ padding: 12 }}>{trip.driver}</td>
                    <td style={{ padding: 12 }}>{trip.origin} → {trip.destination}</td>
                    <td style={{ padding: 12 }}>{trip.date} / {trip.time}</td>
                    <td style={{ padding: 12 }}>
                      <select value={trip.status} onChange={e => updateStatus(trip.id, e.target.value)}>
                        <option>Scheduled</option>
                        <option>In Progress</option>
                        <option>Completed</option>
                      </select>
                    </td>
                    <td style={{ padding: 12 }}>
                      <button onClick={() => deleteTrip(trip.id)} style={{
                        background: '#fee2e2',
                        color: '#b91c1c',
                        border: 'none',
                        borderRadius: 6,
                        padding: '7px 10px',
                        cursor: 'pointer'
                      }}>
                        Delete
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}
