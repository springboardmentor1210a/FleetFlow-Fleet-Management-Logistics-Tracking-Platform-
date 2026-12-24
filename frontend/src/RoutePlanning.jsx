import { useState } from 'react';
import RouteComparisonMap from './RouteComparisonMap.jsx';
import './route.css';

const LOCATIONS = [
  ['whitefield', 'Whitefield, Bengaluru'],
  ['bengaluru_central', 'Bengaluru Central'],
  ['peenya', 'Peenya Logistics Hub'],
  ['yelahanka', 'Yelahanka'],
  ['devanahalli', 'Devanahalli'],
  ['doddaballapur', 'Doddaballapur'],
  ['tumakuru', 'Tumakuru Distribution Hub'],
  ['chikkaballapur_hub', 'Chikkaballapur Solar Hub'],
  ['hosur', 'Hosur Industrial Hub'],
  ['mandya', 'Mandya Distribution Hub'],
  ['mysuru', 'Mysuru Distribution Centre'],
];

function durationLabel(minutes) {
  const hours = Math.floor(minutes / 60);
  const remaining = minutes % 60;
  return hours ? `${hours} hr ${remaining} min` : `${remaining} min`;
}

function defaultDepartureValue() {
  const departure = new Date(Date.now() + 60 * 60 * 1000);
  departure.setMinutes(0, 0, 0);
  return new Date(departure.getTime() - departure.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}

function localInputValue(isoValue) {
  const date = new Date(isoValue);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}

function arrivalLabel(value) {
  return value ? new Date(value).toLocaleString() : 'Not calculated';
}

function moneyLabel(value) {
  return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(value || 0);
}

function RouteOptionCard({ route, title, badge, recommended, onSchedule }) {
  return (
    <article className={`route-option-card ${recommended ? 'recommended' : ''}`}>
      <div className="route-option-heading">
        <h3>{title}</h3>
        <span className={`route-option-badge ${recommended ? 'recommended-badge' : 'direct-badge'}`}>{badge}</span>
      </div>
      <p className="route-option-stops">{route.stops.join(' → ')}</p>
      <dl className="route-option-metrics">
        <div><dt>Distance</dt><dd>{route.distance_km} km</dd></div>
        <div><dt>Estimated time</dt><dd>{durationLabel(route.estimated_minutes)}</dd></div>
        <div><dt>Traffic level</dt><dd><span className={`traffic-tag ${route.traffic_level}`}>{route.traffic_level}</span></dd></div>
        <div><dt>Estimated fuel</dt><dd>{Number(route.estimated_fuel_l).toFixed(1)} L</dd></div>
        <div><dt>Estimated cost</dt><dd>{moneyLabel(route.estimated_cost_inr)}</dd></div>
        <div><dt>Calculated ETA</dt><dd>{arrivalLabel(route.estimated_arrival_at)}</dd></div>
      </dl>
      <button className={recommended ? 'primary-button' : 'secondary-button'} type="button" onClick={onSchedule}>Schedule trip with this route</button>
    </article>
  );
}

export default function RoutePlanning({ apiUrl, accessToken, onScheduleTrip }) {
  const [origin, setOrigin] = useState('whitefield');
  const [destination, setDestination] = useState('chikkaballapur_hub');
  const [waypoint, setWaypoint] = useState('');
  const [trafficMode, setTrafficMode] = useState('normal');
  const [departureAt, setDepartureAt] = useState(defaultDepartureValue);
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function handlePlan(event) {
    event.preventDefault();
    setLoading(true); setError(''); setResult(null);
    try {
      const response = await fetch(`${apiUrl}/api/routes/optimize`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          origin, destination, waypoint: waypoint || null, traffic_mode: trafficMode,
          departure_at: new Date(departureAt).toISOString(),
        }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.detail || 'Could not calculate routes.');
      setResult(data);
    } catch (requestError) {
      setError(requestError.message || 'Could not calculate routes. Check that the backend is running.');
    } finally { setLoading(false); }
  }

  function scheduleRoute(route, label) {
    onScheduleTrip({
      planned_departure: localInputValue(result.departure_at),
      planned_arrival: localInputValue(route.estimated_arrival_at),
      origin: result.origin,
      destination: result.destination,
      waypoint: result.waypoint,
      route_name: label,
      route_stops: route.stops,
    });
  }

  const best = result?.traffic_optimized_route;
  const shortest = result?.shortest_distance_route;
  const invalidSelection = origin === destination || origin === waypoint || destination === waypoint;

  return (
    <section className="panel management-panel route-page">
      <div className="panel-heading management-heading">
        <div><h2>Route planning</h2><p>Compare the shortest path with a route that accounts for sample traffic levels.</p></div>
        <span className="route-demo-badge">Demo traffic data</span>
      </div>

      <form className="route-form" onSubmit={handlePlan}>
        <label>Origin<select value={origin} onChange={(event) => setOrigin(event.target.value)}>
          {LOCATIONS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select></label>
        <label>Destination<select value={destination} onChange={(event) => setDestination(event.target.value)}>
          {LOCATIONS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select></label>
        <label>Optional intermediate stop<select value={waypoint} onChange={(event) => setWaypoint(event.target.value)}>
          <option value="">No intermediate stop</option>
          {LOCATIONS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select></label>
        <label>Traffic scenario<select value={trafficMode} onChange={(event) => setTrafficMode(event.target.value)}>
          <option value="normal">Normal traffic</option><option value="peak">Peak traffic</option>
        </select></label>
        <label>Planned departure<input type="datetime-local" value={departureAt} onChange={(event) => setDepartureAt(event.target.value)} required /></label>
        <button className="primary-button" type="submit" disabled={loading || invalidSelection}>
          {loading ? 'Calculating…' : 'Find best route'}
        </button>
      </form>

      {invalidSelection && <p className="route-hint">Choose different locations for the origin, destination, and intermediate stop.</p>}
      {error && <p className="form-error" role="alert">{error}</p>}
      {!result && !error && <div className="route-empty">Choose an origin and destination, optionally add an intermediate stop, then select <strong>Find best route</strong>.</div>}

      {result && <>
        <div className="route-option-grid">
          <RouteOptionCard route={best} title="Traffic-aware route" badge="Recommended" recommended onSchedule={() => scheduleRoute(best, 'Traffic-aware route')} />
          <RouteOptionCard route={shortest} title="Shortest distance route" badge="Direct Path" onSchedule={() => scheduleRoute(shortest, 'Shortest route')} />
        </div>
        <section className="route-map-section">
          <div className="route-segments-heading"><div><h3>Route comparison map</h3><p>Compare both paths across the selected hubs.</p></div></div>
          <RouteComparisonMap trafficRoute={best.route_points} shortestRoute={shortest.route_points} />
          <div className="route-map-legend"><span><i className="legend-traffic" />Traffic-aware route</span><span><i className="legend-shortest" />Shortest route</span><span><i className="legend-stop origin">A</i>Origin</span><span><i className="legend-stop waypoint">W</i>Waypoints</span><span><i className="legend-stop destination">B</i>Destination</span></div>
        </section>
        <p className="route-footer-note">Demo estimates use 5 km/L at ₹95/L; route, traffic, ETA and map lines are illustrative—not live navigation.</p>
      </>}
    </section>
  );
}
