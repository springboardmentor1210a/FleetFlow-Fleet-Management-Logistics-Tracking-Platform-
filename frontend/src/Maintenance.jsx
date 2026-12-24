import { useEffect, useState } from 'react';
import './maintenance.css';

function localDateValue() {
  const now = new Date();
  const local = new Date(now.getTime() - now.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 10);
}

function addDays(dateValue, days) {
  const [year, month, day] = dateValue.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day + days));
  return date.toISOString().slice(0, 10);
}

export default function Maintenance({ apiUrl, accessToken, vehicles, onVehiclesChanged }) {
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState(null);

  async function loadRecords() {
    setLoading(true);
    try {
      const response = await fetch(`${apiUrl}/api/maintenance`, {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.detail || 'Could not load maintenance schedules.');
      setRecords(result);
      setError('');
    } catch (loadError) {
      setError(loadError.message || 'Could not load maintenance schedules.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { loadRecords(); }, [apiUrl, accessToken]);

  async function handleSubmit(event) {
    event.preventDefault();
    setSaving(true);
    setError('');
    const form = event.currentTarget;
    const payload = Object.fromEntries(new FormData(form).entries());
    payload.vehicle_id = Number(payload.vehicle_id);
    payload.notes = payload.notes.trim() || null;
    try {
      const response = await fetch(`${apiUrl}/api/maintenance`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}` },
        body: JSON.stringify(payload),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.detail || 'Could not save the maintenance schedule.');
      form.reset();
      setShowForm(false);
      await loadRecords();
    } catch (saveError) {
      setError(saveError.message || 'Could not save the maintenance schedule.');
    } finally {
      setSaving(false);
    }
  }

  async function changeStatus(record, nextStatus) {
    setBusyId(record.maintenance_id);
    setError('');
    try {
      const response = await fetch(`${apiUrl}/api/maintenance/${record.maintenance_id}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}` },
        body: JSON.stringify({ status: nextStatus }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.detail || 'Could not update this maintenance schedule.');
      await loadRecords();
      await onVehiclesChanged();
    } catch (statusError) {
      setError(statusError.message || 'Could not update this maintenance schedule.');
    } finally {
      setBusyId(null);
    }
  }

  function downloadReport() {
    const columns = ['Maintenance ID', 'Vehicle registration', 'Service type', 'Scheduled date', 'Status', 'Notes', 'Created at'];
    const rows = records.map((record) => [
      record.maintenance_id,
      record.registration_no,
      record.service_type,
      record.scheduled_date,
      record.status.replace('_', ' '),
      record.notes,
      record.created_at,
    ]);
    const quote = (value) => `"${String(value ?? '').replaceAll('"', '""')}"`;
    const csv = [columns, ...rows].map((row) => row.map(quote).join(',')).join('\r\n');
    const url = URL.createObjectURL(new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `fleetflow-maintenance-report-${localDateValue()}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  const openCount = records.filter((record) => ['scheduled', 'in_progress'].includes(record.status)).length;
  const inServiceCount = records.filter((record) => record.status === 'in_progress').length;
  const completedCount = records.filter((record) => record.status === 'completed').length;
  const schedulableVehicles = vehicles.filter((vehicle) => vehicle.current_status === 'available');
  const today = localDateValue();
  const nextWeek = addDays(today, 7);
  const scheduledRecords = records.filter((record) => record.status === 'scheduled');
  const overdueRecords = scheduledRecords.filter((record) => record.scheduled_date < today);
  const dueTodayRecords = scheduledRecords.filter((record) => record.scheduled_date === today);
  const upcomingRecords = scheduledRecords.filter((record) => record.scheduled_date > today && record.scheduled_date <= nextWeek);
  const alerts = [
    ...(overdueRecords.length ? [{ type: 'overdue', title: `${overdueRecords.length} overdue maintenance schedule${overdueRecords.length === 1 ? '' : 's'}`, records: overdueRecords }] : []),
    ...(dueTodayRecords.length ? [{ type: 'due', title: `${dueTodayRecords.length} maintenance schedule${dueTodayRecords.length === 1 ? '' : 's'} due today`, records: dueTodayRecords }] : []),
    ...(upcomingRecords.length ? [{ type: 'upcoming', title: `${upcomingRecords.length} upcoming maintenance schedule${upcomingRecords.length === 1 ? '' : 's'}`, records: upcomingRecords }] : []),
  ];

  return (
    <section className="maintenance-page">
      <div className="panel maintenance-panel">
        <div className="panel-heading management-heading">
          <div><h2>Maintenance schedule</h2><p>Plan vehicle servicing and update its service status.</p></div>
          <div className="maintenance-heading-actions">
            <button className="secondary-button" type="button" onClick={downloadReport} disabled={records.length === 0}>Download report</button>
            <button className="secondary-button" type="button" onClick={loadRecords}>Refresh</button>
            <button className="primary-button" type="button" onClick={() => { setError(''); setShowForm((shown) => !shown); }}>
              {showForm ? 'Cancel' : 'Schedule maintenance'}
            </button>
          </div>
        </div>

        <div className="maintenance-summary">
          <article><span>Open schedules</span><strong>{openCount}</strong></article>
          <article><span>In service</span><strong>{inServiceCount}</strong></article>
          <article><span>Completed</span><strong>{completedCount}</strong></article>
        </div>

        <section className="maintenance-alert-section" aria-label="Maintenance alerts">
          <div className="maintenance-alert-heading"><h3>Maintenance alerts</h3><span>{alerts.length} active alert{alerts.length === 1 ? '' : 's'}</span></div>
          {loading ? <p className="maintenance-alert-clear">Loading maintenance alerts…</p> : alerts.length ? <div className="maintenance-alert-list">
            {alerts.map((alert) => <article className={`maintenance-alert ${alert.type}`} key={alert.type}>
              <strong>{alert.title}</strong>
              <p>{alert.records.map((record) => `${record.registration_no} · ${record.service_type} · ${record.scheduled_date}`).join('  |  ')}</p>
            </article>)}
          </div> : <p className="maintenance-alert-clear">No overdue or upcoming services in the next 7 days.</p>}
        </section>

        {showForm && <form className="vehicle-form maintenance-form" onSubmit={handleSubmit}>
          <label>Vehicle<select name="vehicle_id" required defaultValue="" disabled={schedulableVehicles.length === 0}>
            <option value="" disabled>Select a vehicle</option>
            {schedulableVehicles.map((vehicle) => <option key={vehicle.vehicle_id} value={vehicle.vehicle_id}>{vehicle.registration_no} · {vehicle.vehicle_type} · {vehicle.current_status}</option>)}
          </select></label>
          <label>Maintenance type<input name="service_type" required minLength="2" maxLength="100" placeholder="e.g. Oil change, brake inspection" /></label>
          <label>Scheduled date<input name="scheduled_date" type="date" required defaultValue={localDateValue()} /></label>
          <label className="maintenance-notes">Notes (optional)<input name="notes" maxLength="500" placeholder="Service centre or work details" /></label>
          {schedulableVehicles.length === 0 && <p className="maintenance-hint">No available vehicle can be scheduled for service right now. Finish or cancel an existing assignment first.</p>}
          <button className="primary-button" type="submit" disabled={saving || schedulableVehicles.length === 0}>{saving ? 'Saving…' : 'Save schedule'}</button>
        </form>}

        {error && <p className="form-error" role="alert">{error}</p>}
        {loading ? <p className="maintenance-empty">Loading maintenance schedules…</p> : <div className="table-wrap">
          <table className="fleet-table maintenance-table"><thead><tr><th>Vehicle</th><th>Service</th><th>Scheduled date</th><th>Notes</th><th>Status</th><th>Actions</th></tr></thead>
            <tbody>{records.map((record) => <tr key={record.maintenance_id}>
              <td className="registration-cell">{record.registration_no}</td>
              <td>{record.service_type}</td>
              <td>{record.scheduled_date}</td>
              <td className="maintenance-note-cell">{record.notes || '—'}</td>
              <td><span className={`maintenance-status ${record.status}`}>{record.status.replace('_', ' ')}</span></td>
              <td><div className="maintenance-row-actions">
                {record.status === 'scheduled' && <><button className="secondary-button" type="button" disabled={busyId === record.maintenance_id} onClick={() => changeStatus(record, 'in_progress')}>Start service</button><button className="text-button" type="button" disabled={busyId === record.maintenance_id} onClick={() => changeStatus(record, 'cancelled')}>Cancel</button></>}
                {record.status === 'in_progress' && <><button className="primary-button" type="button" disabled={busyId === record.maintenance_id} onClick={() => changeStatus(record, 'completed')}>Mark complete</button><button className="text-button" type="button" disabled={busyId === record.maintenance_id} onClick={() => changeStatus(record, 'cancelled')}>Cancel</button></>}
                {['completed', 'cancelled'].includes(record.status) && <span className="maintenance-closed">No actions</span>}
              </div></td>
            </tr>)}
              {records.length === 0 && <tr><td colSpan="6" className="table-empty">No maintenance schedules yet. Select “Schedule maintenance” to add one.</td></tr>}
            </tbody>
          </table>
        </div>}
        <p className="table-count">Showing {records.length} maintenance schedules · Download report exports all listed records as CSV</p>
      </div>
    </section>
  );
}
