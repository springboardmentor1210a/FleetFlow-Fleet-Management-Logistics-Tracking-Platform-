import { useEffect, useMemo, useState } from 'react';
import './analytics.css';

function todayValue() {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}

function csvCell(value) {
  return `"${String(value ?? '').replaceAll('"', '""')}"`;
}

export default function Analytics({ apiUrl, accessToken, vehicles }) {
  const [overview, setOverview] = useState(null);
  const [fuelRecords, setFuelRecords] = useState([]);
  const [alerts, setAlerts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [queueing, setQueueing] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  async function loadData() {
    setLoading(true);
    try {
      const headers = { Authorization: `Bearer ${accessToken}` };
      const responses = await Promise.all([
        fetch(`${apiUrl}/api/analytics/overview`, { headers }),
        fetch(`${apiUrl}/api/fuel-records`, { headers }),
        fetch(`${apiUrl}/api/analytics/alerts`, { headers }),
      ]);
      const results = await Promise.all(responses.map((response) => response.json()));
      const failed = responses.findIndex((response) => !response.ok);
      if (failed >= 0) throw new Error(results[failed]?.detail || 'Could not load analytics.');
      setOverview(results[0]);
      setFuelRecords(results[1]);
      setAlerts(results[2]);
      setError('');
    } catch (loadError) {
      setError(loadError.message || 'Could not load analytics.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { loadData(); }, [apiUrl, accessToken]);

  const latestFuel = useMemo(() => fuelRecords.slice(0, 8), [fuelRecords]);

  async function handleFuelSubmit(event) {
    event.preventDefault();
    setSaving(true);
    setError('');
    setMessage('');
    const form = event.currentTarget;
    const payload = Object.fromEntries(new FormData(form).entries());
    payload.vehicle_id = Number(payload.vehicle_id);
    payload.litres = Number(payload.litres);
    payload.total_cost = Number(payload.total_cost);
    payload.odometer_km = payload.odometer_km ? Number(payload.odometer_km) : null;
    payload.notes = payload.notes.trim() || null;
    try {
      const response = await fetch(`${apiUrl}/api/fuel-records`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}` },
        body: JSON.stringify(payload),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.detail || 'Could not save the fuel record.');
      form.reset();
      setMessage('Fuel record saved and analytics updated.');
      await loadData();
    } catch (saveError) {
      setError(saveError.message || 'Could not save the fuel record.');
    } finally {
      setSaving(false);
    }
  }

  async function queueAlerts() {
    setQueueing(true);
    setError('');
    setMessage('');
    try {
      const response = await fetch(`${apiUrl}/api/analytics/alerts/refresh`, {
        method: 'POST', headers: { Authorization: `Bearer ${accessToken}` },
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.detail || 'Could not queue the alert refresh.');
      setMessage('Maintenance and delivery checks queued. Refresh data after the Celery worker processes them.');
    } catch (queueError) {
      setError(queueError.message || 'Could not queue the alert refresh.');
    } finally {
      setQueueing(false);
    }
  }

  function downloadReport() {
    if (!overview) return;
    const rows = [
      ['FleetFlow operations report', `Generated ${overview.generated_at}`],
      ['Fleet status', 'Count'], ...Object.entries(overview.fleet),
      ['Shipment status', 'Count'], ...Object.entries(overview.shipments),
      ['Trip status', 'Count'], ...Object.entries(overview.trips),
      ['Maintenance status', 'Count'], ...Object.entries(overview.maintenance),
      ['Fuel metric', 'Value'], ['Fuel entries', overview.fuel.entries], ['Fuel litres', overview.fuel.litres], ['Fuel spend INR', overview.fuel.spend], ['Average cost per litre INR', overview.fuel.average_cost_per_litre],
      [], ['Vehicle', 'Fuel type', 'Distance km', 'Efficiency km per litre'],
      ...overview.fuel.efficiency.map((item) => [item.registration_no, item.fuel_type, item.distance_km, item.km_per_litre ?? 'Insufficient odometer data']),
    ];
    const blob = new Blob([rows.map((row) => row.map(csvCell).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `fleetflow-operations-${overview.generated_at}.csv`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  const sections = overview ? [
    { title: 'Fleet availability', values: overview.fleet },
    { title: 'Shipment progress', values: overview.shipments },
    { title: 'Trip status', values: overview.trips },
    { title: 'Maintenance workflow', values: overview.maintenance },
  ] : [];
  const maxFleet = overview ? Math.max(1, ...Object.values(overview.fleet)) : 1;

  return <section className="panel analytics-panel">
    <div className="panel-heading management-heading">
      <div><h2>Fleet analytics & reports</h2><p>Operational summaries, fuel monitoring, and scheduled maintenance alerts.</p></div>
      <div className="analytics-actions"><button className="secondary-button" onClick={loadData} disabled={loading}>Refresh data</button><button className="primary-button" onClick={downloadReport} disabled={!overview}>Download CSV report</button></div>
    </div>
    {error && <p className="form-error" role="alert">{error}</p>}
    {message && <p className="analytics-message" role="status">{message}</p>}
    {loading && !overview ? <p className="analytics-loading">Loading fleet analytics…</p> : overview && <>
      <div className="analytics-kpis">
        <article><span>Vehicles in fleet</span><strong>{overview.fleet.total}</strong><small>{overview.fleet.available} available · {overview.fleet.assigned} assigned</small></article>
        <article><span>Open shipments</span><strong>{overview.shipments.pending + overview.shipments.picked_up + overview.shipments.in_transit + overview.shipments.out_for_delivery + overview.shipments.delayed}</strong><small>{overview.shipments.delivered} delivered · {overview.shipments.delayed} delayed</small></article>
        <article><span>Planned or active trips</span><strong>{overview.trips.scheduled + overview.trips.in_progress}</strong><small>{overview.trips.completed} completed</small></article>
        <article><span>Maintenance attention</span><strong>{overview.maintenance.scheduled + overview.maintenance.in_progress}</strong><small>{overview.maintenance.completed} completed</small></article>
      </div>

      <div className="analytics-chart-grid">
        <section className="analytics-subpanel"><div className="analytics-subheading"><div><h3>Fleet performance</h3><p>Vehicle status and operational totals from saved records.</p></div></div>
          <div className="fleet-bars">{Object.entries(overview.fleet).filter(([key]) => key !== 'total').map(([key, value]) => <div className="fleet-bar-row" key={key}><span>{key.replace('_', ' ')}</span><div className="fleet-bar-track"><i className={`fleet-bar ${key}`} style={{ width: `${Math.max(value ? 5 : 0, (value / maxFleet) * 100)}%` }} /></div><strong>{value}</strong></div>)}</div>
          <div className="analytics-totals"><span>Shipments <b>{Object.values(overview.shipments).reduce((a, b) => a + b, 0)}</b></span><span>Trips <b>{Object.values(overview.trips).reduce((a, b) => a + b, 0)}</b></span><span>Maintenance records <b>{Object.values(overview.maintenance).reduce((a, b) => a + b, 0)}</b></span></div>
          <div className="analytics-status-tables">{sections.slice(1).map((section) => <div key={section.title}><h4>{section.title}</h4><p>{Object.entries(section.values).filter(([, value]) => value > 0).map(([key, value]) => <span key={key}>{key.replaceAll('_', ' ')} <b>{value}</b></span>)}</p></div>)}</div>
        </section>
        <section className="analytics-subpanel"><div className="analytics-subheading"><div><h3>Fuel monitoring</h3><p>Enter fill-ups to calculate spend and distance per litre.</p></div></div>
          <div className="fuel-kpis"><div><span>Fuel logged</span><strong>{overview.fuel.litres} L</strong></div><div><span>Total spend</span><strong>₹{overview.fuel.spend.toLocaleString('en-IN')}</strong></div><div><span>Average price</span><strong>₹{overview.fuel.average_cost_per_litre}/L</strong></div></div>
          {overview.fuel.efficiency.length > 0 && <div className="fuel-efficiency"><h4>Distance efficiency</h4>{overview.fuel.efficiency.map((item) => <div key={item.registration_no}><span>{item.registration_no}</span><strong>{item.km_per_litre} km/L</strong><small>{item.distance_km} km recorded</small></div>)}</div>}
          {overview.fuel.efficiency.length === 0 && <p className="analytics-note">Add odometer readings on at least two fuel records for a vehicle to calculate km/L.</p>}
        </section>
      </div>

      <div className="analytics-lower-grid">
        <section className="analytics-subpanel fuel-entry-panel"><div className="analytics-subheading"><div><h3>Record a fuel fill-up</h3><p>Use actual receipt and odometer readings.</p></div></div>
          <form className="fuel-form" onSubmit={handleFuelSubmit}>
            <label>Vehicle<select name="vehicle_id" required defaultValue=""><option value="" disabled>Select a vehicle</option>{vehicles.map((vehicle) => <option key={vehicle.vehicle_id} value={vehicle.vehicle_id}>{vehicle.registration_no} · {vehicle.fuel_type}</option>)}</select></label>
            <label>Date<input name="recorded_on" type="date" defaultValue={todayValue()} required /></label>
            <label>Fuel (litres)<input name="litres" type="number" min="0.01" step="0.01" required placeholder="e.g. 35.5" /></label>
            <label>Total cost (₹)<input name="total_cost" type="number" min="0" step="0.01" required placeholder="e.g. 3200" /></label>
            <label>Odometer (km, optional)<input name="odometer_km" type="number" min="0" step="0.1" placeholder="e.g. 12500" /></label>
            <label>Note (optional)<input name="notes" maxLength="300" placeholder="Station or receipt note" /></label>
            <button className="primary-button" type="submit" disabled={saving || vehicles.length === 0}>{saving ? 'Saving…' : 'Save fuel record'}</button>
          </form>
        </section>
        <section className="analytics-subpanel"><div className="analytics-subheading"><div><h3>Maintenance alerts</h3><p>Overdue, due today, and upcoming schedules.</p></div><button className="secondary-button" onClick={queueAlerts} disabled={queueing}>{queueing ? 'Queueing…' : 'Run background checks'}</button></div>
          {alerts.length ? <div className="analytics-alerts">{alerts.map((alert) => <article className={`analytics-alert ${alert.severity}`} key={alert.alert_id}><strong>{alert.title}</strong><p>{alert.description}</p></article>)}</div> : <p className="analytics-note">No active alerts currently saved. Run an alert check to evaluate maintenance schedules.</p>}
        </section>
      </div>

      <section className="analytics-subpanel fuel-table-panel"><div className="analytics-subheading"><div><h3>Recent fuel entries</h3><p>{fuelRecords.length} saved fuel records</p></div></div>
        <div className="table-wrap"><table className="fleet-table"><thead><tr><th>Date</th><th>Vehicle</th><th>Fuel</th><th>Litres</th><th>Cost</th><th>Odometer</th></tr></thead><tbody>
          {latestFuel.map((record) => <tr key={record.fuel_record_id}><td>{record.recorded_on}</td><td>{record.registration_no}</td><td>{record.fuel_type}</td><td>{record.litres}</td><td>₹{Number(record.total_cost).toLocaleString('en-IN')}</td><td>{record.odometer_km ?? '—'}</td></tr>)}
          {!latestFuel.length && <tr><td colSpan="6" className="table-empty">No fuel records yet. Add an actual fill-up above to start fuel analytics.</td></tr>}
        </tbody></table></div>
      </section>
      <section className="analytics-subpanel fuel-table-panel">
        <div className="analytics-subheading"><div><h3>Background job activity</h3><p>Recent Celery runs and generated delivery notifications.</p></div></div>
        <div className="fuel-kpis"><div><span>Dispatcher notifications</span><strong>{overview.notification_counts.dispatcher}</strong></div><div><span>Driver notifications</span><strong>{overview.notification_counts.driver}</strong></div></div>
        <div className="table-wrap"><table className="fleet-table"><thead><tr><th>Job</th><th>Status</th><th>Started</th><th>Result</th></tr></thead><tbody>
          {overview.background_jobs.map((run) => <tr key={run.run_id}><td>{run.job_name}</td><td>{run.status}</td><td>{new Date(run.started_at).toLocaleString()}</td><td>{run.summary || 'In progress'}</td></tr>)}
          {!overview.background_jobs.length && <tr><td colSpan="4" className="table-empty">No job runs recorded yet.</td></tr>}
        </tbody></table></div>
      </section>
    </>}
  </section>;
}
