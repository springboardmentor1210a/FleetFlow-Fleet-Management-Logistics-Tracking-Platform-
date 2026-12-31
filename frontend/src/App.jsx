import { useEffect, useState } from "react";
import {
  MapContainer,
  TileLayer,
  Polyline,
  Marker,
  Popup
} from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import "./App.css";
import ShipmentMap from "./ShipmentMap";
import TripSchedule from "./TripSchedule";
import { API } from "./config";
import ShipmentManagement from "./ShipmentManagement";
import DriverManagement from "./DriverManagement";
import MaintenanceManagement from "./MaintenanceManagement";
import FuelManagement from "./FuelManagement";
import BackgroundJobs from "./BackgroundJobs";
import FleetAnalytics from "./FleetAnalytics";
import Reports from "./Reports";
import DriverActivityLogs from "./DriverActivityLogs";
import DriverAttendance from "./DriverAttendance";
import RoutePlanner from "./RoutePlanner";
import LiveGPSTracking from "./LiveGPSTracking";
import UserManagement from "./UserManagement";
import ProfileSettings from "./ProfileSettings";
import DriverPerformance from "./DriverPerformance";
function App() {
  const [token, setToken] = useState(localStorage.getItem("fleet_token") || "");
  const [user, setUser] = useState(null);
  const [page, setPage] = useState("dashboard");
  const [vehicles, setVehicles] = useState([]);
  const [stats, setStats] = useState(null);
  const [driverDashboard, setDriverDashboard] = useState(null);
  const [selectedTripId, setSelectedTripId] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [recalculatedRoute, setRecalculatedRoute] = useState(null);
  const [tripRouteOptions, setTripRouteOptions] = useState(null);
  const [selectedTripRoute, setSelectedTripRoute] = useState(null);
  const [routeOptionsLoading, setRouteOptionsLoading] = useState(false);
  const [savingTripRoute, setSavingTripRoute] = useState(false);
  const [notice, setNotice] = useState("");

  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [showNotifications, setShowNotifications] = useState(false);



  const [theme, setTheme] = useState(
    localStorage.getItem("fleet_theme") || "dark"
  );

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    localStorage.setItem("fleet_theme", theme);
  }, [theme]);

  function toggleTheme() {
    setTheme(current => current === "dark" ? "light" : "dark");
  }


  const [credentials, setCredentials] = useState({
    username: "",
    password: ""
  });



  const [showSignup, setShowSignup] = useState(false);

  const [newPassword, setNewPassword] = useState("");
  const [signupForm, setSignupForm] = useState({
    username: "",
    email: "",
    password: "",
    role: "Driver",
    full_name: "",
    license_number: "",
    phone: "",
    license_expiry: "",
    license_document: null
  });

  const [vehicleForm, setVehicleForm] = useState({
    registration_number: "",
    vehicle_type: "Truck",
    capacity: "",
    fuel_type: "Diesel",
    mileage_kmpl: "",
    assigned_driver: "",
    status: "Available"
  });

  const isAdmin = user?.role === "Administrator";
  const isFleetManager = user?.role === "Fleet Manager";
  const isDispatcher = user?.role === "Dispatcher";
  const isDriver = user?.role === "Driver";

  const canManage = isFleetManager;
  const canReceiveNotifications = Boolean(user);
  const canSchedule = isFleetManager || isDispatcher;
  const canAdminUsers = isAdmin;

  const canViewVehicles = isFleetManager || isDispatcher || isAdmin;
  const canViewDrivers = isFleetManager || isDispatcher || isAdmin;
  const canViewAnalytics = isFleetManager || isAdmin;
  const canViewReports = isFleetManager || isAdmin;

  const canViewShipments = isFleetManager || isDispatcher;
  const canViewTrips = isFleetManager || isDispatcher;
  const canUseRoutePlanner = isFleetManager || isDispatcher;
  const canViewLiveTracking = isFleetManager || isDispatcher;
  const [editingVehicle, setEditingVehicle] = useState(null);

  const [editForm, setEditForm] = useState({
    registration_number: "",
    vehicle_type: "Truck",
    capacity: "",
    fuel_type: "Diesel",
    assigned_driver: "",
    mileage_kmpl: "",
    status: "Available"
  });

  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");
  const [typeFilter, setTypeFilter] = useState("All");

  const filteredVehicles = vehicles.filter(vehicle => {
    const matchesSearch = vehicle.registration_number
      .toLowerCase()
      .includes(searchTerm.toLowerCase());

    const matchesStatus =
      statusFilter === "All" || vehicle.status === statusFilter;

    const matchesType =
      typeFilter === "All" || vehicle.vehicle_type === typeFilter;

    return matchesSearch && matchesStatus && matchesType;
  });


  async function apiRequest(path, options = {}) {
    const response = await fetch(`${API}${path}`, {
      ...options,
      headers: {
        ...(options.body ? { "Content-Type": "application/json" } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...options.headers
      }
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      throw new Error(data.detail || `Request failed (${response.status})`);
    }

    return data;
  }

  async function loadData() {
    if (!token) return;

    setLoading(true);
    setError("");

    try {
      const profile = await apiRequest("/auth/me");
      setUser(profile);

      const role = profile.role;

      if (role === "Driver") {
        setVehicles([]);
        setStats(null);

        const driverData = await apiRequest("/driver/dashboard");
        setDriverDashboard(driverData);

      } else {
        setDriverDashboard(null);

        const vehicleData = await apiRequest("/vehicles");
        setVehicles(vehicleData);

        if (role === "Fleet Manager") {
          const dashboardData = await apiRequest("/dashboard");
          setStats(dashboardData);
        } else {
          setStats(null);
        }
      }

    } catch (err) {
      setError(err.message);

      if (err.message.toLowerCase().includes("token")) {
        logout();
      }
    } finally {
      setLoading(false);
    }
  }

  async function updateDriverTripStatus(tripId, status) {
    setError("");
    setNotice("");

    try {
      await apiRequest(`/trips/${tripId}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status })
      });

      setNotice(`Trip status updated to ${status}.`);
      await loadData();
    } catch (err) {
      setError(err.message);
    }
  }


  async function updateDriverStopStatus(tripId, stopId, status) {
    setError("");
    setNotice("");

    try {
      await apiRequest(`/trips/${tripId}/stops/${stopId}`, {
        method: "PATCH",
        body: JSON.stringify({ status })
      });

      setNotice(`Stop status updated to ${status}.`);
      await loadData();
    } catch (err) {
      setError(err.message);
    }
  }

  async function reportDriverDisruption(tripId, stopId, reason, notes = "") {
    setError("");
    setNotice("");

    try {
      await apiRequest(`/trips/${tripId}/stops/${stopId}`, {
        method: "PATCH",
        body: JSON.stringify({
          disruption_reason: reason,
          disruption_notes: notes
        })
      });

      setNotice("Route disruption reported successfully. Management has been notified.");
      await loadData();
    } catch (err) {
      setError(err.message);
    }
  }
  async function recalculateDriverRoute(tripId, stopId) {
    setError("");
    setNotice("");

    try {
      const result = await apiRequest(
        `/trips/${tripId}/stops/${stopId}/recalculate-route`,
        { method: "POST" }
      );

      if (!result.route_saved) {
        throw new Error("Recalculated route was not saved.");
      }

      setRecalculatedRoute(result);

      setNotice(
        `Alternative route saved: ${result.distance_km} km, approximately ${result.duration_minutes} minutes.`
      );

      return result;
    } catch (err) {
      setError(err.message);
      return null;
    }
  }

  async function loadSavedRecalculatedRoute(tripId) {
    try {
      const result = await apiRequest(
        `/trips/${tripId}/recalculated-route`
      );

      if (result?.route_saved) {
        setRecalculatedRoute(result);
        return result;
      }

      setRecalculatedRoute(null);
      return null;

    } catch (err) {
      setRecalculatedRoute(null);
      return null;
    }
  }


  function parseTripRouteGeometry(value) {
    if (!value) return null;

    if (typeof value === "object") return value;

    try {
      return JSON.parse(value);
    } catch {
      return null;
    }
  }

  async function loadTripRouteOptions(tripId) {
    setRouteOptionsLoading(true);
    setTripRouteOptions(null);

    try {
      const result = await apiRequest(
        `/trips/${tripId}/route-options`
      );

      setTripRouteOptions(result);
      return result;
    } catch (err) {
      setError(err.message);
      return null;
    } finally {
      setRouteOptionsLoading(false);
    }
  }

  async function saveDriverTripRoute(tripId, routeType) {
    const route = tripRouteOptions?.[routeType];

    if (!route) {
      setError("The selected route option is unavailable.");
      return;
    }

    const geometry = parseTripRouteGeometry(route.geometry);

    if (
      !geometry ||
      geometry.type !== "LineString" ||
      !Array.isArray(geometry.coordinates) ||
      geometry.coordinates.length < 2
    ) {
      setError("The selected route has invalid map geometry.");
      return;
    }

    setSavingTripRoute(true);
    setError("");
    setNotice("");

    try {
      const payload = {
        route_type: routeType,
        geometry: JSON.stringify(geometry),
        legs: typeof route.legs === "string"
          ? route.legs
          : JSON.stringify(route.legs || []),
        distance_km: Number(route.distance_km),
        duration_minutes: Number(route.duration_minutes)
      };

      if (
        !Number.isFinite(payload.distance_km) ||
        payload.distance_km <= 0 ||
        !Number.isFinite(payload.duration_minutes) ||
        payload.duration_minutes <= 0
      ) {
        throw new Error("Route distance or duration is invalid.");
      }

      await apiRequest(`/trips/${tripId}/select-route`, {
        method: "POST",
        body: JSON.stringify(payload)
      });

      setSelectedTripRoute({
        ...route,
        route_type: routeType,
        geometry,
        legs: Array.isArray(route.legs)
          ? route.legs
          : JSON.parse(route.legs || "[]")
      });

      setNotice("Your route selection has been saved successfully.");

      await loadData();
    } catch (err) {
      setError(err.message);
    } finally {
      setSavingTripRoute(false);
    }
  }


  async function loadNotifications() {
    if (!token || !canReceiveNotifications) return;

    try {
      const [notificationData, countData] = await Promise.all([
        apiRequest("/notifications"),
        apiRequest("/notifications/unread-count")
      ]);

      setNotifications(notificationData);
      setUnreadCount(countData.unread_count);
    } catch (err) {
      console.error("Notification loading failed:", err.message);
    }
  }

  async function markNotificationRead(id) {
    try {
      await apiRequest(`/notifications/${id}/read`, {
        method: "PATCH"
      });

      await loadNotifications();
    } catch (err) {
      setError(err.message);
    }
  }

  async function markAllNotificationsRead() {
    try {
      await apiRequest("/notifications/read-all", {
        method: "PATCH"
      });

      await loadNotifications();
    } catch (err) {
      setError(err.message);
    }
  }
  useEffect(() => {
    if (token) loadData();
  }, [token]);
  useEffect(() => {
    if (!token || user?.role !== "Driver") return;

    const interval = setInterval(() => {
      loadData();
    }, 30000);

    return () => clearInterval(interval);
  }, [token, user?.role]);

  useEffect(() => {
    if (!token || !canReceiveNotifications) {
      setNotifications([]);
      setUnreadCount(0);
      return;
    }

    loadNotifications();

    const interval = setInterval(loadNotifications, 30000);

    return () => clearInterval(interval);
  }, [token, user?.role]);
  async function login(e) {
    e.preventDefault();
    setLoading(true);
    setError("");

    try {
      const body = new URLSearchParams();
      body.append("username", credentials.username);
      body.append("password", credentials.password);

      const response = await fetch(`${API}/auth/login`, {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded"
        },
        body
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.detail || "Login failed");
      }

      localStorage.setItem("fleet_token", data.access_token);
      setToken(data.access_token);
      setNotice("Welcome to FleetFlow");
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }



  async function signup(e) {
    e.preventDefault();
    setError("");
    setNotice("");
    setLoading(true);

    try {
      const formData = new FormData();

      Object.entries(signupForm).forEach(([key, value]) => {
        if (value !== null && value !== "") {
          formData.append(key, value);
        }
      });

      const response = await fetch(`${API}/auth/signup`, {
        method: "POST",
        body: formData
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.detail || "Registration failed");
      }

      setNotice(data.message);
      setShowSignup(false);

      setSignupForm({
        username: "",
        email: "",
        password: "",
        role: "Driver",
        full_name: "",
        license_number: "",
        phone: "",
        license_expiry: "",
        license_document: null
      });
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }





  function logout() {
    localStorage.removeItem("fleet_token");

    setToken("");
    setUser(null);
    setStats(null);
    setDriverDashboard(null);
    setVehicles([]);
    setNotifications([]);
    setUnreadCount(0);
    setShowNotifications(false);
    setSelectedTripId(null);
    setRecalculatedRoute(null);
    setPage("dashboard");
    setError("");
    setNotice("");
  }

  async function registerVehicle(e) {
    e.preventDefault();
    setLoading(true);
    setError("");
    setNotice("");

    try {
      const payload = {
        ...vehicleForm,
        capacity: Number(vehicleForm.capacity),
        mileage_kmpl: vehicleForm.mileage_kmpl
          ? Number(vehicleForm.mileage_kmpl)
          : null
      };

      await apiRequest("/vehicles", {
        method: "POST",
        body: JSON.stringify(payload)
      });

      setNotice("Vehicle registered successfully.");
      setVehicleForm({
        registration_number: "",
        vehicle_type: "Truck",
        capacity: "",
        fuel_type: "Diesel",
        mileage_kmpl: "",
        assigned_driver: "",
        status: "Available"
      });

      await loadData();
      setPage("vehicles");
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }


  function startEditing(vehicle) {
    setEditingVehicle(vehicle.id);

    setEditForm({
      registration_number: vehicle.registration_number,
      vehicle_type: vehicle.vehicle_type,
      capacity: vehicle.capacity,
      fuel_type: vehicle.fuel_type,
      mileage_kmpl: vehicle.mileage_kmpl ?? "",
      assigned_driver: vehicle.assigned_driver || "",
      status: vehicle.status
    });

    setError("");
    setNotice("");
    setPage("edit");
  }

  async function updateVehicle(e) {
    e.preventDefault();
    setLoading(true);
    setError("");
    setNotice("");

    try {
      const changedFields = {};

      Object.keys(editForm).forEach(key => {
        const originalVehicle = vehicles.find(
          v => v.id === editingVehicle
        );

        const isNumericField = [
          "capacity",
          "mileage_kmpl"
        ].includes(key);

        const originalValue = isNumericField
          ? (
            originalVehicle?.[key] == null
              ? null
              : Number(originalVehicle[key])
          )
          : originalVehicle?.[key] ?? "";

        const newValue = isNumericField
          ? (
            editForm[key] === ""
              ? null
              : Number(editForm[key])
          )
          : editForm[key];

        if (newValue !== originalValue) {
          changedFields[key] = newValue;
        }
      });

      if (Object.keys(changedFields).length === 0) {
        setNotice("No changes were made.");
        setPage("vehicles");
        return;
      }

      await apiRequest(`/vehicles/${editingVehicle}`, {
        method: "PATCH",
        body: JSON.stringify(changedFields)
      });

      setNotice("Vehicle updated successfully.");
      setEditingVehicle(null);

      await loadData();
      setPage("vehicles");
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function deleteVehicle(vehicle) {
    const confirmed = window.confirm(
      `Are you sure you want to delete vehicle ${vehicle.registration_number}? This action cannot be undone.`
    );

    if (!confirmed) return;

    setLoading(true);
    setError("");
    setNotice("");

    try {
      await apiRequest(`/vehicles/${vehicle.id}`, {
        method: "DELETE"
      });

      setNotice(`${vehicle.registration_number} deleted successfully.`);

      await loadData();
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }


  if (!token) {
    return (
      <div className="login-page">
        <div className="login-decoration"></div>
        <button
          className="login-theme-toggle"
          onClick={toggleTheme}
        >
          {theme === "dark" ? "☀ Light mode" : "☾ Dark mode"}
        </button>

        <div className="login-card">
          <div className="brand">
            <div className="brand-mark">F</div>
            <span>Fleet<span className="brand-light">Flow</span></span>
          </div>

          <div className="login-heading">
            <span className="eyebrow">FLEET MANAGEMENT PLATFORM</span>
            <h1>Welcome back.</h1>
            <p>Sign in to manage your fleet operations.</p>
          </div>


          {showSignup ? (
            <form onSubmit={signup} className="login-form">
              <label>Full Name</label>
              <input
                required
                value={signupForm.full_name}
                onChange={e => setSignupForm({ ...signupForm, full_name: e.target.value })}
                placeholder="Enter your full name"
              />

              <label>Username</label>
              <input
                required
                value={signupForm.username}
                onChange={e => setSignupForm({ ...signupForm, username: e.target.value })}
                placeholder="Choose a username"
              />

              <label>Email</label>
              <input
                required
                type="email"
                value={signupForm.email}
                onChange={e => setSignupForm({ ...signupForm, email: e.target.value })}
                placeholder="Enter your email"
              />

              <label>Password</label>
              <input
                required
                type="password"
                minLength={8}
                value={signupForm.password}
                onChange={e => setSignupForm({ ...signupForm, password: e.target.value })}
                placeholder="Create a password"
              />

              <label>Register As</label>
              <select
                required
                value={signupForm.role}
                onChange={e => setSignupForm({
                  ...signupForm,
                  role: e.target.value,
                  license_number: "",
                  phone: "",
                  license_expiry: "",
                  license_document: null
                })}
              >
                <option value="Driver">Driver</option>
                <option value="Dispatcher">Dispatcher</option>
                <option value="Fleet Manager">Fleet Manager</option>
                <option value="Administrator">Administrator</option>
              </select>

              {signupForm.role === "Driver" && (
                <>
                  <label>Phone Number</label>
                  <input
                    required
                    type="tel"
                    value={signupForm.phone}
                    onChange={e => setSignupForm({ ...signupForm, phone: e.target.value })}
                    placeholder="Enter phone number"
                  />

                  <label>Driving Licence Number</label>
                  <input
                    required
                    value={signupForm.license_number}
                    onChange={e => setSignupForm({ ...signupForm, license_number: e.target.value })}
                    placeholder="Enter licence number"
                  />

                  <label>Licence Expiry Date</label>
                  <input
                    required
                    type="date"
                    value={signupForm.license_expiry}
                    onChange={e => setSignupForm({ ...signupForm, license_expiry: e.target.value })}
                  />

                  <label>Upload Driving Licence (PDF/Image)</label>
                  <input
                    required
                    type="file"
                    accept=".pdf,.jpg,.jpeg,.png"
                    onChange={e => setSignupForm({
                      ...signupForm,
                      license_document: e.target.files[0] || null
                    })}
                  />
                </>
              )}

              {signupForm.role === "Administrator" && (
                <p className="alert">
                  Administrator registrations require approval from an existing Administrator.
                </p>
              )}

              {error && <div className="alert error">{error}</div>}

              <button className="primary-btn login-btn" disabled={loading}>
                {loading ? "Creating account..." : "Create Account"}
              </button>

              <button
                type="button"
                className="secondary-btn"
                onClick={() => {
                  setShowSignup(false);
                  setError("");
                  setNotice("");
                }}
              >
                Back to Sign in
              </button>
            </form>
          ) : (
            <form onSubmit={login} className="login-form">
              <label>Username</label>
              <input
                required
                value={credentials.username}
                onChange={e => setCredentials({ ...credentials, username: e.target.value })}
                placeholder="Enter your username"
              />

              <label>Password</label>
              <input
                required
                type="password"
                value={credentials.password}
                onChange={e => setCredentials({ ...credentials, password: e.target.value })}
                placeholder="Enter your password"
              />

              {error && <div className="alert error">{error}</div>}
              {notice && <div className="alert success">{notice}</div>}

              <button className="primary-btn login-btn" disabled={loading}>
                {loading ? "Signing in..." : "Sign in to FleetFlow →"}
              </button>
            </form>
          )}
          {!showSignup && (
            <p className="login-signup">
              New driver?{" "}
              <button
                type="button"
                className="secondary-btn"
                onClick={() => {
                  setShowSignup(true);
                  setError("");
                  setNotice("");
                }}
              >
                Create an account
              </button>
            </p>
          )}

          <div className="login-footer">
            Secure fleet operations · Powered by FleetFlow
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand sidebar-brand">
          <div className="brand-mark">F</div>
          <span>Fleet<span className="brand-light">Flow</span></span>
        </div>


        <div className="side-label">WORKSPACE</div>

        <button
          className={`nav-item ${page === "dashboard" ? "active" : ""}`}
          onClick={() => setPage("dashboard")}
        >
          <span>▦</span> Overview
        </button>

        {isDriver && (
          <>
            <div className="side-label">DRIVER PORTAL</div>

            <button
              className={`nav-item ${page === "driver-trips" ? "active" : ""}`}
              onClick={() => setPage("driver-trips")}
            >
              <span>◷</span> My Trips
            </button>
            <button
              className={`nav-item ${page === "driver-performance" ? "active" : ""}`}
              onClick={() => setPage("driver-performance")}
            >
              <span>◷</span> My Performance
            </button>

            <button
              className={`nav-item ${page === "driver-attendance" ? "active" : ""}`}
              onClick={() => setPage("driver-attendance")}
            >
              <span>◷</span> My Attendance
            </button>

            <button
              className={`nav-item ${page === "driver-details" ? "active" : ""}`}
              onClick={() => setPage("driver-details")}
            >
              <span>♙</span> My Details
            </button>
          </>
        )}



        {canViewVehicles && (
          <button
            className={`nav-item ${page === "vehicles" ? "active" : ""}`}
            onClick={() => setPage("vehicles")}
          >
            <span>▣</span> Vehicles
          </button>
        )}

        {canUseRoutePlanner && (
          <button
            className={`nav-item ${page === "route-planner" ? "active" : ""}`}
            onClick={() => setPage("route-planner")}
          >
            <span>⌖</span> Route Planner
          </button>
        )}

        {canViewShipments && (
          <button
            className={`nav-item ${page === "shipments" ? "active" : ""}`}
            onClick={() => setPage("shipments")}
          >
            <span>◉</span> Shipment Tracking
          </button>
        )}

        <button
          className={`nav-item profile-nav-item ${page === "profile" ? "active" : ""}`}
          onClick={() => setPage("profile")}
        >
          <span className="sidebar-icon">👤</span>
          Profile & Settings
        </button>

        {canViewLiveTracking && (
          <button
            className={`nav-item ${page === "live-gps" ? "active" : ""}`}
            onClick={() => setPage("live-gps")}
          >
            <span>◎</span> Live GPS Tracking
          </button>
        )}

        {canViewTrips && (
          <button
            className={`nav-item ${page === "trips" ? "active" : ""}`}
            onClick={() => setPage("trips")}
          >
            <span>◷</span> Trip Management
          </button>
        )}

        {canSchedule && (
          <button
            className={`nav-item ${page === "shipment-create" ? "active" : ""}`}
            onClick={() => setPage("shipment-create")}
          >
            <span>＋</span> Create Shipment
          </button>
        )}

        {canManage && (
          <>
            <button
              className={`nav-item ${page === "add" ? "active" : ""}`}
              onClick={() => setPage("add")}
            >
              <span>＋</span> Register Vehicle
            </button>

            <div className="side-label">FLEET OPERATIONS</div>



            <button
              className={`nav-item ${page === "maintenance" ? "active" : ""}`}
              onClick={() => setPage("maintenance")}
            >
              <span>⚙</span> Maintenance
            </button>

            <button
              className={`nav-item ${page === "fuel" ? "active" : ""}`}
              onClick={() => setPage("fuel")}
            >
              <span>⛽</span> Fuel Management
            </button>




            <button
              className={`nav-item ${page === "driver-activity-logs" ? "active" : ""}`}
              onClick={() => setPage("driver-activity-logs")}
            >
              <span>📋</span> Driver Activity Logs
            </button>



            <button
              className={`nav-item ${page === "attendance" ? "active" : ""}`}
              onClick={() => setPage("attendance")}
            >
              <span>◷</span> Driver Attendance
            </button>
          </>
        )}

        {canViewAnalytics && (
          <button
            className={`nav-item ${page === "analytics" ? "active" : ""}`}
            onClick={() => setPage("analytics")}
          >
            <span>▥</span> Fleet Analytics
          </button>
        )}

        {canViewReports && (
          <button
            className={`nav-item ${page === "reports" ? "active" : ""}`}
            onClick={() => setPage("reports")}
          >
            <span>▤</span> Reports & Exports
          </button>
        )}

        {canViewDrivers && (
          <button
            className={`nav-item ${page === "drivers" ? "active" : ""}`}
            onClick={() => setPage("drivers")}
          >
            <span>♙</span> Driver Management
          </button>
        )}

        {!isAdmin && (
          <button
            className={`nav-item ${page === "background-jobs" ? "active" : ""}`}
            onClick={() => setPage("background-jobs")}
          >
            <span>⚙</span> Background Jobs
          </button>
        )}

        {canAdminUsers && (
          <>
            <div className="side-label">ADMINISTRATION</div>
            <button
              className={`nav-item ${page === "users" ? "active" : ""}`}
              onClick={() => setPage("users")}
            >
              <span>♙</span> User Management
            </button>
          </>
        )}




        <div className="sidebar-bottom">
          <div className="side-label">ACCOUNT</div>
          <div className="user-card">
            <div className="avatar">
              {user?.username?.charAt(0).toUpperCase() || "U"}
            </div>
            <div className="user-info">
              <strong>{user?.username}</strong>
              <span>{user?.role}</span>
            </div>
          </div>
          <button className="logout-btn" onClick={logout}>
            ↪ &nbsp; Sign out
          </button>
        </div>
      </aside>

      <main className="main-content">
        <header className="topbar">
          <div>
            <div className="breadcrumb">FLEETFLOW / WORKSPACE</div>
            <h2>
              {page === "dashboard"
                ? isAdmin ? "Platform Overview"
                  : isDispatcher ? "Dispatch Overview"
                    : isDriver ? "Driver Dashboard"
                      : "Fleet Overview"
                :
                page === "vehicles" ? "Vehicle Management" :
                  page === "shipments" ? "Shipment Tracking" :
                    page === "route-planner" ? "Route Planner" :
                      page === "live-gps" ? "Live GPS Tracking" :
                        page === "shipment-create" ? "Create Shipment" :
                          page === "trips" ? "Trip Management" :
                            page === "edit" ? "Edit Vehicle" :
                              page === "drivers" ? "Driver Management" :
                                page === "maintenance" ? "Maintenance Management" :
                                  page === "fuel" ? "Fuel Management" :
                                    page === "analytics" ? "Fleet Analytics" :
                                      page === "background-jobs" ? "Background Jobs" :
                                        page === "driver-activity-logs" ? "Driver Activity Logs" :
                                          page === "reports"
                                            ? "Reports & Exports"
                                            : page === "attendance"
                                              ? "Driver Attendance"
                                              : page === "driver-trips"
                                                ? "My Trips"
                                                : page === "driver-performance"
                                                  ? "My Performance"
                                                  : page === "driver-attendance"
                                                    ? "My Attendance"
                                                    : page === "driver-details"
                                                      ? "My Details"
                                                      : page === "users"
                                                        ? "User Management"
                                                        : page === "profile"
                                                          ? "My Profile"
                                                          : "Register Vehicle"}
            </h2>
          </div>

          <div className="topbar-right">
            {canReceiveNotifications && (
              <div className="notification-wrapper">
                <button
                  className="notification-button"
                  onClick={() => {
                    setShowNotifications(!showNotifications);
                    if (!showNotifications) loadNotifications();
                  }}
                  title="Notifications"
                >
                  🔔
                  {unreadCount > 0 && (
                    <span className="notification-badge">
                      {unreadCount > 99 ? "99+" : unreadCount}
                    </span>
                  )}
                </button>

                {showNotifications && (
                  <div className="notification-dropdown">
                    <div className="notification-header">
                      <strong>Notifications</strong>
                      {unreadCount > 0 && (
                        <button onClick={markAllNotificationsRead}>
                          Mark all as read
                        </button>
                      )}
                    </div>

                    {notifications.length === 0 ? (
                      <div className="notification-empty">
                        No notifications found.
                      </div>
                    ) : (
                      notifications.map(item => (
                        <div
                          key={item.id}
                          className={`notification-item ${!item.is_read ? "unread" : ""}`}
                        >
                          <strong>{item.title}</strong>
                          <p>{item.message}</p>
                          <small>{item.alert_type}</small>

                          {!item.is_read && (
                            <button
                              onClick={() => markNotificationRead(item.id)}
                            >
                              Mark as read
                            </button>
                          )}
                        </div>
                      ))
                    )}
                  </div>
                )}
              </div>
            )}
            <button
              className="theme-toggle"
              onClick={toggleTheme}
              aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} mode`}
              title={`Switch to ${theme === "dark" ? "light" : "dark"} mode`}
            >
              {theme === "dark" ? "☀ Light mode" : "☾ Dark mode"}
            </button>

            <span className="system-status">
              <span className="status-dot"></span> System Online
            </span>

            <div className="top-avatar">
              {user?.username?.charAt(0).toUpperCase()}
            </div>
          </div>
        </header>

        <section className="content-area">
          {error && <div className="alert error">{error}</div>}
          {notice && <div className="alert success">{notice}</div>}

          {loading && <div className="loading-line">Loading fleet data...</div>}

          {page === "dashboard" && (
            <>
              {user?.role === "Driver" ? (
                <div className="driver-dashboard">
                  <div className="welcome-row driver-welcome">
                    <div>
                      <span className="eyebrow">DRIVER OPERATIONS</span>
                      <h1>Welcome, {driverDashboard?.driver?.name || user.username}.</h1>
                      <p>Your trips, shipments and attendance overview.</p>
                    </div>
                  </div>

                  {driverDashboard ? (
                    <>
                      <div className="stats-grid">
                        <StatCard label="TOTAL TRIPS" value={driverDashboard.total_trips} icon="▣" />
                        <StatCard label="ACTIVE TRIPS" value={driverDashboard.active_trips} icon="↗" />
                        <StatCard label="COMPLETED TRIPS" value={driverDashboard.completed_trips} icon="✓" />
                        <StatCard
                          label="SHIPMENTS"
                          value={driverDashboard.shipments?.length ?? 0}
                          icon="▤"
                        />
                      </div>

                      <div className="panel driver-dashboard-panel">
                        <h3>Driver & Assigned Vehicle</h3>
                        <p><strong>Driver:</strong> {driverDashboard.driver.name}</p>
                        <p><strong>Status:</strong> {driverDashboard.driver.status}</p>
                        <p><strong>Phone:</strong> {driverDashboard.driver.phone || "Not available"}</p>
                        <p><strong>Licence Number:</strong> {driverDashboard.driver.license_number || "Not available"}</p>
                        <p><strong>Licence Expiry:</strong> {driverDashboard.driver.license_expiry || "Not available"}</p>
                        <p>
                          <strong>Licence Document:</strong>{" "}
                          {driverDashboard.driver.has_license_document ? "Uploaded" : "Not uploaded"}
                        </p>
                        {driverDashboard.vehicle ? (
                          <>
                            <p><strong>Registration:</strong> {driverDashboard.vehicle.registration_number}</p>
                            <p><strong>Vehicle Type:</strong> {driverDashboard.vehicle.vehicle_type}</p>
                            <p><strong>Vehicle Status:</strong> {driverDashboard.vehicle.status}</p>
                          </>
                        ) : (
                          <p>No vehicle currently assigned.</p>
                        )}
                      </div>

                      {/* My Notifications */}
                      <div className="panel driver-dashboard-panel">
                        <h3>My Notifications</h3>

                        {driverDashboard.notifications?.length ? (
                          driverDashboard.notifications.map(item => (
                            <div key={item.id} className="driver-record">
                              <strong>{item.title}</strong>
                              <p>{item.message}</p>
                              <p>Status: {item.is_read ? "Read" : "Unread"}</p>
                              <small>{item.alert_type}</small>
                            </div>
                          ))
                        ) : (
                          <p className="driver-empty">No notifications found.</p>
                        )}
                      </div>


                      <div className="panel driver-dashboard-panel">
                        <div className="driver-section-heading">
                          <div>
                            <h3>My Trips</h3>
                            <p>View your assigned trips and delivery progress.</p>
                          </div>
                          <span className="driver-count">
                            {driverDashboard.trips.length} Trips
                          </span>
                        </div>

                        {driverDashboard.trips.length ? (
                          <div className="driver-trips-list">
                            {driverDashboard.trips.map(trip => (
                              <div key={trip.id} className="driver-trip-card">
                                <div className="driver-trip-header">
                                  <div>
                                    <span className="driver-trip-label">TRIP ID</span>
                                    <h4>{trip.trip_code}</h4>
                                  </div>
                                  <span className={`driver-trip-status ${trip.status.toLowerCase().replace(/\s+/g, "-")}`}>
                                    {trip.status}
                                  </span>
                                </div>

                                <div className="driver-trip-info">
                                  <div>
                                    <span>Scheduled Start</span>
                                    <strong>
                                      {trip.scheduled_start
                                        ? new Date(trip.scheduled_start).toLocaleString()
                                        : "Not scheduled"}
                                    </strong>
                                  </div>
                                  <div>
                                    <span>Total Shipments</span>
                                    <strong>{trip.shipment_count}</strong>
                                  </div>
                                </div>

                                <div className="driver-trip-stops">
                                  <h5>Trip Stops & Progress</h5>

                                  {trip.stops?.length ? trip.stops.map(stop => (
                                    <div key={stop.id} className="driver-trip-stop">
                                      <div className={`driver-stop-marker ${stop.status.toLowerCase()}`} />
                                      <div className="driver-stop-details">
                                        <strong>{stop.location}</strong>
                                        <span>{stop.stop_type} · Stop {stop.sequence_number}</span>
                                        <span>Status: {stop.status}</span>
                                      </div>
                                    </div>
                                  )) : <p>No stops available.</p>}
                                </div>

                                <div className="driver-trip-shipments">
                                  <h5>Assigned Shipments</h5>
                                  {trip.shipments?.length ? trip.shipments.map(shipment => (
                                    <div key={shipment.id} className="driver-shipment-item">
                                      <div>
                                        <strong>{shipment.tracking_number}</strong>
                                        <span>{shipment.pickup_location} → {shipment.delivery_location}</span>
                                      </div>
                                      <span>{shipment.status}</span>
                                    </div>
                                  )) : <p>No shipments linked to this trip.</p>}
                                </div>

                                <div className="driver-trip-actions">
                                  {trip.status === "Scheduled" && (
                                    <button
                                      className="primary-btn"
                                      disabled={loading}
                                      onClick={() => updateDriverTripStatus(trip.id, "In Progress")}
                                    >
                                      Start Trip
                                    </button>
                                  )}

                                  {trip.status === "In Progress" && (
                                    <button
                                      className="primary-btn"
                                      disabled={loading}
                                      onClick={() => updateDriverTripStatus(trip.id, "Completed")}
                                    >
                                      Complete Trip
                                    </button>
                                  )}
                                </div>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <p className="driver-empty">No trips assigned yet.</p>
                        )}
                      </div>




                      <div className="panel driver-dashboard-panel">
                        <h3>Attendance History</h3>
                        {driverDashboard.attendance?.length ? driverDashboard.attendance.map(record => (
                          <div key={record.id} className="driver-record">
                            <strong>{record.attendance_date}</strong>
                            <p>Status: {record.status}</p>
                            <p>Check-in: {record.check_in || "—"} | Check-out: {record.check_out || "—"}</p>
                          </div>
                        )) : <p className="driver-empty">No attendance records found.</p>}
                      </div>
                    </>
                  ) : (
                    <div className="panel">
                      <p>Loading driver dashboard...</p>
                    </div>
                  )}
                </div>

              ) : isAdmin ? (
                <div className="platform-overview">
                  <div className="welcome-row">
                    <div>
                      <span className="eyebrow">PLATFORM ADMINISTRATION</span>
                      <h1>Platform Overview</h1>
                      <p>Review user accounts and monitor platform administration.</p>
                    </div>
                    <button
                      className="primary-btn"
                      onClick={() => setPage("users")}
                    >
                      Manage Users
                    </button>
                  </div>

                  <div className="panel">
                    <h3>Administrator Access</h3>
                    <p>Manage platform users and review user-related information.</p>
                    <p>Fleet operational management is handled by the Fleet Manager.</p>
                  </div>
                </div>
              ) : isDispatcher ? (
                <div className="dispatch-overview">
                  <div className="welcome-row">
                    <div>
                      <span className="eyebrow">DISPATCH OPERATIONS</span>
                      <h1>Dispatch Overview</h1>
                      <p>Manage shipment information and coordinate deliveries.</p>
                    </div>
                    <button
                      className="primary-btn"
                      onClick={() => setPage("shipment-create")}
                    >
                      + Create Shipment
                    </button>
                  </div>

                  <div className="stats-grid">
                    <div className="panel">
                      <h3>Shipment Tracking</h3>
                      <p>Monitor shipment progress and delivery status.</p>
                      <button
                        className="primary-btn"
                        onClick={() => setPage("shipments")}
                      >
                        Track Shipments
                      </button>
                    </div>

                    <div className="panel">
                      <h3>Trip Coordination</h3>
                      <p>Review trips and coordinate dispatch activities.</p>
                      <button
                        className="primary-btn"
                        onClick={() => setPage("trips")}
                      >
                        View Trips
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <>
                  <div className="welcome-row">
                    <div>
                      <span className="eyebrow">OPERATIONS OVERVIEW</span>
                      <h1>Monitor your fleet.</h1>
                      <p>Track vehicle availability and fleet operations from one place.</p>
                    </div>
                    {canManage && (
                      <button className="primary-btn" onClick={() => setPage("add")}>
                        ＋ Add Vehicle
                      </button>
                    )}
                  </div>

                  {stats ? (
                    <div className="stats-grid">
                      <StatCard label="TOTAL VEHICLES" value={stats.total_vehicles} icon="▣" />
                      <StatCard label="ACTIVE VEHICLES" value={stats.active_vehicles} icon="↗" />
                      <StatCard label="AVAILABLE VEHICLES" value={stats.available_vehicles} icon="✓" />
                      <StatCard label="UNDER MAINTENANCE" value={stats.vehicles_under_maintenance} icon="⚙" />
                    </div>
                  ) : (
                    <div className="panel empty-state">
                      <h3>Fleet statistics unavailable</h3>
                      <p>Fleet statistics could not be loaded. Please check the backend connection.</p>
                    </div>
                  )}

                  <VehicleTable
                    vehicles={vehicles.slice(0, 6)}
                    onViewAll={() => setPage("vehicles")}
                    canManage={canManage}
                    onEdit={startEditing}
                    onDelete={deleteVehicle}
                  />
                </>
              )}

            </>
          )}

          {page === "shipments" && canViewShipments && (
            <>
              <div className="welcome-row">
                <div>
                  <span className="eyebrow">SHIPMENT OPERATIONS</span>
                  <h1>Shipment Tracking</h1>
                  <p>Track shipments and monitor their delivery status.</p>
                </div>

                {canSchedule && (
                  <button
                    className="primary-btn"
                    onClick={() => setPage("shipment-create")}
                  >
                    + Create Shipment
                  </button>
                )}
              </div>

              <ShipmentMap
                token={token}
                recalculatedRoute={recalculatedRoute}
              />
            </>
          )}
          {page === "route-planner" && canSchedule && (
            <RoutePlanner token={token} user={user} />
          )}
          {page === "live-gps" && canViewLiveTracking && (
            <LiveGPSTracking token={token} />
          )}

          {page === "profile" && (
            <div className="profile-settings-page">
              <ProfileSettings
                apiRequest={apiRequest}
                user={user}
                onUserUpdated={(updated) =>
                  setUser((current) => ({
                    ...current,
                    username: updated.username,
                    email: updated.email,
                  }))
                }
              />
            </div>
          )}

          {page === "shipment-create" && canSchedule && (
            <ShipmentManagement
              token={token}
              onCreated={loadData}
            />
          )}
          {page === "trips" && canViewTrips && (
            <TripSchedule token={token} canSchedule={canSchedule} />
          )}
          {page === "drivers" && canViewDrivers && (
            <DriverManagement token={token} viewOnly={!canManage} />
          )}
          {page === "maintenance" && canManage && (
            <MaintenanceManagement token={token} />
          )}

          {page === "fuel" && canManage && (
            <FuelManagement token={token} />
          )}
          {page === "analytics" && canViewAnalytics && (
            <FleetAnalytics token={token} role={user?.role} />
          )}

          {page === "background-jobs" && (
            <BackgroundJobs token={token} user={user} />
          )}

          {/* DRIVER: MY TRIPS */}
          {page === "driver-trips" && isDriver && (
            <div className="driver-dashboard">
              {!driverDashboard ? (
                <div className="panel">Loading your trips...</div>
              ) : (
                <>
                  {selectedTripId === null ? (
                    <>
                      {["Scheduled", "In Progress", "Completed"].map(status => {
                        const trips = driverDashboard.trips.filter(
                          trip => trip.status === status
                        );

                        const heading = {
                          "Scheduled": "Upcoming Trips",
                          "In Progress": "Live Trips",
                          "Completed": "Completed Trips"
                        }[status];

                        return (
                          <div className="panel driver-dashboard-panel" key={status}>
                            <h3>{heading}</h3>

                            {trips.length ? trips.map(trip => (
                              <div className="driver-trip-card" key={trip.id}>
                                <strong>{trip.trip_code}</strong>
                                <p>Status: {trip.status}</p>
                                <p>Scheduled: {trip.scheduled_start || "Not scheduled"}</p>
                                <p>Shipments: {trip.shipment_count}</p>
                                <p>Stops: {trip.stops?.length || 0}</p>

                                {status === "Scheduled" && (
                                  <button
                                    className="primary-btn"
                                    disabled={loading}
                                    onClick={() => updateDriverTripStatus(
                                      trip.id,
                                      "In Progress"
                                    )}
                                  >
                                    Start Trip
                                  </button>
                                )}

                                <button
                                  className="secondary-btn"
                                  onClick={async () => {
                                    setSelectedTripId(trip.id);

                                    setSelectedTripRoute(
                                      trip.selected_route_geometry
                                        ? {
                                          route_type: trip.selected_route_type,
                                          geometry: parseTripRouteGeometry(trip.selected_route_geometry),
                                          legs: JSON.parse(trip.selected_route_legs || "[]"),
                                          distance_km: trip.selected_route_distance_km,
                                          duration_minutes: trip.selected_route_duration_minutes
                                        }
                                        : null
                                    );

                                    await Promise.all([
                                      loadSavedRecalculatedRoute(trip.id),
                                      trip.status === "In Progress"
                                        ? loadTripRouteOptions(trip.id)
                                        : Promise.resolve(null)
                                    ]);
                                  }}
                                >
                                  View Trip Details →
                                </button>
                              </div>
                            )) : (
                              <p className="driver-empty">No {heading.toLowerCase()}.</p>
                            )}
                          </div>
                        );
                      })}
                    </>
                  ) : (() => {
                    const trip = driverDashboard.trips.find(
                      item => item.id === selectedTripId
                    );

                    if (!trip) {
                      return (
                        <div className="panel">
                          <p>Trip not found.</p>
                          <button
                            className="secondary-btn"
                            onClick={() => setSelectedTripId(null)}
                          >
                            Back to My Trips
                          </button>
                        </div>
                      );
                    }

                    const activeStop = trip.stops?.find(
                      stop => !["Completed", "Skipped"].includes(stop.status)
                    );
                    const selectedGeometry = parseTripRouteGeometry(
                      selectedTripRoute?.geometry || trip.selected_route_geometry
                    );

                    const recalculatedGeometry = parseTripRouteGeometry(
                      recalculatedRoute?.geometry || trip.recalculated_route_geometry
                    );

                    const routeCoordinates = (
                      selectedGeometry || recalculatedGeometry
                    )?.coordinates || [];

                    const routePositions = routeCoordinates
                      .filter(
                        point =>
                          Array.isArray(point) &&
                          point.length >= 2 &&
                          Number.isFinite(point[0]) &&
                          Number.isFinite(point[1])
                      )
                      .map(([longitude, latitude]) => [latitude, longitude]);

                    return (
                      <>
                        <div className="panel driver-dashboard-panel driver-trip-detail-panel">
                          <button
                            className="secondary-btn"
                            onClick={() => {
                              setSelectedTripId(null);
                              setRecalculatedRoute(null);
                              setTripRouteOptions(null);
                              setSelectedTripRoute(null);
                            }}
                          >
                            ← Back to My Trips
                          </button>

                          <h3>{trip.trip_code}</h3>
                          <p><strong>Trip Status:</strong> {trip.status}</p>
                          <p>
                            <strong>Scheduled Start:</strong>{" "}
                            {trip.scheduled_start || "Not scheduled"}
                          </p>
                          <p><strong>Total Shipments:</strong> {trip.shipment_count}</p>
                        </div>


                        {trip.status === "In Progress" && (
                          <div className="panel driver-dashboard-panel">
                            <h3>Choose Your Trip Route</h3>

                            <p>
                              Compare available routes and save your preferred route
                              for this trip.
                            </p>

                            {routeOptionsLoading ? (
                              <p>Calculating available routes...</p>
                            ) : tripRouteOptions ? (
                              <>
                                {[
                                  {
                                    key: "shortest",
                                    title: "Shortest Route",
                                    description: "Lowest available travel distance."
                                  },
                                  {
                                    key: "fastest",
                                    title: "Fastest Route",
                                    description: "Lowest estimated travel duration."
                                  },
                                  {
                                    key: "fuel_efficient",
                                    title: "Fuel-Efficient Route",
                                    description: "Distance-based fuel estimate."
                                  }
                                ].map(option => {
                                  const route = tripRouteOptions[option.key];

                                  if (!route) return null;

                                  const isSelected =
                                    (selectedTripRoute?.route_type ||
                                      trip.selected_route_type) === option.key;

                                  return (
                                    <div
                                      className="driver-record"
                                      key={option.key}
                                      style={{
                                        border: isSelected
                                          ? "2px solid #16a34a"
                                          : "1px solid #d1d5db",
                                        padding: "14px",
                                        borderRadius: "10px",
                                        marginTop: "12px"
                                      }}
                                    >
                                      <h4>{option.title}</h4>

                                      <p>{option.description}</p>

                                      <p>
                                        <strong>Distance:</strong>{" "}
                                        {Number(route.distance_km).toFixed(2)} km
                                      </p>

                                      <p>
                                        <strong>Estimated Duration:</strong>{" "}
                                        {Number(route.duration_minutes).toFixed(0)} minutes
                                      </p>

                                      {isSelected && (
                                        <p><strong>Currently Selected</strong></p>
                                      )}

                                      <button
                                        type="button"
                                        className="primary-btn"
                                        disabled={savingTripRoute || isSelected}
                                        onClick={() =>
                                          saveDriverTripRoute(trip.id, option.key)
                                        }
                                      >
                                        {savingTripRoute
                                          ? "Saving..."
                                          : isSelected
                                            ? "Selected"
                                            : "Choose This Route"}
                                      </button>
                                    </div>
                                  );
                                })}

                                {tripRouteOptions.message && (
                                  <p>{tripRouteOptions.message}</p>
                                )}

                                {typeof tripRouteOptions.alternatives_count === "number" && (
                                  <p>
                                    Available routing alternatives:{" "}
                                    {tripRouteOptions.alternatives_count}
                                  </p>
                                )}
                              </>
                            ) : (
                              <button
                                type="button"
                                className="secondary-btn"
                                onClick={() => loadTripRouteOptions(trip.id)}
                              >
                                Retry Route Calculation
                              </button>
                            )}
                          </div>
                        )}


                        {recalculatedRoute?.trip_id === trip.id &&
                          recalculatedRoute.route_saved && (
                            <div className="panel driver-dashboard-panel">
                              <h3>Latest Recalculated Route</h3>

                              <p>
                                <strong>Disruption:</strong>{" "}
                                {recalculatedRoute.disruption_reason || "Reported disruption"}
                              </p>

                              <p>
                                <strong>Distance:</strong>{" "}
                                {recalculatedRoute.distance_km} km
                              </p>

                              <p>
                                <strong>Estimated Duration:</strong>{" "}
                                {recalculatedRoute.duration_minutes} minutes
                              </p>

                              <p>
                                <strong>Recalculated At:</strong>{" "}
                                {recalculatedRoute.recalculated_at
                                  ? new Date(recalculatedRoute.recalculated_at).toLocaleString()
                                  : "Not available"}
                              </p>

                              <h4>Route Legs</h4>

                              {recalculatedRoute.route_legs?.length ? (
                                recalculatedRoute.route_legs.map((leg, index) => (
                                  <div className="driver-record" key={index}>
                                    <strong>Leg {leg.leg_number}</strong>
                                    <p>{leg.from_location} → {leg.to_location}</p>
                                    <p>Distance: {leg.distance_km} km</p>
                                    <p>Duration: {leg.duration_minutes} minutes</p>
                                  </div>
                                ))
                              ) : (
                                <p>No route leg details available.</p>
                              )}
                            </div>
                          )}

                        <div className="panel driver-dashboard-panel">
                          <h3>Trip Route Map</h3>

                          {routePositions.length > 1 ? (
                            <MapContainer
                              key={`driver-route-${trip.id}`}
                              center={routePositions[0]}
                              zoom={7}
                              scrollWheelZoom={true}
                              style={{
                                height: "360px",
                                width: "100%",
                                borderRadius: "12px",
                                marginTop: "12px"
                              }}
                            >
                              <TileLayer
                                attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
                                url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                              />

                              <Polyline
                                positions={routePositions}
                                pathOptions={{
                                  color: "#2563eb",
                                  weight: 5,
                                  opacity: 0.85
                                }}
                              />

                              <Marker position={routePositions[0]}>
                                <Popup>Route Start</Popup>
                              </Marker>

                              <Marker position={routePositions[routePositions.length - 1]}>
                                <Popup>Route Destination</Popup>
                              </Marker>
                            </MapContainer>
                          ) : (
                            <p className="driver-empty">
                              No saved route geometry is available for this trip yet.
                            </p>
                          )}
                        </div>

                        <div className="panel driver-dashboard-panel">
                          <h3>Trip Stops & Progress</h3>

                          {trip.stops?.length ? (
                            trip.stops
                              .slice()
                              .sort((a, b) => a.sequence_number - b.sequence_number)
                              .map(stop => {
                                const isActive = activeStop?.id === stop.id;

                                return (
                                  <div className="driver-trip-stop-card" key={stop.id}>
                                    <strong>
                                      Stop {stop.sequence_number}: {stop.location}
                                    </strong>

                                    <p>Type: {stop.stop_type}</p>
                                    <p>Status: {stop.status}</p>
                                    <p>Planned: {stop.planned_time || "Not scheduled"}</p>
                                    <p>Actual: {stop.actual_time || "Not completed"}</p>


                                    {stop.disruption_reason && (
                                      <div className="alert alert-warning">
                                        <strong>Reported Disruption: {stop.disruption_reason}</strong>
                                        {stop.disruption_notes && (
                                          <p>Notes: {stop.disruption_notes}</p>
                                        )}
                                        <p>
                                          Reported at: {stop.disruption_reported_at || "Time unavailable"}
                                        </p>
                                      </div>
                                    )}

                                    {trip.status === "In Progress" &&
                                      !["Completed", "Skipped"].includes(stop.status) && (
                                        <form
                                          onSubmit={async (event) => {
                                            event.preventDefault();

                                            const form = event.currentTarget;
                                            const formData = new FormData(form);

                                            await reportDriverDisruption(
                                              trip.id,
                                              stop.id,
                                              formData.get("disruption_reason"),
                                              formData.get("disruption_notes")
                                            );

                                            form.reset();
                                          }}
                                        >
                                          <label>Report Route Disruption</label>

                                          <select
                                            name="disruption_reason"
                                            required
                                            defaultValue=""
                                            disabled={loading}
                                          >
                                            <option value="" disabled>
                                              Select disruption reason
                                            </option>
                                            <option value="Heavy Traffic">Heavy Traffic</option>
                                            <option value="Road Block">Road Block</option>
                                            <option value="Accident">Accident</option>
                                            <option value="Vehicle Breakdown">Vehicle Breakdown</option>
                                            <option value="Bad Weather">Bad Weather</option>
                                            <option value="Other">Other</option>
                                          </select>

                                          <textarea
                                            name="disruption_notes"
                                            placeholder="Additional details (optional)"
                                            rows={2}
                                            disabled={loading}
                                          />

                                          <button
                                            type="submit"
                                            className="primary-btn"
                                            disabled={loading}
                                          >
                                            Report Disruption
                                          </button>
                                        </form>
                                      )}

                                    {trip.status === "In Progress" &&
                                      stop.disruption_reason &&
                                      stop.disruption_reported_at && (
                                        <button
                                          className="primary-btn"
                                          disabled={loading}
                                          onClick={() => recalculateDriverRoute(
                                            trip.id,
                                            stop.id
                                          )}
                                        >
                                          Recalculate Route
                                        </button>
                                      )}

                                    {trip.status === "In Progress" &&
                                      isActive &&
                                      stop.status === "Pending" && (
                                        <button
                                          className="primary-btn"
                                          disabled={loading}
                                          onClick={() => updateDriverStopStatus(
                                            trip.id,
                                            stop.id,
                                            "In Progress"
                                          )}
                                        >
                                          Start Stop
                                        </button>
                                      )}

                                    {trip.status === "In Progress" &&
                                      isActive &&
                                      stop.status === "In Progress" && (
                                        <button
                                          className="primary-btn"
                                          disabled={loading}
                                          onClick={() => updateDriverStopStatus(
                                            trip.id,
                                            stop.id,
                                            "Completed"
                                          )}
                                        >
                                          Complete Stop
                                        </button>
                                      )}
                                  </div>
                                );
                              })
                          ) : (
                            <p>No stops available for this trip.</p>
                          )}

                          {trip.status === "In Progress" && !activeStop && (
                            <p>All trip stops have been completed.</p>
                          )}
                        </div>

                        <div className="panel driver-dashboard-panel">
                          <h3>Assigned Shipments</h3>

                          {driverDashboard.shipments.filter(
                            shipment => shipment.trip_id === trip.id
                          ).length ? (
                            driverDashboard.shipments
                              .filter(shipment => shipment.trip_id === trip.id)
                              .map(shipment => (
                                <div className="driver-record" key={shipment.id}>
                                  <strong>{shipment.tracking_number}</strong>
                                  <p>{shipment.pickup_location} → {shipment.delivery_location}</p>
                                  <p>Status: {shipment.status}</p>
                                </div>
                              ))
                          ) : (
                            <p>No shipments linked to this trip.</p>
                          )}
                        </div>

                        {trip.status === "In Progress" && (
                          <div className="panel driver-dashboard-panel">
                            <h3>Trip Completion</h3>
                            <p>Complete all stops and deliver all assigned shipments before completing this trip.</p>

                            <button
                              className="primary-btn"
                              disabled={loading}
                              onClick={() => updateDriverTripStatus(
                                trip.id,
                                "Completed"
                              )}
                            >
                              Complete Trip
                            </button>
                          </div>
                        )}
                      </>
                    );
                  })()}
                </>
              )}
            </div>
          )}
          {/* DRIVER: PERSONAL PERFORMANCE */}
          {page === "driver-performance" && isDriver && (
            <DriverPerformance token={token} />
          )}

          {/* DRIVER: ATTENDANCE */}
          {page === "driver-attendance" && isDriver && (
            <div className="panel driver-dashboard-panel driver-attendance-page">
              <div className="driver-section-heading">
                <div>
                  <span className="eyebrow">DRIVER PORTAL</span>
                  <h3>My Attendance History</h3>
                  <p>View your recorded attendance and check-in details.</p>
                </div>
                <span className="driver-record-count">
                  {driverDashboard?.attendance?.length || 0} RECORDS
                </span>
              </div>

              {!driverDashboard ? (
                <p>Loading attendance...</p>
              ) : driverDashboard.attendance.length ? (
                <div className="driver-attendance-list">
                  {driverDashboard.attendance.map(record => (
                    <div className="driver-attendance-card" key={record.id}>
                      <div className="driver-attendance-card-header">
                        <h4>{record.attendance_date}</h4>
                        <span className={`driver-attendance-status ${String(record.status).toLowerCase()
                          }`}>
                          {record.status}
                        </span>
                      </div>

                      <div className="driver-attendance-details">
                        <div>
                          <span>CHECK-IN</span>
                          <strong>
                            {record.check_in
                              ? new Date(record.check_in).toLocaleString()
                              : "Not recorded"}
                          </strong>
                        </div>

                        <div>
                          <span>CHECK-OUT</span>
                          <strong>
                            {record.check_out
                              ? new Date(record.check_out).toLocaleString()
                              : "Not recorded"}
                          </strong>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="driver-empty-state">
                  No attendance records found.
                </div>
              )}
            </div>
          )}

          {/* DRIVER: MY DETAILS */}
          {page === "driver-details" && isDriver && (
            <div className="panel driver-dashboard-panel driver-details-page">
              {!driverDashboard ? (
                <p>Loading your details...</p>
              ) : driverDashboard.driver ? (
                <>
                  <div className="driver-section-heading">
                    <div>
                      <span className="eyebrow">DRIVER PORTAL</span>
                      <h3>My Personal & Licence Details</h3>
                      <p>View your personal information and licence details.</p>
                    </div>
                  </div>

                  <div className="driver-details-card">
                    <h4>Personal Information</h4>

                    <div className="driver-details-grid">
                      <div className="driver-detail-item">
                        <span>NAME</span>
                        <strong>{driverDashboard.driver.name}</strong>
                      </div>

                      <div className="driver-detail-item">
                        <span>STATUS</span>
                        <strong>{driverDashboard.driver.status}</strong>
                      </div>

                      <div className="driver-detail-item">
                        <span>PHONE</span>
                        <strong>{driverDashboard.driver.phone || "Not available"}</strong>
                      </div>

                      <div className="driver-detail-item">
                        <span>LICENCE NUMBER</span>
                        <strong>{driverDashboard.driver.license_number || "Not available"}</strong>
                      </div>

                      <div className="driver-detail-item">
                        <span>LICENCE EXPIRY</span>
                        <strong>{driverDashboard.driver.license_expiry || "Not available"}</strong>
                      </div>

                      <div className="driver-detail-item">
                        <span>LICENCE DOCUMENT</span>
                        <strong>
                          {driverDashboard.driver.has_license_document
                            ? "Uploaded"
                            : "Not uploaded"}
                        </strong>
                      </div>
                    </div>
                  </div>

                  <div className="driver-details-card">
                    <h4>Assigned Vehicle</h4>

                    {driverDashboard.vehicle ? (
                      <div className="driver-details-grid">
                        <div className="driver-detail-item">
                          <span>REGISTRATION</span>
                          <strong>{driverDashboard.vehicle.registration_number}</strong>
                        </div>

                        <div className="driver-detail-item">
                          <span>VEHICLE TYPE</span>
                          <strong>{driverDashboard.vehicle.vehicle_type}</strong>
                        </div>

                        <div className="driver-detail-item">
                          <span>STATUS</span>
                          <strong>{driverDashboard.vehicle.status}</strong>
                        </div>
                      </div>
                    ) : (
                      <div className="driver-empty-state">
                        No vehicle currently assigned.
                      </div>
                    )}
                  </div>
                </>
              ) : (
                <div className="driver-empty-state">
                  Driver details unavailable.
                </div>
              )}
            </div>
          )}

          {page === "reports" && canViewReports && (
            <Reports token={token} />
          )}
          {page === "driver-activity-logs" && canManage && (
            <DriverActivityLogs token={token} />
          )}

          {page === "attendance" && canManage && (
            <DriverAttendance token={token} />
          )}


          {page === "users" && canAdminUsers && (
            <UserManagement token={token} currentUser={user} />
          )}
          {page === "vehicles" && canViewVehicles && (
            <>
              <div className="welcome-row">
                <div>
                  <span className="eyebrow">FLEET DIRECTORY</span>
                  <h1>All vehicles</h1>
                  <p>Search, filter and manage your registered fleet.</p>
                </div>

                {canManage && (
                  <button className="primary-btn" onClick={() => setPage("add")}>
                    ＋ Register Vehicle
                  </button>
                )}
              </div>

              <div className="filter-toolbar">
                <input
                  placeholder="Search registration number..."
                  value={searchTerm}
                  onChange={e => setSearchTerm(e.target.value)}
                />

                <select
                  value={statusFilter}
                  onChange={e => setStatusFilter(e.target.value)}
                >
                  <option value="All">All Statuses</option>
                  <option value="Available">Available</option>
                  <option value="Active">Active</option>
                  <option value="Maintenance">Maintenance</option>
                  <option value="Inactive">Inactive</option>
                </select>

                <select
                  value={typeFilter}
                  onChange={e => setTypeFilter(e.target.value)}
                >
                  <option value="All">All Types</option>
                  <option value="Truck">Truck</option>
                  <option value="Van">Van</option>
                  <option value="Car">Car</option>
                  <option value="Bus">Bus</option>
                  <option value="Container">Container</option>
                  <option value="Other">Other</option>
                </select>
              </div>

              <VehicleTable
                vehicles={filteredVehicles}
                canManage={canManage}
                onEdit={startEditing}
                onDelete={deleteVehicle}
              />
            </>
          )}


          {page === "edit" && (
            <div className="form-panel">
              <div className="form-heading">
                <span className="eyebrow">FLEET MANAGEMENT</span>
                <h1>Edit vehicle</h1>
                <p>Update the details of {editForm.registration_number}.</p>
              </div>

              {canManage ? (
                <form className="vehicle-form" onSubmit={updateVehicle}>
                  <div className="form-grid">
                    {[
                      ["registration_number", "Registration Number"],
                      ["vehicle_type", "Vehicle Type"],
                      ["capacity", "Capacity (kg)"],
                      ["fuel_type", "Fuel Type"],
                      ["mileage_kmpl", "Mileage (km/l)"],
                      ["assigned_driver", "Assigned Driver"],
                      ["status", "Current Status"]
                    ].map(([key, label]) => (
                      <div className="field" key={key}>
                        <label>{label}</label>

                        {key === "vehicle_type" ? (
                          <select
                            value={editForm[key]}
                            onChange={e => setEditForm({
                              ...editForm,
                              [key]: e.target.value
                            })}
                          >
                            {["Truck", "Van", "Car", "Bus", "Container", "Other"].map(v =>
                              <option key={v}>{v}</option>
                            )}
                          </select>
                        ) : key === "fuel_type" ? (
                          <select
                            value={editForm[key]}
                            onChange={e => setEditForm({
                              ...editForm,
                              [key]: e.target.value
                            })}
                          >
                            {["Diesel", "Petrol", "Electric", "CNG", "Hybrid"].map(v =>
                              <option key={v}>{v}</option>
                            )}
                          </select>
                        ) : key === "status" ? (
                          <select
                            value={editForm[key]}
                            onChange={e => setEditForm({
                              ...editForm,
                              [key]: e.target.value
                            })}
                          >
                            {["Available", "Active", "Maintenance", "Inactive"].map(v =>
                              <option key={v}>{v}</option>
                            )}
                          </select>
                        ) : (
                          <input
                            required={key !== "assigned_driver"}
                            type={["capacity", "mileage_kmpl"].includes(key) ? "number" : "text"}
                            min={["capacity", "mileage_kmpl"].includes(key) ? "0.01" : undefined}
                            step={key === "mileage_kmpl" ? "0.1" : undefined}
                            value={editForm[key]}
                            onChange={e => setEditForm({
                              ...editForm,
                              [key]: key === "registration_number"
                                ? e.target.value.toUpperCase()
                                : e.target.value
                            })}
                          />
                        )}
                      </div>
                    ))}
                  </div>

                  <div className="form-actions">
                    <button
                      type="button"
                      className="secondary-btn"
                      onClick={() => setPage("vehicles")}
                    >
                      Cancel
                    </button>

                    <button className="primary-btn" disabled={loading}>
                      {loading ? "Updating..." : "Save Changes"}
                    </button>
                  </div>
                </form>
              ) : (
                <div className="alert error">
                  You do not have permission to edit vehicles.
                </div>
              )}
            </div>
          )}


          {page === "add" && (
            <div className="form-panel">
              <div className="form-heading">
                <span className="eyebrow">FLEET MANAGEMENT</span>
                <h1>Register a vehicle</h1>
                <p>Add a new vehicle to your organization's fleet.</p>
              </div>

              {canManage ? (
                <form className="vehicle-form" onSubmit={registerVehicle}>
                  <div className="form-grid">
                    <div className="field">
                      <label>Registration Number *</label>
                      <input
                        required
                        placeholder="e.g. AP39AB1234"
                        value={vehicleForm.registration_number}
                        onChange={e => setVehicleForm({
                          ...vehicleForm,
                          registration_number: e.target.value.toUpperCase()
                        })}
                      />
                    </div>

                    <div className="field">
                      <label>Vehicle Type *</label>
                      <select
                        value={vehicleForm.vehicle_type}
                        onChange={e => setVehicleForm({
                          ...vehicleForm,
                          vehicle_type: e.target.value
                        })}
                      >
                        <option>Truck</option>
                        <option>Van</option>
                        <option>Car</option>
                        <option>Bus</option>
                        <option>Container</option>
                        <option>Other</option>
                      </select>
                    </div>

                    <div className="field">
                      <label>Capacity (kg) *</label>
                      <input
                        required
                        type="number"
                        min="1"
                        placeholder="e.g. 5000"
                        value={vehicleForm.capacity}
                        onChange={e => setVehicleForm({
                          ...vehicleForm,
                          capacity: e.target.value
                        })}
                      />
                    </div>

                    <div className="field">
                      <label>Fuel Type *</label>
                      <select
                        value={vehicleForm.fuel_type}
                        onChange={e => setVehicleForm({
                          ...vehicleForm,
                          fuel_type: e.target.value
                        })}
                      >
                        <option>Diesel</option>
                        <option>Petrol</option>
                        <option>Electric</option>
                        <option>CNG</option>
                        <option>Hybrid</option>
                      </select>
                    </div>

                    <div className="field">
                      <label>Vehicle Mileage (km/l)</label>
                      <input
                        type="number"
                        min="0.01"
                        step="0.1"
                        placeholder="e.g. 8.5"
                        value={vehicleForm.mileage_kmpl}
                        onChange={e => setVehicleForm({
                          ...vehicleForm,
                          mileage_kmpl: e.target.value
                        })}
                      />
                      <small>Optional. Used when reliable fuel-history mileage is unavailable.</small>
                    </div>



                    <div className="field">
                      <label>Assigned Driver</label>
                      <input
                        placeholder="Enter driver name"
                        value={vehicleForm.assigned_driver}
                        onChange={e => setVehicleForm({
                          ...vehicleForm,
                          assigned_driver: e.target.value
                        })}
                      />
                    </div>

                    <div className="field">
                      <label>Current Status</label>
                      <select
                        value={vehicleForm.status}
                        onChange={e => setVehicleForm({
                          ...vehicleForm,
                          status: e.target.value
                        })}
                      >
                        <option>Available</option>
                        <option>Active</option>
                        <option>Maintenance</option>
                        <option>Inactive</option>
                      </select>
                    </div>
                  </div>

                  <div className="form-actions">
                    <button type="button" className="secondary-btn"
                      onClick={() => setPage("vehicles")}>
                      Cancel
                    </button>
                    <button className="primary-btn" disabled={loading}>
                      {loading ? "Saving..." : "Save Vehicle →"}
                    </button>
                  </div>
                </form>
              ) : (
                <div className="alert error">You do not have permission to register vehicles.</div>
              )}
            </div>
          )}
        </section>

        <footer className="app-footer">
          <span>© 2026 FleetFlow · Fleet Management Platform</span>
          <span>Secure Operations</span>
        </footer>
      </main>
    </div>
  );
}

function StatCard({ label, value, icon, caption = "Current fleet records" }) {
  return (
    <div className="stat-card">
      <div className="stat-top">
        <span>{label}</span>
        <div className="stat-icon">{icon}</div>
      </div>
      <div className="stat-value">{value ?? 0}</div>
      <div className="stat-caption">{caption}</div>
    </div>
  );
}


function VehicleTable({ vehicles, onViewAll, canManage, onEdit, onDelete }) {
  return (
    <div className="panel table-panel">
      <div className="panel-heading">
        <div>
          <span className="eyebrow">FLEET DIRECTORY</span>
          <h3>Vehicle records ({vehicles.length})</h3>
        </div>

        {onViewAll && (
          <button className="text-btn" onClick={onViewAll}>
            View all →
          </button>
        )}
      </div>

      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>REGISTRATION</th>
              <th>VEHICLE TYPE</th>
              <th>CAPACITY</th>
              <th>FUEL</th>
              <th>MILEAGE</th>
              <th>ASSIGNED DRIVER</th>
              <th>STATUS</th>
              {canManage && <th>ACTIONS</th>}
            </tr>
          </thead>

          <tbody>
            {vehicles.length === 0 ? (
              <tr>
                <td colSpan={canManage ? 8 : 7} className="empty-table">
                  No matching vehicles found.
                </td>
              </tr>
            ) : (
              vehicles.map(vehicle => (
                <tr key={vehicle.id}>
                  <td className="registration">
                    {vehicle.registration_number}
                  </td>
                  <td>{vehicle.vehicle_type}</td>
                  <td>{Number(vehicle.capacity).toLocaleString()} kg</td>
                  <td>{vehicle.fuel_type}</td>
                  <td>
                    {vehicle.mileage_kmpl
                      ? `${vehicle.mileage_kmpl} km/l`
                      : "Not configured"}
                  </td>
                  <td>{vehicle.assigned_driver || "Unassigned"}</td>
                  <td>
                    <span className={`status-badge ${String(vehicle.status).toLowerCase()}`}>
                      <span></span>{vehicle.status}
                    </span>
                  </td>

                  {canManage && (
                    <td>
                      <div className="action-buttons">
                        <button
                          className="edit-action"
                          onClick={() => onEdit(vehicle)}
                        >
                          Edit
                        </button>

                        <button
                          className="delete-action"
                          onClick={() => onDelete(vehicle)}
                        >
                          Delete
                        </button>
                      </div>
                    </td>
                  )}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}


export default App;
