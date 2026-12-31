import { useEffect, useState } from 'react';
import './driver-workspace.css';

const formatTime = (value) => value ? new Date(value).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }) : '—';
const label = (value) => String(value || '').replaceAll('_', ' ').replace(/^./, (c) => c.toUpperCase());

async function request(apiUrl, token, path, method = 'GET') {
  const response = await fetch(`${apiUrl}${path}`, {
    method, headers: { Authorization: `Bearer ${token}` },
  });
  const data = await response.json();
  if (!response.ok) throw new Error(typeof data.detail === 'string' ? data.detail : 'Could not load driver information.');
  return data;
}

function AttendanceTable({ records }) {
  return <div className="table-wrap"><table className="fleet-table">
    <thead><tr><th>Date</th><th>Check in</th><th>Check out</th><th>Status</th></tr></thead>
    <tbody>{records.map((record) => <tr key={record.attendance_id}>
      <td>{record.attendance_date}</td><td>{formatTime(record.check_in_at)}</td>
      <td>{formatTime(record.check_out_at)}</td><td>{label(record.status)}</td>
    </tr>)}
    {!records.length && <tr><td colSpan="4" className="table-empty">No attendance records yet.</td></tr>}
    </tbody>
  </table></div>;
}

function Performance({ data }) {
  const metrics = [
    ['Total trips', data.total_trips], ['Completed trips', data.completed_trips],
    ['Active trips', data.active_trips],
    ['On-time completion', data.on_time_percentage == null ? '—' : `${data.on_time_percentage}%`],
  ];
  return <>
    <div className="operations-metrics">{metrics.map(([name, value]) =>
      <article key={name}><span>{name}</span><strong>{value}</strong></article>)}</div>
    <p className="workspace-caption">On-time rate uses {data.measured_completions} completed trips with a recorded delivery time.</p>
  </>;
}

