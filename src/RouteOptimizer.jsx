
import { useState } from 'react'

export default function RouteOptimizer() {
  const [speed, setSpeed] = useState(60)
  const [fuelPrice, setFuelPrice] = useState(100)
  const [mileage, setMileage] = useState(5)

  const routes = [
    { name: 'Route A', distance: 350, traffic: 'Low', factor: 1 },
    { name: 'Route B', distance: 420, traffic: 'Medium', factor: 1.15 },
    { name: 'Route C', distance: 500, traffic: 'High', factor: 1.3 }
  ]

  const bestRoute = routes.reduce((best, route) =>
    route.distance < best.distance ? route : best
  )

  const longest = Math.max(...routes.map(r => r.distance))
  const saved = longest - bestRoute.distance

  const card = {
    background: '#ffffff',
    padding: 20,
    borderRadius: 12,
    border: '1px solid #e2e8f0'
  }

  const input = {
    padding: 10,
    width: '100%',
    marginTop: 8,
    border: '1px solid #cbd5e1',
    borderRadius: 8,
    boxSizing: 'border-box'
  }

  return (
    <div style={{ padding: 24, color: '#1e293b' }}>
      <h2>Route Optimization</h2>
      <p>Compare routes, travel time and estimated fuel costs.</p>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(150px, 1fr))', gap: 15, margin: '20px 0' }}>
        <label>
          Average Speed (km/h)
          <input style={input} type="number" min="1" value={speed}
            onChange={e => setSpeed(e.target.value)} />
        </label>

        <label>
          Fuel Price (₹/Liter)
          <input style={input} type="number" min="0" value={fuelPrice}
            onChange={e => setFuelPrice(e.target.value)} />
        </label>

        <label>
          Vehicle Mileage (km/L)
          <input style={input} type="number" min="1" value={mileage}
            onChange={e => setMileage(e.target.value)} />
        </label>
      </div>

      <div style={{ ...card, marginBottom: 20, background: '#ecfdf5', borderColor: '#86efac' }}>
        <h3 style={{ color: '#15803d' }}>🏆 Best Route: {bestRoute.name}</h3>
        <p>Shortest distance: {bestRoute.distance} km</p>
        <p>Distance saved compared to longest route: {saved} km</p>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 16 }}>
        {routes.map(route => {
          const hours = speed > 0 ? route.distance / Number(speed) * route.factor : 0
          const fuel = mileage > 0 ? (route.distance / Number(mileage)) * Number(fuelPrice) : 0
          const isBest = route.name === bestRoute.name

          return (
            <div key={route.name} style={{
              ...card,
              border: isBest ? '2px solid #22c55e' : '1px solid #e2e8f0'
            }}>
              <h3>{route.name} {isBest ? '⭐ BEST' : ''}</h3>
              <p>Distance: <b>{route.distance} km</b></p>
              <p>Traffic: <b>{route.traffic}</b></p>
              <p>Estimated Time: <b>{Math.floor(hours)}h {Math.round((hours % 1) * 60)}m</b></p>
              <p>Estimated Fuel Cost: <b>₹{Math.round(fuel).toLocaleString('en-IN')}</b></p>
            </div>
          )
        })}
      </div>

      <div style={{ ...card, marginTop: 20 }}>
        <h3>Route Savings Summary</h3>
        <p>Distance saved: <b>{saved} km</b></p>
        <p>Estimated fuel cost for best route: <b>₹{Math.round(bestRoute.distance / (Number(mileage) || 1) * Number(fuelPrice)).toLocaleString('en-IN')}</b></p>
        <p>Estimated time for best route: <b>{speed > 0 ? Math.floor(bestRoute.distance / Number(speed)) : 0}h {speed > 0 ? Math.round(((bestRoute.distance / Number(speed)) % 1) * 60) : 0}m</b></p>
      </div>

      <p style={{ marginTop: 20, color: '#64748b', fontSize: 13 }}>
        Note: Route distances and traffic levels are sample data for demonstration.
      </p>
    </div>
  )
}
