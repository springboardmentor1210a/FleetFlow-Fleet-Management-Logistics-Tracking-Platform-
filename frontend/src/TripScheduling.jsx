import { useEffect, useMemo, useState } from 'react';
import './trip-scheduling.css';

function toLocalInput(value) {
  const date = new Date(value.getTime() - value.getTimezoneOffset() * 60000);
  return date.toISOString().slice(0, 16);
}

function initialTimes() {
  const departure = new Date(Date.now() + 60 * 60 * 1000);
  departure.setMinutes(0, 0, 0);
  const arrival = new Date(departure.getTime() + 3 * 60 * 60 * 1000);
  return { departure: toLocalInput(departure), arrival: toLocalInput(arrival) };
}

function dateTime(value) {
  return value ? new Date(value).toLocaleString() : 'Not set';
}

async function readJson(response) {
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.detail || 'The request could not be completed.');
  return data;
}

export default function TripScheduling({ apiUrl, accessToken, tripDraft, onTripDraftConsumed }) {
  const [trips, setTrips] = useState([]);
  const [shipments, setShipments] = useState([]);
  const [vehicles, setVehicles] = useState([]);
  const [drivers, setDrivers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const times = useMemo(() => tripDraft
    ? { departure: tripDraft.planned_departure, arrival: tripDraft.planned_arrival }
    : initialTimes(), [tripDraft]);
  const scheduledShipmentIds = new Set(trips.map((trip) => trip.shipment_id));
  const schedulableShipments = shipments.filter((shipment) => (
    !['delivered', 'cancelled'].includes(shipment.current_status)
    && !scheduledShipmentIds.has(shipment.shipment_id)
  ));
  const availableVehicles = vehicles.filter((vehicle) => vehicle.current_status === 'available');
  const eligibleDrivers = drivers.filter((driver) => (
    driver.current_status === 'active' && driver.license_expiry >= new Date().toISOString().slice(0, 10)
  ));

  async function loadData() {
    setLoading(true);
    setError('');
    try {
      const headers = { Authorization: `Bearer ${accessToken}` };
      const [tripData, shipmentData, vehicleData, driverData] = await Promise.all([
        fetch(`${apiUrl}/api/trips`, { headers }).then(readJson),
        fetch(`${apiUrl}/api/shipments`, { headers }).then(readJson),
        fetch(`${apiUrl}/api/vehicles`).then(readJson),
        fetch(`${apiUrl}/api/drivers`, { headers }).then(readJson),
      ]);
      setTrips(tripData);
      setShipments(shipmentData);
      setVehicles(vehicleData);
      setDrivers(driverData);
    } catch (requestError) {
      setError(requestError.message || 'Could not load trip scheduling data.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { loadData(); }, [apiUrl, accessToken]);

  async function handleSubmit(event) {
    event.preventDefault();
    const form = event.currentTarget;
    setSaving(true);
    setError('');
    setNotice('');
    const values = Object.fromEntries(new FormData(form).entries());
    try {
      const created = await readJson(await fetch(`${apiUrl}/api/trips`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          shipment_id: Number(values.shipment_id),
          vehicle_id: Number(values.vehicle_id),
          driver_id: Number(values.driver_id),
          planned_departure: new Date(values.planned_departure).toISOString(),
          planned_arrival: new Date(values.planned_arrival).toISOString(),
        }),
      }));
      form.reset();
      await loadData();
      setNotice(`Trip #${created.trip_id} scheduled for ${created.tracking_number}.`);
      onTripDraftConsumed?.();
    } catch (requestError) {
      setError(requestError.message || 'Could not schedule the trip.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="panel management-panel trip-scheduling-page">
      <div className="panel-heading management-heading">
        <div><h2>Trip scheduling</h2><p>Assign a shipment, available vehicle, active driver, and planned time window.</p></div>
        <button className="secondary-button" type="button" onClick={loadData} disabled={loading}>Refresh</button>
      </div>

      {tripDraft && <div className="trip-route-prefill" role="status">
        <strong>{tripDraft.route_name} selected</strong>
        <span>{tripDraft.origin}{tripDraft.waypoint ? ` → ${tripDraft.waypoint}` : ''} → {tripDraft.destination}</span>
        <small>Departure and estimated arrival are prefilled. Choose the matching shipment, vehicle, and eligible driver below.</small>
      </div>}

      <form className="trip-form" onSubmit={handleSubmit}>
        <label>Shipment
          <select name="shipment_id" required defaultValue="" disabled={!schedulableShipments.length}>
            <option value="" disabled>Select a shipment</option>
            {schedulableShipments.map((shipment) => <option key={shipment.shipment_id} value={shipment.shipment_id}>{shipment.tracking_number} · {shipment.origin} → {shipment.destination}</option>)}
          </select>
        </label>
        <label>Available vehicle
          <select name="vehicle_id" required defaultValue="" disabled={!availableVehicles.length}>
            <option value="" disabled>Select a vehicle</option>
            {availableVehicles.map((vehicle) => <option key={vehicle.vehicle_id} value={vehicle.vehicle_id}>{vehicle.registration_no} · {vehicle.vehicle_type} · {Number(vehicle.capacity_kg).toLocaleString()} kg</option>)}
          </select>
        </label>
        <label>Active driver with valid license
          <select name="driver_id" required defaultValue="" disabled={!eligibleDrivers.length}>
            <option value="" disabled>Select a driver</option>
            {eligibleDrivers.map((driver) => <option key={driver.driver_id} value={driver.driver_id}>{driver.full_name} · license expires {driver.license_expiry}</option>)}
          </select>
        </label>
        <label>Planned departure
          <input name="planned_departure" type="datetime-local" required defaultValue={times.departure} />
        </label>
        <label>Planned arrival
          <input name="planned_arrival" type="datetime-local" required defaultValue={times.arrival} />
        </label>
        <p className="trip-form-hint">Arrival must be after departure. FleetFlow prevents overlapping assignments for the same vehicle or driver.</p>
        <button className="primary-button" type="submit" disabled={saving || loading || !schedulableShipments.length || !availableVehicles.length || !eligibleDrivers.length}>
          {saving ? 'Scheduling…' : 'Schedule trip'}
        </button>
      </form>

      {error && <p className="form-error trip-message" role="alert">{error}</p>}
      {notice && <p className="trip-notice" role="status">{notice}</p>}
      {!loading && !error && (!schedulableShipments.length || !availableVehicles.length || !eligibleDrivers.length) && (
        <p className="trip-hint">To schedule a trip, make sure you have an unscheduled shipment, an available vehicle, and an active driver whose license has not expired.</p>
      )}

      <div className="trip-list-heading"><div><h3>Scheduled trips</h3><p>{trips.length} trip{trips.length === 1 ? '' : 's'} in the schedule</p></div></div>
      {loading ? <p className="trip-empty">Loading trip schedule…</p> : trips.length === 0
        ? <p className="trip-empty">No trips scheduled yet. Complete the form above to create the first schedule.</p>
        : <div className="table-wrap"><table className="fleet-table trip-table">
          <thead><tr><th>Trip</th><th>Shipment</th><th>Vehicle</th><th>Driver</th><th>Departure</th><th>Arrival</th><th>Status</th></tr></thead>
          <tbody>{trips.map((trip) => <tr key={trip.trip_id}>
            <td>TR-{String(trip.trip_id).padStart(3, '0')}</td>
            <td>{trip.tracking_number}</td><td>{trip.registration_no}</td><td>{trip.driver_name}</td>
            <td>{dateTime(trip.planned_departure)}</td><td>{dateTime(trip.planned_arrival)}</td>
            <td><span className="trip-status">{trip.status.replace('_', ' ')}</span></td>
          </tr>)}</tbody>
        </table></div>}
    </section>
  );
}
