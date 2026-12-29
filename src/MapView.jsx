import { MapContainer, TileLayer, Marker, Popup, Polyline } from 'react-leaflet'
import 'leaflet/dist/leaflet.css'

const locations = [
  { name: 'Hyderabad', position: [17.385, 78.4867] },
  { name: 'Vijayawada', position: [16.5062, 80.648] },
  { name: 'Chennai', position: [13.0827, 80.2707] },
  { name: 'Bengaluru', position: [12.9716, 77.5946] },
  { name: 'Mumbai', position: [19.076, 72.8777] },
  { name: 'Delhi', position: [28.6139, 77.209] },
]

export default function MapView() {
  return (
    <div style={{ height: '450px', width: '100%', borderRadius: '12px', overflow: 'hidden' }}>
      <MapContainer
        center={[17.385, 78.4867]}
        zoom={6}
        style={{ height: '100%', width: '100%' }}
      >
        <TileLayer
          attribution='&copy; OpenStreetMap contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />

        {locations.map((location) => (
          <Marker key={location.name} position={location.position}>
            <Popup>
              <strong>{location.name}</strong>
              <br />
              FleetFlow shipment location
            </Popup>
          </Marker>
        ))}

        <Polyline
          positions={[
            [17.385, 78.4867],
            [16.5062, 80.648],
          ]}
          pathOptions={{ color: 'blue', weight: 4 }}
        />
      </MapContainer>
    </div>
  )
}