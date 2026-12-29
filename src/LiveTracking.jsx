import { useState, useEffect } from 'react'
import { MapContainer, TileLayer, Marker, Popup } from 'react-leaflet'
import { useMap } from 'react-leaflet'
import 'leaflet/dist/leaflet.css'

function MapUpdater({ position }) {
  const map = useMap()

  useEffect(() => {
    map.setView(position, 15)
  }, [position, map])

  return null
}

export default function LiveTracking() {
  const [location, setLocation] = useState(null)
  const [connected, setConnected] = useState(false)
  const [tracking, setTracking] = useState(false)

  const defaultPosition = [17.385, 78.4867]

  const position = location
    ? [location.latitude, location.longitude]
    : defaultPosition

  useEffect(() => {
    if (!tracking) return

    const ws = new WebSocket('ws://127.0.0.1:8000/ws/tracking')

    ws.onopen = () => setConnected(true)

    ws.onmessage = (event) => {
      const data = JSON.parse(event.data)
      setLocation(data)
    }

    ws.onclose = () => setConnected(false)
    ws.onerror = () => setConnected(false)

    return () => {
      ws.close()
      setConnected(false)
    }
  }, [tracking])

  return (
    <div className="tracking-card">
      <h2>Real-Time Vehicle Tracking</h2>

      <p>Vehicle: VH-101</p>

      <p>
        Connection:{' '}
        {connected ? '🟢 WebSocket Connected' : '🔴 Disconnected'}
      </p>

      <button onClick={() => setTracking(!tracking)}>
        {tracking ? 'Stop Tracking' : 'Start Live Tracking'}
      </button>

      <div className="tracking-location">
        <h3>Live GPS Coordinates</h3>

        {location ? (
          <>
            <p>Latitude: {location.latitude}</p>
            <p>Longitude: {location.longitude}</p>
            <p>Status: {location.status}</p>
          </>
        ) : (
          <p>Waiting for vehicle location...</p>
        )}
      </div>

      <h3>Live Vehicle Map</h3>

      <div style={{
        height: '400px',
        width: '100%',
        borderRadius: '12px',
        overflow: 'hidden'
      }}>
        <MapContainer
          center={defaultPosition}
          zoom={15}
          style={{ height: '100%', width: '100%' }}
        >
          <MapUpdater position={position} />

          <TileLayer
            attribution='&copy; OpenStreetMap contributors'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />

          <Marker position={position}>
            <Popup>
              <strong>Vehicle VH-101</strong>
              <br />
              {location ? 'Vehicle is moving' : 'Waiting for location'}
            </Popup>
          </Marker>
        </MapContainer>
      </div>
    </div>
  )
}