export default function DriverWorkspace({ apiUrl, accessToken, view }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  async function refresh() {
    const result = await request(apiUrl, accessToken, '/api/drivers/me/overview');
    setData(result);
  }
  useEffect(() => {
    let active = true;
    request(apiUrl, accessToken, '/api/drivers/me/overview')
      .then((result) => { if (active) setData(result); })
      .catch((err) => { if (active) setError(err.message); });
    const timer = window.setInterval(() => {
      request(apiUrl, accessToken, '/api/drivers/me/overview')
        .then((result) => { if (active) { setData(result); setError(''); } })
        .catch((err) => { if (active) setError(err.message); });
    }, 20000);
    return () => { active = false; window.clearInterval(timer); };
  }, [apiUrl, accessToken, view]);

  async function attend(action) {
    setBusy(true); setError(''); setMessage('');
    try {
      await request(apiUrl, accessToken, `/api/drivers/me/${action}`, 'POST');
      await refresh();
      setMessage(action === 'check-in' ? 'Checked in successfully.' : 'Checked out successfully.');
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }
  return <section className="driver-workspace" aria-label="My driver workspace">
    <div className="workspace-title">
      <h2>{view === 'dashboard' ? 'Driver overview' : view === 'attendance' ? 'Attendance monitoring' : 'Performance & activity'}</h2>
      <p>{view === 'dashboard' ? 'Your profile, assignment and shift summary.' : view === 'attendance' ? 'Manage your shift and review attendance history.' : 'Review trip performance and recent activity.'}</p>
    </div>
    {error && <p className="form-error" role="alert">{error}</p>}
    {message && <p className="profile-success" role="status">{message}</p>}
    {!data && !error && <p className="workspace-caption">Loading driver workspace…</p>}
    {data && <>
      {view === 'dashboard' && <><article className="workspace-card">
        <h3>Driver profile & vehicle</h3>
        <dl className="workspace-details">
          <div><dt>Driver ID</dt><dd>{data.driver.driver_id}</dd></div>
          <div><dt>Full name</dt><dd>{data.driver.full_name}</dd></div>
          <div><dt>License number</dt><dd>{data.driver.license_number}</dd></div>
          <div><dt>License expiry</dt><dd>{data.driver.license_expiry}</dd></div>
          <div><dt>Assigned vehicle</dt><dd>{data.assigned_vehicle ? `${data.assigned_vehicle.registration_no} · ${data.assigned_vehicle.vehicle_type}` : 'No active assignment'}</dd></div>
          <div><dt>Status</dt><dd>{label(data.driver.current_status)}</dd></div>
        </dl>
      </article>
      <article className="workspace-card">
        <h3>Today's shift</h3>
        <p className="workspace-caption">Today in India time · {data.today ? label(data.today.status) : 'No session today'}</p>
        {data.open_attendance && <p className="workspace-caption">Checked in at {formatTime(data.open_attendance.check_in_at)}</p>}
      </article>
      <article className="workspace-card">
        <h3>Trip summary</h3>
        <Performance data={data.performance} />
      </article></>}
      {view === 'attendance' && <article className="workspace-card">
        <h3>Attendance monitoring</h3>
        <p className="workspace-caption">Today in India time · {data.today ? label(data.today.status) : 'No session today'}</p>
        <div className="operations-links">
          <button className="primary-button" disabled={busy || !!data.today || !!data.open_attendance} onClick={() => attend('check-in')}>Check In</button>
          <button className="secondary-button" disabled={busy || !data.open_attendance} onClick={() => attend('check-out')}>Check Out</button>
        </div>
        <h4>Attendance records</h4>
        <AttendanceTable records={data.attendance_records} />
      </article>}
      {view === 'performance' && <><article className="workspace-card">
        <h3>Driver performance & analytics</h3>
        <Performance data={data.performance} />
      </article>
      <article className="workspace-card">
        <h3>Driver activity logs</h3>
        {data.activity_logs.length ? <ol className="workspace-activity">{data.activity_logs.map((item, index) =>
          <li key={`${item.kind}-${item.at}-${index}`}><span>{item.description}</span><time dateTime={item.at}>{formatTime(item.at)}</time></li>)}</ol>
          : <p className="workspace-caption">No activity recorded yet.</p>}
      </article></>}
    </>}
  </section>;
}

export function FleetDriverReports({ apiUrl, accessToken }) {
  const [drivers, setDrivers] = useState([]);
  const [selected, setSelected] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  async function refresh() {
    setLoading(true); setError('');
    try {
      const result = await request(apiUrl, accessToken, '/api/drivers/attendance');
      setDrivers(result);
      setSelected((current) => result.some((item) => String(item.driver.driver_id) === current)
        ? current : String(result[0]?.driver.driver_id || ''));
    } catch (err) { setError(err.message); }
    finally { setLoading(false); }
  }
  useEffect(() => { refresh(); }, [apiUrl, accessToken]);
  const current = drivers.find((item) => String(item.driver.driver_id) === selected);
  return <section className="workspace-card driver-reports">
    <div className="panel-heading"><div><h2>Attendance & performance</h2><p className="workspace-caption">Review recent records by driver.</p></div>
      <button className="secondary-button" disabled={loading} onClick={refresh}>Refresh</button></div>
    {error && <p className="form-error" role="alert">{error}</p>}
    {drivers.length > 0 && <label className="report-select">Driver
      <select value={selected} onChange={(event) => setSelected(event.target.value)}>
        {drivers.map((item) => <option key={item.driver.driver_id} value={item.driver.driver_id}>{item.driver.full_name} · {item.driver.driver_id}</option>)}
      </select></label>}
    {current && <><h3>Performance metrics</h3><Performance data={current.performance} />
      <h3>Attendance records</h3><AttendanceTable records={current.attendance_records} /></>}
    {!loading && !error && !drivers.length && <p className="workspace-caption">No drivers to report.</p>}
  </section>;
}
