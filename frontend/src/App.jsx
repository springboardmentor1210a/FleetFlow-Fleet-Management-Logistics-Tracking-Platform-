import { useEffect, useState } from 'react';
import ShipmentTracking from './ShipmentTracking.jsx';
import RoutePlanning from './RoutePlanning.jsx';
import TripScheduling from './TripScheduling.jsx';
import Maintenance from './Maintenance.jsx';
import Analytics from './Analytics.jsx';
import OperationsDashboard from './OperationsDashboard.jsx';
import ProfileSettings from './ProfileSettings.jsx';
import DriverWorkspace, { FleetDriverReports } from './DriverWorkspace.jsx';
import AdminWorkspace from './AdminWorkspace.jsx';

const API_URL = import.meta.env.VITE_API_URL ?? 'http://127.0.0.1:8000';
const NAV_ITEMS = [
  ['dashboard', 'Dashboard', '▦'], ['vehicles', 'Fleet Management', '▣'],
  ['drivers', 'Drivers', '♙'], ['shipments', 'Trips & Shipments', '⇄'],
  ['trip-scheduling', 'Trip Scheduling', '◷'], ['routes', 'Route Planning', '↗'],
  ['maintenance', 'Maintenance', '⚙'], ['analytics', 'Analytics & Reports', '▤'],
  ['assigned-trips', 'Assigned Trips', '⇄'], ['attendance', 'Attendance', '◷'],
  ['performance', 'Performance & Activity', '▤'],
  ['notifications', 'Notification Activity', '♧'],
  ['profile', 'Profile & Settings', '◉'],
];
const ADMIN_NAV_ITEMS = [
  ['dashboard', 'Admin Dashboard', '▦'], ['admin-fleet', 'Fleet Monitoring', '▣'],
  ['admin-drivers', 'Driver Performance Reports', '♙'], ['admin-analytics', 'Operational Analytics', '▤'],
  ['admin-shipments', 'Shipment Monitoring', '⇄'], ['admin-maintenance', 'Maintenance Analysis', '⚙'],
  ['admin-system', 'System Monitoring', '◷'], ['admin-users', 'User Management', '♧'],
  ['profile', 'Profile & Settings', '◉'],
];
const ROLE_PAGES = {
  administrator: ['dashboard', 'notifications'], admin: ['dashboard', 'notifications'],
  fleet_manager: NAV_ITEMS.map(([page]) => page).filter((page) => !['assigned-trips', 'attendance', 'performance', 'profile'].includes(page)),
  dispatcher: ['dashboard', 'shipments', 'trip-scheduling', 'routes', 'notifications'],
  driver: ['dashboard', 'assigned-trips', 'attendance', 'performance', 'notifications'],
};

