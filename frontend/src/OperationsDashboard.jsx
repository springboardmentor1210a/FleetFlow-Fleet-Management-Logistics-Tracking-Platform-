import { useEffect, useState } from 'react';
import './operations-dashboard.css';

const SHORTCUTS = {
  administrator: [['Notification Activity', 'notifications']],
  fleet_manager: [['Fleet Management', 'vehicles'], ['Drivers', 'drivers'], ['Trips & Shipments', 'shipments'], ['Trip Scheduling', 'trip-scheduling'], ['Route Planning', 'routes'], ['Maintenance', 'maintenance'], ['Analytics & Reports', 'analytics'], ['Notification Activity', 'notifications']],
  dispatcher: [['Trips & Shipments', 'shipments'], ['Trip Scheduling', 'trip-scheduling'], ['Route Planning', 'routes'], ['Notification Activity', 'notifications']],
};
const FILTERS = [['all', 'All'], ['driver', 'Driver Alerts'], ['dispatcher', 'Dispatch Updates']];
const NEXT_STATUS = {
  pending: ['picked_up'], picked_up: ['in_transit', 'delayed'],
  in_transit: ['out_for_delivery', 'delayed'], out_for_delivery: ['delivered', 'delayed'],
  delayed: ['in_transit', 'out_for_delivery'], delivered: [], cancelled: [],
};
function label(value) {
  return String(value || '').replaceAll('_', ' ').replace(/^./, (letter) => letter.toUpperCase());
}
function dateTime(value) {
  return value ? new Date(value).toLocaleString() : '—';
}

