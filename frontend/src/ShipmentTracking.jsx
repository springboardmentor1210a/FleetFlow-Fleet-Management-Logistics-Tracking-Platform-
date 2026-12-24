import { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import './shipment.css';

const STATUS_LABELS = {
  pending: 'Pending', picked_up: 'Picked up', in_transit: 'In transit',
  out_for_delivery: 'Out for delivery', delivered: 'Delivered',
  delayed: 'Delayed', cancelled: 'Cancelled',
};

const NEXT_STATUSES = {
  pending: ['picked_up', 'cancelled'],
  picked_up: ['in_transit', 'delayed', 'cancelled'],
  in_transit: ['out_for_delivery', 'delayed'],
  out_for_delivery: ['delivered', 'delayed'],
  delayed: ['in_transit', 'out_for_delivery'],
  delivered: [], cancelled: [],
};

const STATUS_PROGRESS = {
  pending: 0, picked_up: 15, in_transit: 55,
  delayed: 55, out_for_delivery: 85, delivered: 100, cancelled: 0,
};

const DEMO_COORDINATES = [
  { includes: ['whitefield', 'bengaluru'], point: [12.9698, 77.75] },
  { includes: ['peenya', 'bengaluru'], point: [13.0317, 77.5199] },
  { includes: ['bengaluru central'], point: [12.9763, 77.5993] },
  { includes: ['yelahanka'], point: [13.1007, 77.5963] },
  { includes: ['devanahalli'], point: [13.2477, 77.7139] },
  { includes: ['doddaballapur'], point: [13.292, 77.5389] },
  { includes: ['chikkaballapur'], point: [13.4355, 77.7315] },
  { includes: ['mysuru'], point: [12.2958, 76.6394] },
];

const geocodeCache = new Map();
let geocodeQueue = Promise.resolve();
let lastGeocodeAt = 0;

function displayDate(value) {
  if (!value) return 'Not set';
  return new Date(value).toLocaleString();
}

function markerIcon(kind) {
  const labels = { origin: 'A', destination: 'B', current: '•' };
  return L.divIcon({
    className: `fleet-map-marker ${kind}`,
    html: `<span>${labels[kind]}</span>`,
    iconSize: [30, 38],
    iconAnchor: [15, 34],
  });
}

async function geocodeAddress(address) {
  const key = address.trim().toLowerCase();
  if (geocodeCache.has(key)) return geocodeCache.get(key);
  const demoLocation = DEMO_COORDINATES.find(({ includes }) => includes.every((part) => key.includes(part)));
  if (demoLocation) {
    geocodeCache.set(key, demoLocation.point);
    return demoLocation.point;
  }
  const request = geocodeQueue.then(async () => {
    const wait = Math.max(0, 1100 - (Date.now() - lastGeocodeAt));
    if (wait) await new Promise((resolve) => window.setTimeout(resolve, wait));
    lastGeocodeAt = Date.now();
    const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&q=${encodeURIComponent(address)}`;
    const response = await fetch(url, { headers: { Accept: 'application/json' } });
    if (!response.ok) throw new Error('Could not look up this location on the map.');
    const places = await response.json();
    if (!places.length) throw new Error(`Map could not find “${address}”.`);
    return [Number(places[0].lat), Number(places[0].lon)];
  });
  geocodeQueue = request.catch(() => undefined);
  const point = await request;
  geocodeCache.set(key, point);
  return point;
}

function InteractiveShipmentMap({ shipment, latestLocation, onSaveLocation }) {
  const mapElement = useRef(null);
  const mapRef = useRef(null);
  const layersRef = useRef(null);
  const saveRef = useRef(onSaveLocation);
  const [originPoint, setOriginPoint] = useState(null);
  const [destinationPoint, setDestinationPoint] = useState(null);
  const [routePoints, setRoutePoints] = useState([]);
  const [mapMessage, setMapMessage] = useState('Finding the shipment route…');
  const [routeError, setRouteError] = useState('');

  useEffect(() => { saveRef.current = onSaveLocation; }, [onSaveLocation]);

  useEffect(() => {
    if (!mapElement.current || mapRef.current) return undefined;
    const map = L.map(mapElement.current, { scrollWheelZoom: true }).setView([12.9716, 77.5946], 10);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap contributors</a>',
    }).addTo(map);
    const layers = L.layerGroup().addTo(map);
    map.on('click', (event) => saveRef.current(event.latlng.lat, event.latlng.lng));
    mapRef.current = map;
    layersRef.current = layers;
    window.setTimeout(() => map.invalidateSize(), 0);
    return () => {
      map.remove();
      mapRef.current = null;
      layersRef.current = null;
    };
  }, [shipment.shipment_id]);

  useEffect(() => {
    let active = true;
    setOriginPoint(null);
    setDestinationPoint(null);
    setRoutePoints([]);
    setRouteError('');
    setMapMessage('Finding the shipment route…');
    (async () => {
      try {
        const from = await geocodeAddress(shipment.origin);
        const to = await geocodeAddress(shipment.destination);
        if (!active) return;
        setOriginPoint(from);
        setDestinationPoint(to);
        setMapMessage('Loading the road route…');
        const routeUrl = `https://router.project-osrm.org/route/v1/driving/${from[1]},${from[0]};${to[1]},${to[0]}?overview=full&geometries=geojson&steps=false`;
        const response = await fetch(routeUrl);
        if (!response.ok) throw new Error('The road route could not be loaded.');
        const result = await response.json();
        const route = result.routes?.[0];
        if (!route) throw new Error('No road route was found between these locations.');
        if (!active) return;
        setRoutePoints(route.geometry.coordinates.map(([longitude, latitude]) => [latitude, longitude]));
        setMapMessage('Route loaded. Click the map to save a manual location.');
      } catch (requestError) {
        if (!active) return;
        setRouteError(requestError.message || 'Could not load the route.');
        setMapMessage('Click the map to save a manual location.');
      }
    })();
    return () => { active = false; };
  }, [shipment.shipment_id, shipment.origin, shipment.destination]);

  useEffect(() => {
    const map = mapRef.current;
    const layers = layersRef.current;
    if (!map || !layers) return;
    layers.clearLayers();
    if (routePoints.length > 1) {
      L.polyline(routePoints, { color: '#94a3ad', weight: 7, opacity: 0.48 }).addTo(layers);
      const progress = latestLocation ? nearestRouteFraction(routePoints, [Number(latestLocation.latitude), Number(latestLocation.longitude)]) : 0;
      const split = Math.max(1, Math.round((routePoints.length - 1) * progress));
      if (progress > 0) L.polyline(routePoints.slice(0, split + 1), { color: '#287b80', weight: 7, opacity: 0.95 }).addTo(layers);
    }
    if (originPoint) L.marker(originPoint, { icon: markerIcon('origin') }).bindTooltip(`Origin: ${shipment.origin}`).addTo(layers);
    if (destinationPoint) L.marker(destinationPoint, { icon: markerIcon('destination') }).bindTooltip(`Destination: ${shipment.destination}`).addTo(layers);
    if (latestLocation) {
      const current = [Number(latestLocation.latitude), Number(latestLocation.longitude)];
      L.marker(current, { icon: markerIcon('current') }).bindTooltip('Latest saved location').addTo(layers);
    }
    const points = [originPoint, destinationPoint].filter(Boolean);
    if (latestLocation) points.push([Number(latestLocation.latitude), Number(latestLocation.longitude)]);
    if (points.length > 1) map.fitBounds(L.latLngBounds(points).pad(0.16), { maxZoom: 12 });
    else if (points.length === 1) map.setView(points[0], 12);
  }, [originPoint, destinationPoint, routePoints, latestLocation, shipment.origin, shipment.destination]);

  const locationProgress = latestLocation && routePoints.length > 1
    ? Math.round(nearestRouteFraction(routePoints, [Number(latestLocation.latitude), Number(latestLocation.longitude)]) * 100)
    : null;
  const progress = locationProgress ?? STATUS_PROGRESS[shipment.current_status] ?? 0;
  const progressLabel = locationProgress == null
    ? `Based on ${STATUS_LABELS[shipment.current_status]} status`
    : 'Estimated from latest saved location';

  return (
    <div className="shipment-map-wrap">
      <div ref={mapElement} className="shipment-map" aria-label={`Interactive route map for ${shipment.tracking_number}`} />
      <div className="shipment-map-legend">
        <span><i className="legend-origin">A</i> Origin</span>
        <span><i className="legend-destination">B</i> Destination</span>
        <span><i className="legend-current">•</i> Latest location</span>
      </div>
      <div className="route-progress-heading"><strong>Route progress</strong><span>{progress}%</span></div>
      <div className="route-progress-track"><span style={{ width: `${progress}%` }} /></div>
      <p className="shipment-map-message">{mapMessage}</p>
      {routeError && <p className="shipment-map-warning">{routeError}</p>}
      <p className="shipment-progress-note">{progressLabel}. Map route and travel data are illustrative; verify with a live navigation service for real trips.</p>
      <p className="map-attribution">Map © OpenStreetMap contributors · Route service: OSRM</p>
    </div>
  );
}