export default function App() {
  const [apiState, setApiState] = useState('checking');
  const [accessToken, setAccessToken] = useState('');
  const [currentUser, setCurrentUser] = useState(null);
  const [loginError, setLoginError] = useState('');
  const [loggingIn, setLoggingIn] = useState(false);
  const [vehicles, setVehicles] = useState([]);
  const [vehiclesError, setVehiclesError] = useState('');
  const [drivers, setDrivers] = useState([]);
  const [driversError, setDriversError] = useState('');
  const [driverSearch, setDriverSearch] = useState('');
  const [driverStatusFilter, setDriverStatusFilter] = useState('all');
  const [showDriverForm, setShowDriverForm] = useState(false);
  const [savingDriver, setSavingDriver] = useState(false);
  const [driverFormError, setDriverFormError] = useState('');
  const [activePage, setActivePage] = useState('dashboard');
  const [tripDraft, setTripDraft] = useState(null);
  const [vehicleSearch, setVehicleSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [formError, setFormError] = useState('');
  const [showVehicleForm, setShowVehicleForm] = useState(false);
  const [savingVehicle, setSavingVehicle] = useState(false);
  const vehicleStatuses = ['available', 'assigned', 'maintenance', 'inactive'];
  const filteredVehicles = vehicles.filter((vehicle) => {
    const query = vehicleSearch.trim().toLowerCase();
    const matchesSearch = !query || [vehicle.vehicle_id, vehicle.registration_no, vehicle.vehicle_type, vehicle.fuel_type]
      .some((value) => String(value).toLowerCase().includes(query));
    return matchesSearch && (statusFilter === 'all' || vehicle.current_status === statusFilter);
  });
  const filteredDrivers = drivers.filter((driver) => {
    const query = driverSearch.trim().toLowerCase();
    const matchesSearch = !query || [driver.full_name, driver.email, driver.phone, driver.license_number]
      .some((value) => String(value || '').toLowerCase().includes(query));
    return matchesSearch && (driverStatusFilter === 'all' || driver.current_status === driverStatusFilter);
  });

  async function loadVehicles() {
    try {
      const response = await fetch(`${API_URL}/api/vehicles`);
      if (!response.ok) throw new Error('Could not load vehicles.');
      setVehicles(await response.json());
      setVehiclesError('');
    } catch {
      setVehiclesError('Could not load vehicles. Check that the backend is running.');
    }
  }

  async function loadDrivers(token = accessToken) {
    if (!token) return;
    try {
      const response = await fetch(`${API_URL}/api/drivers`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!response.ok) throw new Error('Could not load drivers.');
      setDrivers(await response.json());
      setDriversError('');
    } catch {
      setDriversError('Could not load drivers. Check that the backend is running.');
    }
  }

  async function handleLogin(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const payload = Object.fromEntries(new FormData(form).entries());
    setLoggingIn(true);
    setLoginError('');
    try {
      const response = await fetch(`${API_URL}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.detail || 'Sign in failed.');
      const profileResponse = await fetch(`${API_URL}/api/auth/me`, {
        headers: { Authorization: `Bearer ${result.access_token}` },
      });
      if (!profileResponse.ok) throw new Error('Could not load your user profile.');
      setCurrentUser(await profileResponse.json());
      setAccessToken(result.access_token);
      await loadVehicles();
      await loadDrivers(result.access_token);
      form.reset();
    } catch (error) {
      setLoginError(error.message || 'Could not sign in.');
    } finally {
      setLoggingIn(false);
    }
  }

  useEffect(() => {
    let active = true;
    fetch(`${API_URL}/api/health`)
      .then((response) => {
        if (!response.ok) throw new Error('API returned an error');
        return response.json();
      })
      .then((data) => active && setApiState(data.status === 'ok' ? 'online' : 'unavailable'))
      .catch(() => active && setApiState('unavailable'));
    loadVehicles();
    return () => { active = false; };
  }, []);

  async function handleVehicleSubmit(event) {
    event.preventDefault();
    const form = event.currentTarget;
    setSavingVehicle(true);
    setFormError('');
    const formData = new FormData(event.currentTarget);
    const payload = Object.fromEntries(formData.entries());
    payload.capacity_kg = Number(payload.capacity_kg);
    try {
      const response = await fetch(`${API_URL}/api/vehicles`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}` },
        body: JSON.stringify(payload),
      });
      const result = await response.json();
      if (!response.ok) {
        throw new Error(typeof result.detail === 'string' ? result.detail : 'Please check the vehicle details.');
      }
      form.reset();
      setShowVehicleForm(false);
      await loadVehicles();
    } catch (error) {
      setFormError(error.message || 'Could not save the vehicle.');
    } finally {
      setSavingVehicle(false);
    }
  }

  async function handleDriverSubmit(event) {
    event.preventDefault();
    const form = event.currentTarget;
    setSavingDriver(true);
    setDriverFormError('');
    const payload = Object.fromEntries(new FormData(form).entries());
    payload.email = payload.email.trim() || null;
    try {
      const response = await fetch(`${API_URL}/api/drivers`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}` },
        body: JSON.stringify(payload),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(typeof result.detail === 'string' ? result.detail : 'Please check the driver details.');
      form.reset();
      setShowDriverForm(false);
      await loadDrivers(accessToken);
    } catch (error) {
      setDriverFormError(error.message || 'Could not save the driver.');
    } finally {
      setSavingDriver(false);
    }
  }

  if (!accessToken) {
    return (
      <main className="login-shell">
        <form className="login-card" onSubmit={handleLogin}>
          <div className="brand login-brand"><span className="brand-mark">F</span><span>FleetFlow</span></div>
          <p className="eyebrow">FLEET OPERATIONS</p>
          <h1>Sign in</h1>
          <p className="login-intro">Use your FleetFlow account to continue.</p>
          <label>Email<input name="email" type="email" autoComplete="username" required /></label>
          <label>Password<input name="password" type="password" autoComplete="current-password" required /></label>
          {loginError && <p className="form-error" role="alert">{loginError}</p>}
          <button className="primary-button" type="submit" disabled={loggingIn}>{loggingIn ? 'Signing in…' : 'Sign in'}</button>
          <p className="login-help">Create the first Administrator account from the backend terminal.</p>
        </form>
      </main>
    );
  }

  const isAdministrator = ['administrator', 'admin'].includes(currentUser?.role);
  const navigation = isAdministrator ? ADMIN_NAV_ITEMS : NAV_ITEMS;
  const visiblePages = isAdministrator ? ADMIN_NAV_ITEMS.map(([page]) => page)
    : [...(ROLE_PAGES[currentUser?.role] || []), 'profile'];

  const vehicleRegistrationForm = showVehicleForm && <form className="vehicle-form" onSubmit={handleVehicleSubmit}>
    <label>Registration number<input name="registration_no" required maxLength="20" placeholder="e.g. KA01AB1234" /></label>
    <label>Vehicle type<input name="vehicle_type" required maxLength="50" placeholder="e.g. Truck" /></label>
    <label>Capacity (kg)<input name="capacity_kg" required type="number" min="0.01" step="0.01" placeholder="e.g. 5000" /></label>
    <label>Fuel type<input name="fuel_type" required maxLength="30" placeholder="e.g. Diesel" /></label>
    <label>Status<select name="current_status" defaultValue="available"><option value="available">Available</option><option value="assigned">Assigned</option><option value="maintenance">Maintenance</option><option value="inactive">Inactive</option></select></label>
    {formError && <p className="form-error" role="alert">{formError}</p>}
    <button className="primary-button" type="submit" disabled={savingVehicle}>{savingVehicle ? 'Saving…' : 'Save vehicle'}</button>
  </form>;

  const driverRegistrationForm = showDriverForm && <form className="vehicle-form driver-form" onSubmit={handleDriverSubmit}>
    <label>Full name<input name="full_name" required maxLength="100" placeholder="e.g. Ananya Rao" /></label>
    <label>Email (optional)<input name="email" type="email" maxLength="254" placeholder="e.g. driver@example.com" /></label>
    <label>Phone number<input name="phone" type="tel" required minLength="7" maxLength="20" placeholder="e.g. +91 98765 43210" /></label>
    <label>License number<input name="license_number" required maxLength="40" placeholder="Driver license number" /></label>
    <label>License expiry<input name="license_expiry" type="date" required /></label>
    <label>Status<select name="current_status" defaultValue="active"><option value="active">Active</option><option value="inactive">Inactive</option></select></label>
    {driverFormError && <p className="form-error" role="alert">{driverFormError}</p>}
    <button className="primary-button" type="submit" disabled={savingDriver}>{savingDriver ? 'Saving…' : 'Save driver'}</button>
  </form>;

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand"><span className="brand-mark">F</span><span>FleetFlow</span></div>
        <p className="nav-label">WORKSPACE</p>
        <nav aria-label="Main navigation">
          {visiblePages.map((page) => navigation.find(([id]) => id === page)).filter(Boolean).map(([page, label, icon]) =>
            <button key={page} className={`nav-item ${activePage === page ? 'active' : ''}`} aria-current={activePage === page ? 'page' : undefined} onClick={() => setActivePage(page)}>
              <span className="nav-icon" aria-hidden="true">{icon}</span> <span className="nav-text">{page === 'dashboard' && currentUser?.role === 'driver' ? 'Driver Dashboard' : label}</span>
            </button>)}
        </nav>
          <div className="sidebar-foot">Milestone 4 · Operations</div>
      </aside>

      <main className="main-content" id={activePage}>
        <header className="topbar">
          <div><p className="eyebrow">FLEET OPERATIONS</p><h1>{activePage === 'dashboard' && currentUser?.role === 'driver' ? 'Driver Dashboard' : activePage === 'drivers' ? 'Driver Management' : navigation.find(([page]) => page === activePage)?.[1]}</h1></div>
          <div className="user-chip"><button type="button" className="profile-badge" aria-label="Open Profile & Settings" onClick={() => setActivePage('profile')}><span className="avatar">{currentUser?.full_name?.slice(0, 1) || 'F'}</span><span>{currentUser?.full_name || 'FleetFlow user'}</span></button><button className="text-button" onClick={() => { setAccessToken(''); setCurrentUser(null); setActivePage('dashboard'); setTripDraft(null); }}>Sign out</button></div>
        </header>

        {currentUser?.role === 'driver' && ['dashboard', 'attendance', 'performance'].includes(activePage) && <DriverWorkspace
          apiUrl={API_URL} accessToken={accessToken} view={activePage} />}
        {isAdministrator && activePage !== 'profile' && <AdminWorkspace key={activePage} apiUrl={API_URL} accessToken={accessToken} view={activePage} onNavigate={setActivePage} tabs={ADMIN_NAV_ITEMS} />}
        {!isAdministrator && ((activePage === 'dashboard' && currentUser?.role !== 'driver') || activePage === 'notifications' || activePage === 'assigned-trips') && <OperationsDashboard
          apiUrl={API_URL} accessToken={accessToken} role={currentUser?.role} apiState={apiState}
          view={activePage} onNavigate={setActivePage}
        />}

        {activePage === 'vehicles' && <section className="panel management-panel">
          <div className="panel-heading management-heading"><div><h2>Fleet assets</h2><p>Search and filter the vehicles saved in PostgreSQL.</p></div><button className="primary-button" onClick={() => { setShowVehicleForm(!showVehicleForm); setFormError(''); }}>{showVehicleForm ? 'Cancel' : 'Register vehicle'}</button></div>
          {vehicleRegistrationForm}
          <div className="fleet-controls">
            <label className="search-field"><span aria-hidden="true">⌕</span><input value={vehicleSearch} onChange={(event) => setVehicleSearch(event.target.value)} placeholder="Search by ID, registration, type or fuel" aria-label="Search vehicles" /></label>
            <label className="filter-field">Status<select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}><option value="all">All statuses</option>{vehicleStatuses.map((status) => <option key={status} value={status}>{status[0].toUpperCase() + status.slice(1)}</option>)}</select></label>
          </div>
          {vehiclesError ? <p className="form-error" role="alert">{vehiclesError}</p> : <div className="table-wrap"><table className="fleet-table"><thead><tr><th>Vehicle ID</th><th>Registration</th><th>Type & capacity</th><th>Fuel type</th><th>Status</th></tr></thead><tbody>
            {filteredVehicles.map((vehicle) => <tr key={vehicle.vehicle_id}><td>VH-{String(vehicle.vehicle_id).padStart(3, '0')}</td><td className="registration-cell">{vehicle.registration_no}</td><td>{vehicle.vehicle_type}<small>{Number(vehicle.capacity_kg).toLocaleString()} kg</small></td><td>{vehicle.fuel_type}</td><td><span className={`vehicle-status ${vehicle.current_status}`}>{vehicle.current_status}</span></td></tr>)}
            {filteredVehicles.length === 0 && <tr><td colSpan="5" className="table-empty">{vehicles.length === 0 ? 'No vehicles registered yet.' : 'No vehicles match those filters.'}</td></tr>}
          </tbody></table></div>}
          <p className="table-count">Showing {filteredVehicles.length} of {vehicles.length} vehicles</p>
        </section>}

        {activePage === 'drivers' && <section className="panel management-panel">
          <div className="panel-heading management-heading"><div><h2>Driver records</h2><p>Maintain driver contact and license details for future trip assignments.</p></div><button className="primary-button" onClick={() => { setShowDriverForm(!showDriverForm); setDriverFormError(''); }}>{showDriverForm ? 'Cancel' : 'Register driver'}</button></div>
          {driverRegistrationForm}
          <div className="fleet-controls">
            <label className="search-field"><span aria-hidden="true">⌕</span><input value={driverSearch} onChange={(event) => setDriverSearch(event.target.value)} placeholder="Search by name, phone or license" aria-label="Search drivers" /></label>
            <label className="filter-field">Status<select value={driverStatusFilter} onChange={(event) => setDriverStatusFilter(event.target.value)}><option value="all">All statuses</option><option value="active">Active</option><option value="inactive">Inactive</option></select></label>
          </div>
          {driversError ? <p className="form-error" role="alert">{driversError}</p> : <div className="table-wrap"><table className="fleet-table"><thead><tr><th>Driver</th><th>Phone</th><th>License number</th><th>License expiry</th><th>Status</th></tr></thead><tbody>
            {filteredDrivers.map((driver) => <tr key={driver.driver_id}><td className="driver-name-cell">{driver.full_name}<small>{driver.email || 'No email provided'}</small></td><td>{driver.phone}</td><td>{driver.license_number}</td><td>{driver.license_expiry}</td><td><span className={`driver-status ${driver.current_status}`}>{driver.current_status}</span></td></tr>)}
            {filteredDrivers.length === 0 && <tr><td colSpan="5" className="table-empty">{drivers.length === 0 ? 'No drivers registered yet.' : 'No drivers match those filters.'}</td></tr>}
          </tbody></table></div>}
          <p className="table-count">Showing {filteredDrivers.length} of {drivers.length} drivers</p>
        </section>}
        {activePage === 'drivers' && currentUser?.role === 'fleet_manager' &&
          <FleetDriverReports apiUrl={API_URL} accessToken={accessToken} />}
        {activePage === 'shipments' && <ShipmentTracking apiUrl={API_URL} accessToken={accessToken} userRole={currentUser?.role} />}
        {activePage === 'trip-scheduling' && <TripScheduling apiUrl={API_URL} accessToken={accessToken} tripDraft={tripDraft} onTripDraftConsumed={() => setTripDraft(null)} />}
        {activePage === 'routes' && <RoutePlanning apiUrl={API_URL} accessToken={accessToken} onScheduleTrip={(draft) => { setTripDraft(draft); setActivePage('trip-scheduling'); }} />}
        {activePage === 'maintenance' && <Maintenance apiUrl={API_URL} accessToken={accessToken} vehicles={vehicles} onVehiclesChanged={loadVehicles} />}
        {activePage === 'analytics' && <Analytics apiUrl={API_URL} accessToken={accessToken} vehicles={vehicles} />}
        {activePage === 'profile' && <ProfileSettings apiUrl={API_URL} accessToken={accessToken}
          user={currentUser} onProfileUpdated={setCurrentUser} />}
        <footer className="page-footer"><span>FleetFlow Fleet Management Platform</span><span>Backend connection: {apiState}</span></footer>
      </main>
    </div>
  );
}
