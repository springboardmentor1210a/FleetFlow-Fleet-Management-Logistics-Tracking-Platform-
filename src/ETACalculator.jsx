
import { useState } from 'react'

export default function ETACalculator() {
  const [distance, setDistance] = useState(120)
  const [speed, setSpeed] = useState(60)
  const [travelled, setTravelled] = useState(0)
  const [scheduled, setScheduled] = useState('')

  const total = Number(distance) || 0
  const avgSpeed = Number(speed) || 0
  const done = Number(travelled) || 0

  const remaining = Math.max(total - done, 0)
  const progress = total > 0 ? Math.min((done / total) * 100, 100) : 0
  const minutes = avgSpeed > 0 ? Math.round((remaining / avgSpeed) * 60) : 0

  const arrival = new Date(Date.now() + minutes * 60000)
  const arrivalTime = arrival.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit'
  })

  let status = 'In Transit'
  if (remaining === 0 && total > 0) {
    status = 'Completed'
  } else if (minutes <= 60 && remaining > 0) {
    status = 'Arriving Soon'
  } else if (scheduled && avgSpeed > 0) {
    status = arrival.getTime() > new Date(scheduled).getTime() + 15 * 60000
      ? 'Delayed'
      : 'On Time'
  }

  return (
    <div style={{ padding: 24, color: '#1e293b' }}>
      <h2>ETA Calculator</h2>
      <p>Estimate vehicle arrival and trip progress.</p>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(180px, 1fr))', gap: 16 }}>
        <label>
          Total Distance (km)
          <input style={inputStyle} type="number" min="1" value={distance}
            onChange={e => setDistance(e.target.value)} />
        </label>

        <label>
          Average Speed (km/h)
          <input style={inputStyle} type="number" min="1" value={speed}
            onChange={e => setSpeed(e.target.value)} />
        </label>

        <label>
          Distance Travelled (km)
          <input style={inputStyle} type="number" min="0" max={distance} value={travelled}
            onChange={e => setTravelled(e.target.value)} />
        </label>

        <label>
          Scheduled Arrival (Optional)
          <input style={inputStyle} type="datetime-local" value={scheduled}
            onChange={e => setScheduled(e.target.value)} />
        </label>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(160px, 1fr))', gap: 16, marginTop: 20 }}>
        <div style={cardStyle}>
          <p>Remaining Distance</p>
          <h2>{remaining} km</h2>
        </div>

        <div style={cardStyle}>
          <p>Estimated Travel Time</p>
          <h2>{Math.floor(minutes / 60)}h {minutes % 60}m</h2>
        </div>

        <div style={cardStyle}>
          <p>Estimated Arrival</p>
          <h2>{arrivalTime}</h2>
          <small>{arrival.toLocaleDateString()}</small>
        </div>

        <div style={cardStyle}>
          <p>Delivery Status</p>
          <h2>{status}</h2>
        </div>
      </div>

      <div style={{ ...cardStyle, marginTop: 20 }}>
        <h3>Trip Progress: {progress.toFixed(0)}%</h3>
        <div style={{ background: '#e2e8f0', height: 14, borderRadius: 10, overflow: 'hidden' }}>
          <div style={{ width: `${progress}%`, height: '100%', background: '#2563eb' }} />
        </div>
        <p>{done} km travelled out of {total} km</p>
      </div>
    </div>
  )
}

const inputStyle = {
  display: 'block',
  width: '100%',
  padding: 10,
  marginTop: 8,
  boxSizing: 'border-box'
}

const cardStyle = {
  padding: 18,
  background: '#ffffff',
  border: '1px solid #e2e8f0',
  borderRadius: 12
}