export default function OperationsDashboard({ apiUrl, accessToken, role, apiState, view, onNavigate }) {
  const [overview, setOverview] = useState(null);
  const [users, setUsers] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [trips, setTrips] = useState([]);
  const [filter, setFilter] = useState('all');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState('');
  const normalizedRole = role === 'admin' ? 'administrator' : role;

  async function request(path, options = {}) {
    const response = await fetch(`${apiUrl}${path}`, {
      ...options, headers: { Authorization: `Bearer ${accessToken}`, ...options.headers },
    });
    const data = await response.json();
    if (!response.ok) throw new Error(typeof data.detail === 'string' ? data.detail : 'Could not load data.');
    return data;
  }

  async function refresh() {
    setLoading(true);
    setError('');
    try {
      if (view === 'notifications') {
        setNotifications(await request('/api/notifications/list'));
      } else if (normalizedRole === 'driver') {
        setTrips(await request('/api/trips'));
      } else {
        const [summary, people] = await Promise.all([
          request('/api/analytics/overview'),
          normalizedRole === 'administrator' ? request('/api/users') : Promise.resolve([]),
        ]);
        setOverview(summary);
        setUsers(people);
      }
    } catch (err) {
      setError(err.message || 'Could not load dashboard data.');
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => { refresh(); }, [apiUrl, accessToken, role, view]);
  useEffect(() => {
    if (role !== 'driver' || view !== 'assigned-trips') return undefined;
    const timer = window.setInterval(() => {
      request('/api/trips').then(setTrips).catch(() => {});
    }, 20000);
    return () => window.clearInterval(timer);
  }, [apiUrl, accessToken, role, view]);

  async function updateStatus(trip, status) {
    setBusy(String(trip.trip_id));
    setError('');
    setMessage('');
    try {
      await request(`/api/shipments/${trip.shipment_id}/status`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status }),
      });
      setMessage(`Shipment ${trip.tracking_number} updated.`);
      await refresh();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy('');
    }
  }
  async function queueJob(job) {
    setBusy(job);
    setError('');
    setMessage('');
    try {
      await request(`/api/jobs/${job}/queue`, { method: 'POST' });
      setMessage(`${label(job)} checks queued. Refresh after the worker completes them.`);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy('');
    }
  }

  const heading = view === 'notifications' ? 'Notification activity' : {
    administrator: 'Platform overview', fleet_manager: 'Fleet operations',
    dispatcher: 'Dispatch overview', driver: 'Assigned trips & live status updates',
  }[normalizedRole];
  const visibleNotifications = notifications.filter((item) => filter === 'all' || item.audience === filter);
  const metrics = normalizedRole === 'administrator'
    ? [['API status', apiState], ['Users', overview ? users.length : null], ['Recent job runs', overview?.background_jobs?.length]]
    : normalizedRole === 'fleet_manager'
      ? [['Fleet vehicles', overview?.fleet.total], ['Available', overview?.fleet.available], ['Assigned', overview?.fleet.assigned], ['Maintenance attention', overview ? overview.maintenance.scheduled + overview.maintenance.in_progress : null]]
      : [['Open shipments', overview ? Object.entries(overview.shipments).filter(([key]) => !['delivered', 'cancelled'].includes(key)).reduce((sum, [, count]) => sum + count, 0) : null], ['Planned or active trips', overview ? overview.trips.scheduled + overview.trips.in_progress : null]];

  return <section className="operations-home">
    <div className="panel-heading management-heading">
      <div><h2>{heading}</h2><p>{view === 'notifications' ? 'Review individual driver alerts and dispatch updates.' : normalizedRole === 'driver' ? 'View your vehicle assignments and update shipment progress.' : 'Review your operational overview.'}</p></div>
      <button className="secondary-button" onClick={refresh} disabled={loading}>{loading ? 'Refreshing…' : 'Refresh'}</button>
    </div>
    {error && <p className="form-error" role="alert">{error}</p>}
    {message && <p className="operations-note" role="status">{message}</p>}
    {view === 'notifications' ? <>
      <div className="operations-filters" aria-label="Filter notifications">
        {FILTERS.map(([value, text]) => <button key={value} className={filter === value ? 'selected' : ''} aria-pressed={filter === value} onClick={() => setFilter(value)}>{text}</button>)}
      </div>
      <div className="notification-grid">
        {visibleNotifications.map((item) => <article className="notification-card" key={item.notification_id}>
          <span className={`notification-tag ${item.audience}`}>{item.audience === 'driver' ? 'Driver alert' : 'Dispatch update'}</span>
          <h3>{item.title}</h3><p>{item.description}</p>
          <time dateTime={item.created_at}>{dateTime(item.created_at)}</time>
        </article>)}
      </div>
      {!loading && !visibleNotifications.length && <p className="operations-note">No notifications in this category.</p>}
    </> : normalizedRole === 'driver' ? <>
      <div className="assignment-grid">
        {trips.map((trip) => <article className="assignment-card" key={trip.trip_id}>
          <span className="notification-tag driver">{label(trip.shipment_status)}</span>
          <h3>{trip.tracking_number}</h3>
          <dl><dt>Assigned vehicle</dt><dd>{trip.registration_no}</dd>
            <dt>Pickup</dt><dd>{trip.origin}</dd><dt>Destination</dt><dd>{trip.destination}</dd>
            <dt>Planned departure</dt><dd>{dateTime(trip.planned_departure)}</dd>
            <dt>Trip status</dt><dd>{label(trip.status)}</dd></dl>
          <div className="operations-links">
            {(NEXT_STATUS[trip.shipment_status] || []).filter(() => ['scheduled', 'in_progress'].includes(trip.status)).map((status) =>
              <button key={status} className="secondary-button" disabled={!!busy} onClick={() => updateStatus(trip, status)}>Mark {label(status).toLowerCase()}</button>)}
          </div>
        </article>)}
      </div>
      {!loading && !trips.length && <p className="operations-note">No assigned trips found. Your driver profile must share your account email.</p>}
    </> : <>
      <div className="operations-metrics">
        {metrics.map(([name, value]) => <article key={name}><span>{name}</span><strong>{value ?? '—'}</strong></article>)}
      </div>
      {normalizedRole === 'administrator' && <>
        <h3>Users</h3>
        <div className="table-wrap"><table className="fleet-table"><thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Status</th></tr></thead>
          <tbody>{users.map((user) => <tr key={user.user_id}><td>{user.full_name}</td><td>{user.email}</td><td>{label(user.role)}</td><td>{user.is_active ? 'Active' : 'Inactive'}</td></tr>)}
            {!users.length && <tr><td colSpan="4" className="table-empty">No users to display.</td></tr>}</tbody></table></div>
      </>}
      {['administrator', 'fleet_manager'].includes(normalizedRole) && <>
        <h3>Celery job logs</h3>
        {normalizedRole === 'fleet_manager' && <div className="operations-links">{['maintenance', 'delivery'].map((job) =>
          <button key={job} className="secondary-button" disabled={!!busy} onClick={() => queueJob(job)}>{busy === job ? 'Queuing…' : `Queue ${job} checks`}</button>)}</div>}
        <div className="table-wrap"><table className="fleet-table"><thead><tr><th>Job</th><th>Status</th><th>Started</th><th>Result</th></tr></thead>
          <tbody>{(overview?.background_jobs || []).map((run) => <tr key={run.run_id}><td>{run.job_name}</td><td>{label(run.status)}</td><td>{dateTime(run.started_at)}</td><td>{run.summary || 'In progress'}</td></tr>)}
            {!overview?.background_jobs?.length && <tr><td colSpan="4" className="table-empty">No job runs recorded yet.</td></tr>}</tbody></table></div>
      </>}
      <h3>Quick links</h3>
      <div className="operations-links operations-shortcuts">{(SHORTCUTS[normalizedRole] || []).map(([text, page]) =>
        <button className="secondary-button" key={page} onClick={() => onNavigate(page)}>{text} →</button>)}</div>
    </>}
  </section>;
}
