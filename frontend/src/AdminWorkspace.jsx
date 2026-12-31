import { useEffect, useState } from 'react';
import './admin-workspace.css';

const SOURCES = {
  dashboard: { overview: '/api/analytics/overview', api: '/api/health', database: '/api/health/database', users: '/api/users' },
  'admin-fleet': { vehicles: '/api/vehicles' },
  'admin-drivers': { drivers: '/api/drivers/attendance' },
  'admin-analytics': { overview: '/api/analytics/overview' },
  'admin-shipments': { shipments: '/api/shipments' },
  'admin-maintenance': { records: '/api/maintenance', alerts: '/api/analytics/alerts' },
  'admin-system': { overview: '/api/analytics/overview', notifications: '/api/notifications/list' },
  'admin-users': { users: '/api/users' },
};

const label = (value) => String(value ?? '').replaceAll('_', ' ').replace(/^./, (c) => c.toUpperCase());
const time = (value) => value ? new Date(value).toLocaleString() : '—';
const number = (value) => value == null ? '—' : Number(value).toLocaleString();
const sum = (values) => Object.values(values || {}).reduce((total, value) => total + Number(value), 0);

function Metrics({ items }) {
  return <div className="operations-metrics admin-metrics">{items.map(([name, value]) =>
    <article key={name}><span>{name}</span><strong>{value ?? '—'}</strong></article>)}</div>;
}

function Table({ title, columns, rows = [], rowKey, empty = 'No records to display.' }) {
  return <section className="admin-section"><h3>{title}</h3><div className="table-wrap"><table className="fleet-table">
    <thead><tr>{columns.map(([name]) => <th key={name} scope="col">{name}</th>)}</tr></thead>
    <tbody>{rows.map((row, index) => <tr key={rowKey ? rowKey(row) : index}>{columns.map(([name, get]) =>
      <td key={name}>{get(row) ?? '—'}</td>)}</tr>)}
      {!rows.length && <tr><td className="table-empty" colSpan={columns.length}>{empty}</td></tr>}
    </tbody></table></div></section>;
}

function Breakdown({ title, values }) {
  return <Table title={title} rows={Object.entries(values || {}).map(([status, count]) => ({ status, count }))}
    columns={[[ 'Status', (r) => label(r.status) ], [ 'Count', (r) => number(r.count) ]]} />;
}