function nearestRouteFraction(route, point) {
  let closestIndex = 0;
  let closestDistance = Number.POSITIVE_INFINITY;
  route.forEach(([latitude, longitude], index) => {
    const distance = (latitude - point[0]) ** 2 + (longitude - point[1]) ** 2;
    if (distance < closestDistance) {
      closestDistance = distance;
      closestIndex = index;
    }
  });
  return route.length < 2 ? 0 : closestIndex / (route.length - 1);
}

export default function ShipmentTracking({ apiUrl, accessToken, userRole }) {
  const [shipments, setShipments] = useState([]);
  const [selectedId, setSelectedId] = useState('');
  const [tracking, setTracking] = useState(null);
  const [statusFilter, setStatusFilter] = useState('all');
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState(false);
  const [mapVisible, setMapVisible] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [liveState, setLiveState] = useState('connecting');

  const headers = useMemo(() => ({ Authorization: `Bearer ${accessToken}` }), [accessToken]);
  const selectedShipment = tracking?.shipment || null;
  const latestLocation = tracking?.locations?.[tracking.locations.length - 1] || null;
  const filteredShipments = shipments.filter((shipment) => statusFilter === 'all' || shipment.current_status === statusFilter);
  const nextStatuses = selectedShipment ? NEXT_STATUSES[selectedShipment.current_status] : [];
  const canManage = ['administrator', 'fleet_manager', 'dispatcher'].includes(userRole);

  async function readResponse(response) {
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(typeof result.detail === 'string' ? result.detail : 'The request could not be completed.');
    return result;
  }

  async function loadShipments(preferredId = selectedId) {
    setLoading(true);
    setError('');
    try {
      const result = await readResponse(await fetch(`${apiUrl}/api/shipments`, { headers }));
      setShipments(result);
      const nextId = result.some((shipment) => String(shipment.shipment_id) === String(preferredId))
        ? String(preferredId) : result[0] ? String(result[0].shipment_id) : '';
      setSelectedId(nextId);
    } catch (requestError) {
      setError(requestError.message || 'Could not load shipments.');
    } finally {
      setLoading(false);
    }
  }

  async function loadTracking(shipmentId) {
    if (!shipmentId) { setTracking(null); return; }
    try {
      setTracking(await readResponse(await fetch(`${apiUrl}/api/shipments/${shipmentId}/tracking`, { headers })));
    } catch (requestError) {
      setError(requestError.message || 'Could not load tracking details.');
    }
  }

  useEffect(() => { loadShipments(''); }, []);
  useEffect(() => {
    setMapVisible(false);
    setEditing(false);
    loadTracking(selectedId);
  }, [selectedId]);

  useEffect(() => {
    if (!selectedId || !accessToken) return undefined;
    let active = true;
    const socketUrl = new URL(`${apiUrl.replace(/\/$/, '')}/ws/shipments/${selectedId}`, window.location.origin);
    socketUrl.protocol = socketUrl.protocol === 'https:' ? 'wss:' : 'ws:';
    const socket = new WebSocket(socketUrl);
    setLiveState('connecting');
    socket.onopen = () => socket.send(JSON.stringify({ token: accessToken }));
    socket.onmessage = (event) => {
      if (!active) return;
      let message;
      try { message = JSON.parse(event.data); } catch { return; }
      if (message.type === 'connected') { setLiveState('live'); return; }
      setLiveState('live');
      if (message.type === 'shipment_deleted') {
        loadShipments('');
        return;
      }
      loadShipments(selectedId);
      loadTracking(selectedId);
    };
    socket.onerror = () => active && setLiveState('unavailable');
    socket.onclose = () => active && setLiveState((current) => current === 'unavailable' ? current : 'disconnected');
    return () => { active = false; socket.close(); };
  }, [apiUrl, accessToken, selectedId]);

  async function handleCreate(event) {
    event.preventDefault();
    const form = event.currentTarget;
    setSaving(true); setError(''); setNotice('');
    const payload = Object.fromEntries(new FormData(form).entries());
    payload.estimated_delivery = payload.estimated_delivery || null;
    try {
      const created = await readResponse(await fetch(`${apiUrl}/api/shipments`, {
        method: 'POST', headers: { ...headers, 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
      }));
      form.reset(); setShowForm(false);
      await loadShipments(String(created.shipment_id));
      setNotice(`Shipment ${created.tracking_number} was created.`);
    } catch (requestError) { setError(requestError.message || 'Could not create shipment.'); }
    finally { setSaving(false); }
  }

  async function handleEdit(event) {
    event.preventDefault();
    if (!selectedShipment) return;
    const payload = Object.fromEntries(new FormData(event.currentTarget).entries());
    payload.estimated_delivery = payload.estimated_delivery || null;
    setSaving(true); setError(''); setNotice('');
    try {
      await readResponse(await fetch(`${apiUrl}/api/shipments/${selectedShipment.shipment_id}`, {
        method: 'PUT', headers: { ...headers, 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
      }));
      setEditing(false);
      await loadShipments(selectedId); await loadTracking(selectedId);
      setNotice('Shipment details were updated.');
    } catch (requestError) { setError(requestError.message || 'Could not update shipment.'); }
    finally { setSaving(false); }
  }

  async function handleDelete() {
    if (!selectedShipment) return;
    const confirmed = window.confirm(`Delete shipment ${selectedShipment.tracking_number}? Its status and location history will also be deleted. This cannot be undone.`);
    if (!confirmed) return;
    setSaving(true); setError(''); setNotice('');
    try {
      await readResponse(await fetch(`${apiUrl}/api/shipments/${selectedShipment.shipment_id}`, { method: 'DELETE', headers }));
      setTracking(null); setMapVisible(false); setEditing(false);
      await loadShipments('');
      setNotice(`Shipment ${selectedShipment.tracking_number} was deleted.`);
    } catch (requestError) { setError(requestError.message || 'Could not delete shipment.'); }
    finally { setSaving(false); }
  }

  async function handleStatus(event) {
    event.preventDefault();
    if (!selectedShipment) return;
    const form = event.currentTarget;
    const values = Object.fromEntries(new FormData(form).entries());
    setSaving(true); setError(''); setNotice('');
    try {
      await readResponse(await fetch(`${apiUrl}/api/shipments/${selectedShipment.shipment_id}/status`, {
        method: 'POST', headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: values.status, note: values.note || null }),
      }));
      form.reset(); await loadShipments(selectedId); await loadTracking(selectedId);
      setNotice('Shipment status was updated and added to its history.');
    } catch (requestError) { setError(requestError.message || 'Could not update shipment status.'); }
    finally { setSaving(false); }
  }

  async function handleUndoStatus() {
    if (!selectedShipment) return;
    setSaving(true); setError(''); setNotice('');
    try {
      await readResponse(await fetch(`${apiUrl}/api/shipments/${selectedShipment.shipment_id}/status/undo`, { method: 'POST', headers }));
      await loadShipments(selectedId); await loadTracking(selectedId);
      setNotice('The previous status was restored. The change remains in the audit history.');
    } catch (requestError) { setError(requestError.message || 'Could not undo the last status.'); }
    finally { setSaving(false); }
  }

  async function handleMapClick(latitude, longitude) {
    if (!selectedShipment) return;
    setSaving(true); setError(''); setNotice('');
    try {
      await readResponse(await fetch(`${apiUrl}/api/shipments/${selectedShipment.shipment_id}/locations`, {
        method: 'POST', headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify({ latitude, longitude, source: 'manual' }),
      }));
      await loadTracking(selectedId);
      setNotice('Manual map location saved. No GPS permission was used.');
    } catch (requestError) { setError(requestError.message || 'Could not save the map location.'); }
    finally { setSaving(false); }
  }

  const lastStatusEvent = tracking?.status_history?.[tracking.status_history.length - 1];

  return (
    <section className="panel management-panel shipment-page">
      <div className="panel-heading management-heading">
        <div><h2>Shipment tracking</h2><p>Manage shipment details, delivery status, and route progress.</p></div>
        {canManage && <button className="primary-button" onClick={() => { setShowForm(!showForm); setError(''); }}>{showForm ? 'Cancel' : 'Create shipment'}</button>}
      </div>

      {showForm && canManage && <form className="vehicle-form shipment-form" onSubmit={handleCreate}>
        <label>Tracking number<input name="tracking_number" required maxLength="40" placeholder="e.g. FF-2026-001" /></label>
        <label>Shipment description<input name="description" required maxLength="200" placeholder="e.g. Office equipment" /></label>
        <label>Origin<input name="origin" required maxLength="200" placeholder="e.g. Bengaluru warehouse" /></label>
        <label>Destination<input name="destination" required maxLength="200" placeholder="e.g. Mysuru distribution centre" /></label>
        <label>Estimated delivery<input name="estimated_delivery" type="date" /></label>
        <p className="shipment-form-hint">A new shipment starts with Pending status. You can update its status after saving.</p>
        <button className="primary-button" type="submit" disabled={saving}>{saving ? 'Saving…' : 'Save shipment'}</button>
      </form>}

      {error && <p className="form-error shipment-message" role="alert">{error}</p>}
      {notice && <p className="shipment-notice" role="status">{notice}</p>}

      <div className="shipment-layout">
        <div className="shipment-list-column">
          <div className="fleet-controls shipment-controls">
            <label className="filter-field">Delivery status
              <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}>
                <option value="all">All statuses</option>
                {Object.entries(STATUS_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
            </label>
            <button className="secondary-button" type="button" onClick={() => loadShipments(selectedId)}>Refresh</button>
          </div>
          {loading ? <p className="shipment-empty">Loading shipments…</p> : filteredShipments.length === 0
            ? <p className="shipment-empty">{shipments.length ? 'No shipments match this status.' : 'No shipments yet. Create one to start tracking.'}</p>
            : <div className="shipment-list">{filteredShipments.map((shipment) => (
              <button type="button" key={shipment.shipment_id} className={`shipment-list-item ${String(shipment.shipment_id) === String(selectedId) ? 'selected' : ''}`} onClick={() => setSelectedId(String(shipment.shipment_id))}>
                <span className="shipment-list-top"><strong>{shipment.tracking_number}</strong><span className={`shipment-status ${shipment.current_status}`}>{STATUS_LABELS[shipment.current_status]}</span></span>
                <span className="shipment-list-route">{shipment.origin} → {shipment.destination}</span>
                <span className="shipment-list-meta">ETA: {shipment.estimated_delivery || 'Not set'}</span>
              </button>
            ))}</div>}
          <p className="table-count">Showing {filteredShipments.length} of {shipments.length} shipments</p>
        </div>

        <div className="shipment-detail-column">
          {!selectedShipment ? <div className="shipment-detail-empty">Select a shipment to view its tracking details.</div> : <>
            <div className="shipment-detail-heading">
              <div><p className="eyebrow">TRACKING NUMBER</p><h3>{selectedShipment.tracking_number}</h3><p>{selectedShipment.description}</p></div>
              <span className={`shipment-status large ${selectedShipment.current_status}`}>{STATUS_LABELS[selectedShipment.current_status]}</span>
            </div>
            {canManage && <div className="shipment-actions">
              <button className="secondary-button" type="button" onClick={() => { setEditing(!editing); setError(''); }}>{editing ? 'Cancel edit' : 'Edit shipment'}</button>
              <button className="secondary-button" type="button" onClick={handleUndoStatus} disabled={saving || !lastStatusEvent || tracking?.status_history?.length < 2}>Undo last status</button>
              <button className="danger-button" type="button" onClick={handleDelete} disabled={saving}>Delete shipment</button>
            </div>}
            {editing && canManage && <form className="vehicle-form shipment-edit-form" onSubmit={handleEdit}>
              <label>Description<input name="description" required maxLength="200" defaultValue={selectedShipment.description} /></label>
              <label>Origin<input name="origin" required maxLength="200" defaultValue={selectedShipment.origin} /></label>
              <label>Destination<input name="destination" required maxLength="200" defaultValue={selectedShipment.destination} /></label>
              <label>Estimated delivery<input name="estimated_delivery" type="date" defaultValue={selectedShipment.estimated_delivery || ''} /></label>
              <p className="shipment-form-hint">Tracking number and status history are preserved.</p>
              <button className="primary-button" type="submit" disabled={saving}>{saving ? 'Saving…' : 'Save changes'}</button>
            </form>}

            <div className="shipment-detail-grid">
              <section className="shipment-info-card">
                <h3>Shipment details</h3>
                <div className="shipment-route"><div><small>ORIGIN</small><strong>{selectedShipment.origin}</strong></div><span aria-hidden="true">→</span><div><small>DESTINATION</small><strong>{selectedShipment.destination}</strong></div></div>
                <dl className="shipment-facts"><div><dt>Delivery estimate</dt><dd>{selectedShipment.estimated_delivery || 'Not set'}</dd></div><div><dt>Created</dt><dd>{displayDate(selectedShipment.created_at)}</dd></div></dl>
                <div className="shipment-map-heading"><div><h3>Route map</h3><p>{latestLocation ? `Latest manual location saved ${displayDate(latestLocation.recorded_at)}` : 'Map clicks save a manual location; GPS is not used.'}</p></div>
                  <button className="secondary-button" type="button" onClick={() => setMapVisible(!mapVisible)}>{mapVisible ? 'Hide map' : 'Open map'}</button>
                </div>
                {mapVisible && <InteractiveShipmentMap key={selectedShipment.shipment_id} shipment={selectedShipment} latestLocation={latestLocation} onSaveLocation={handleMapClick} />}
                {!mapVisible && <button className="shipment-map-collapsed" type="button" onClick={() => setMapVisible(true)}>Open the interactive route map</button>}
              </section>

              <section className="shipment-history-card">
                <div className="shipment-history-heading"><div><h3>Delivery status</h3><p>Updates stay in the shipment timeline.</p></div><span className={`shipment-live-badge ${liveState}`}>Live: {liveState}</span></div>
                {nextStatuses.length > 0 && canManage ? <form className="shipment-status-form" onSubmit={handleStatus}>
                  <label>Update status<select name="status" defaultValue={nextStatuses[0]}>{nextStatuses.map((status) => <option key={status} value={status}>{STATUS_LABELS[status]}</option>)}</select></label>
                  <label>Note (optional)<input name="note" maxLength="300" placeholder="Delivery or delay note" /></label>
                  <button className="primary-button" type="submit" disabled={saving}>Save status</button>
                </form> : nextStatuses.length === 0
                  ? <p className="shipment-terminal-note">This shipment is in a final status.</p>
                  : <p className="shipment-terminal-note">Status updates are limited to fleet operators.</p>}
                <h4 className="shipment-timeline-title">Status timeline</h4>
                <ol className="shipment-timeline">{[...(tracking?.status_history || [])].reverse().map((event) => (
                  <li key={event.event_id}><span className="timeline-dot" /><div><strong>{STATUS_LABELS[event.status]}</strong>{event.note && <p>{event.note}</p>}<small>{displayDate(event.created_at)} · account #{event.changed_by}</small></div></li>
                ))}</ol>
              </section>
            </div>
          </>}
        </div>
      </div>
    </section>
  );
}