export default function AdminWorkspace({ apiUrl, accessToken, view, onNavigate, tabs }) {
  const [data, setData] = useState({});
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(true);
  const [refreshKey, setRefreshKey] = useState(0);
  const [updated, setUpdated] = useState(null);
  const sources = SOURCES[view] || {};

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    Promise.all(Object.entries(SOURCES[view] || {}).map(async ([key, path]) => {
      try {
        const response = await fetch(`${apiUrl}${path}`, {
          signal: controller.signal, headers: { Authorization: `Bearer ${accessToken}` },
        });
        if (!response.ok) throw new Error(`Request failed (${response.status}).`);
        return { key, value: await response.json() };
      } catch (error) { return { key, error: error.message || 'Could not load data.' }; }
    })).then((results) => {
      if (controller.signal.aborted) return;
      setData(Object.fromEntries(results.filter((r) => !r.error).map((r) => [r.key, r.value])));
      setErrors(Object.fromEntries(results.filter((r) => r.error).map((r) => [r.key, r.error])));
      setUpdated(new Date()); setLoading(false);
    });
    return () => controller.abort();
  }, [apiUrl, accessToken, view, refreshKey]);

  useEffect(() => {
    if (view !== 'admin-system') return undefined;
    const timer = window.setInterval(() => setRefreshKey((key) => key + 1), 15000);
    return () => window.clearInterval(timer);
  }, [view]);

  const overview = data.overview;
  const fleet = data.vehicles || [];
  const drivers = data.drivers || [];
  const maintenance = data.records || [];
  const title = tabs.find(([id]) => id === view)?.[1] || 'Admin Dashboard';
  const status = (value) => <span className="admin-status">{label(value)}</span>;
  const overviewMetrics = overview ? [
    ['Fleet vehicles', overview.fleet.total], ['Shipments', sum(overview.shipments)],
    ['Trips', sum(overview.trips)], ['Maintenance records', sum(overview.maintenance)],
  ] : [];

  return <section className="operations-home admin-workspace" aria-label={title}>
    <div className="panel-heading management-heading"><div><h2>{title}</h2>
      <p>{view === 'dashboard' ? 'Platform summary and service health.' : 'Read-only platform monitoring.'}</p></div>
      <button className="secondary-button" disabled={loading} onClick={() => setRefreshKey((key) => key + 1)}>{loading ? 'Refreshing…' : 'Refresh'}</button>
    </div>
    {Object.entries(errors).map(([key, message]) => <p key={key} className="form-error" role="alert">{label(key)}: {message}</p>)}
    {loading && !updated && <p className="operations-note">Loading {title.toLowerCase()}…</p>}

    {view === 'dashboard' && <>
      {overview && <Metrics items={[...overviewMetrics, ['Registered users', data.users?.length]]} />}
      <h3>Service health</h3>
      <Metrics items={[[ 'API', data.api?.status === 'ok' ? 'Online' : errors.api ? 'Unavailable' : '—' ],
        [ 'Database', data.database?.status === 'ok' ? 'Connected' : errors.database ? 'Unavailable' : '—' ]]} />
      <h3>Quick overview</h3><div className="operations-links operations-shortcuts">{tabs.filter(([id]) => !['dashboard', 'profile'].includes(id)).map(([id, name]) =>
        <button className="secondary-button" key={id} onClick={() => onNavigate(id)}>{name} →</button>)}</div>
    </>}
    {view === 'admin-fleet' && data.vehicles && <>
      <Metrics items={[[ 'Total vehicles', fleet.length ], ...['available', 'assigned', 'maintenance', 'inactive'].map((s) => [label(s), fleet.filter((v) => v.current_status === s).length])]} />
      <Table title="Vehicle inventory" rows={fleet} rowKey={(r) => r.vehicle_id} columns={[
        ['ID', (r) => r.vehicle_id], ['Registration', (r) => r.registration_no], ['Type', (r) => r.vehicle_type],
        ['Capacity (kg)', (r) => number(r.capacity_kg)], ['Fuel', (r) => r.fuel_type], ['Status', (r) => status(r.current_status)],
      ]} />
    </>}
    {view === 'admin-drivers' && data.drivers && <>
      <Metrics items={[[ 'Drivers', drivers.length ], ['Checked in', drivers.filter((r) => r.today?.status === 'checked_in').length],
        ['Completed trips', drivers.reduce((n, r) => n + r.performance.completed_trips, 0)]]} />
      <Table title="Driver performance" rows={drivers} rowKey={(r) => r.driver.driver_id} columns={[
        ['Driver', (r) => r.driver.full_name], ['Status', (r) => status(r.driver.current_status)],
        ['Today’s attendance', (r) => r.today ? label(r.today.status) : 'No session'],
        ['Total trips', (r) => r.performance.total_trips], ['Completed', (r) => r.performance.completed_trips],
        ['Active', (r) => r.performance.active_trips], ['On time', (r) => r.performance.on_time_percentage == null ? '—' : `${r.performance.on_time_percentage}%`],
      ]} />
    </>}
    {view === 'admin-analytics' && overview && <>
      <Metrics items={[...overviewMetrics, ['Fuel entries', overview.fuel.entries], ['Fuel (litres)', number(overview.fuel.litres)],
        ['Fuel spend (₹)', number(overview.fuel.spend)]]} />
      <div className="admin-breakdowns"><Breakdown title="Fleet status" values={overview.fleet} />
        <Breakdown title="Shipment progress" values={overview.shipments} /><Breakdown title="Trip status" values={overview.trips} /></div>
      <Table title="Fuel efficiency" rows={overview.fuel.efficiency} columns={[
        ['Vehicle', (r) => r.registration_no], ['Fuel', (r) => r.fuel_type], ['Distance (km)', (r) => number(r.distance_km)],
        ['km/litre', (r) => number(r.km_per_litre)],
      ]} />
    </>}
    {view === 'admin-shipments' && data.shipments && <Table title="Shipment progress" rows={data.shipments} rowKey={(r) => r.shipment_id} columns={[
      ['Tracking number', (r) => r.tracking_number], ['Origin', (r) => r.origin], ['Destination', (r) => r.destination],
      ['Estimated delivery', (r) => r.estimated_delivery], ['Progress', (r) => status(r.current_status)],
    ]} />}
    {view === 'admin-maintenance' && <>
      {data.records && <Table title="Maintenance schedules" rows={maintenance} rowKey={(r) => r.maintenance_id} columns={[
        ['Vehicle', (r) => r.registration_no], ['Service', (r) => r.service_type], ['Scheduled date', (r) => r.scheduled_date], ['Status', (r) => status(r.status)],
      ]} />}
      {data.alerts && <Table title="Active maintenance alerts" rows={data.alerts.filter((r) => `${r.alert_key} ${r.title}`.toLowerCase().includes('maintenance'))}
        rowKey={(r) => r.alert_id} columns={[[ 'Alert', (r) => r.title ], ['Details', (r) => r.description], ['Updated', (r) => time(r.updated_at)]]} />}
    </>}
    {view === 'admin-system' && <>
      <p className="operations-note">Job and notification data refresh automatically every 15 seconds.</p>
      {overview && <Table title="Recent Celery job logs" rows={overview.background_jobs} rowKey={(r) => r.run_id} columns={[
        ['Job', (r) => r.job_name], ['Status', (r) => status(r.status)], ['Started', (r) => time(r.started_at)], ['Result', (r) => r.summary || 'In progress'],
      ]} />}
      {data.notifications && <Table title="Notification activity" rows={data.notifications} rowKey={(r) => r.notification_id} columns={[
        ['Audience', (r) => label(r.audience)], ['Title', (r) => r.title], ['Details', (r) => r.description], ['Created', (r) => time(r.created_at)],
      ]} />}
    </>}
    {view === 'admin-users' && data.users && <Table title="Registered users" rows={data.users} rowKey={(r) => r.user_id} columns={[
      ['Name', (r) => r.full_name], ['Email', (r) => r.email], ['Role', (r) => label(r.role)], ['Status', (r) => r.is_active ? 'Active' : 'Inactive'],
    ]} />}
    {updated && Object.keys(sources).length > 0 && <p className="table-count">Last checked {updated.toLocaleTimeString()}</p>}
  </section>;
}
