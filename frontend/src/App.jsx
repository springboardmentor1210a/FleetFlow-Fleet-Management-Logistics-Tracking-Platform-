
import { useState, useEffect, useRef, useCallback } from 'react'
import {
  NavLink,
  Routes,
  Route,
  Navigate,
  useLocation,
  useNavigate
} from 'react-router-dom'

import Welcome from './pages/Welcome'
import Signup from './pages/Signup'
import Login from './pages/Login'
import ForgotPassword from './pages/ForgotPassword'
import ResetPassword from './pages/ResetPassword'
import Vehicles from './pages/Vehicles'
import Drivers from './pages/Drivers'
import Assignments from './pages/Assignments'
import Maintenance from './pages/Maintenance'
import Reports from './pages/Reports'
import Analytics from './pages/Analytics'
import FleetPerformance from './pages/FleetPerformance'
import FuelMonitoring from './pages/FuelMonitoring'
import BackgroundJobs from './pages/BackgroundJobs'
import Shipments from './pages/Shipments'
import TripScheduling from './pages/TripScheduling'
import RealTimeTracking from './pages/RealTimeTracking'
import Profile from './pages/Profile'
import AccountDetails from './pages/AccountDetails'
import UserManagement from './pages/UserManagement'
import DriverDashboard from './pages/DriverDashboard'

import './App.css'

function Dashboard() {
  const [search, setSearch] = useState('')
  const [selectedStatus, setSelectedStatus] = useState('All')
  const [vehicles, setVehicles] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const fetchVehicles = useCallback(async () => {
    try {
      setLoading(true)
      setError('')

      const token = localStorage.getItem('access_token')

      const response = await fetch('https://fleetflow-fleet-management-logistics.onrender.com/vehicles/', {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      })

      if (!response.ok) {
        throw new Error('Unable to fetch vehicle details.')
      }

      const data = await response.json()
      setVehicles(Array.isArray(data) ? data : [])
    } catch (err) {
      setError(err.message || 'Something went wrong while loading vehicles.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchVehicles()
  }, [fetchVehicles])

  const totalVehicles = vehicles.length

  const assignedVehicles = vehicles.filter(
    vehicle => vehicle.status === 'Assigned'
  ).length

  const availableVehicles = vehicles.filter(
    vehicle => vehicle.status === 'Available'
  ).length

  const maintenanceVehicles = vehicles.filter(
    vehicle => vehicle.status === 'Under Maintenance'
  ).length

  const filteredVehicles = vehicles.filter(vehicle => {
    const registration = vehicle.registration_number || ''
    const type = vehicle.vehicle_type || ''
    const location = vehicle.current_location || ''
    const driver = vehicle.assigned_driver_name || ''

    const matchesSearch =
      registration.toLowerCase().includes(search.toLowerCase()) ||
      type.toLowerCase().includes(search.toLowerCase()) ||
      location.toLowerCase().includes(search.toLowerCase()) ||
      driver.toLowerCase().includes(search.toLowerCase())

    const matchesStatus =
      selectedStatus === 'All' || vehicle.status === selectedStatus

    return matchesSearch && matchesStatus
  })

  return (
    <>
      <section className="stats-grid">
        <div className="stat-card">
          <div className="stat-icon blue">🚛</div>
          <p>Total Vehicles</p>
          <h2>{loading ? '...' : totalVehicles}</h2>
          <small>Registered vehicles</small>
        </div>

        <div className="stat-card">
          <div className="stat-icon green">✓</div>
          <p>Assigned Vehicles</p>
          <h2>{loading ? '...' : assignedVehicles}</h2>
          <small>Currently assigned</small>
        </div>

        <div className="stat-card">
          <div className="stat-icon purple">🔑</div>
          <p>Available Vehicles</p>
          <h2>{loading ? '...' : availableVehicles}</h2>
          <small>Ready for assignment</small>
        </div>

        <div className="stat-card">
          <div className="stat-icon orange">🔧</div>
          <p>Under Maintenance</p>
          <h2>{loading ? '...' : maintenanceVehicles}</h2>
          <small>Currently under maintenance</small>
        </div>
      </section>

      <section className="overview-section">
        <div className="section-heading">
          <div>
            <h2>Fleet Overview</h2>
            <p>Current registered vehicle status and information</p>
          </div>

          <button
            className="refresh-button"
            onClick={fetchVehicles}
            disabled={loading}
          >
            ↻ {loading ? 'Refreshing...' : 'Refresh'}
          </button>
        </div>

        <div className="filter-bar">
          <input
            type="text"
            placeholder="Search registration, driver or vehicle type..."
            value={search}
            onChange={e => setSearch(e.target.value)}
          />

          <select
            value={selectedStatus}
            onChange={e => setSelectedStatus(e.target.value)}
          >
            <option value="All">All Statuses</option>
            <option value="Available">Available</option>
            <option value="Assigned">Assigned</option>
            <option value="Under Maintenance">Under Maintenance</option>
          </select>
        </div>

        {error && (
          <div className="no-data">
            {error}
            <br />
            <button className="refresh-button" onClick={fetchVehicles}>
              Try Again
            </button>
          </div>
        )}

        <div className="table-container">
          <table>
            <thead>
              <tr>
                <th>Vehicle ID</th>
                <th>Registration No.</th>
                <th>Vehicle Type</th>
                <th>Driver ID</th>
                <th>Location</th>
                <th>Status</th>
              </tr>
            </thead>

            <tbody>
              {loading ? (
                <tr>
                  <td colSpan="6" className="no-data">
                    Loading registered vehicles...
                  </td>
                </tr>
              ) : !error && filteredVehicles.length > 0 ? (
                filteredVehicles.map(vehicle => {
                  const status = vehicle.status || 'Unknown'

                  return (
                    <tr key={vehicle.id}>
                      <td>VH-{String(vehicle.id).padStart(3, '0')}</td>
                      <td>
                        <strong>{vehicle.registration_number || '-'}</strong>
                      </td>
                      <td>{vehicle.vehicle_type || '-'}</td>
                      <td>
                        {vehicle.assigned_driver_id
                          ? `Driver #${vehicle.assigned_driver_id}`
                          : 'Not Assigned'}
                      </td>
                      <td>{vehicle.current_location || '-'}</td>
                      <td>
                        <span
                          className={`status ${status
                            .toLowerCase()
                            .replace(/\s+/g, '-')}`}
                        >
                          {status}
                        </span>
                      </td>
                    </tr>
                  )
                })
              ) : !error ? (
                <tr>
                  <td colSpan="6" className="no-data">
                    {vehicles.length === 0
                      ? 'No vehicles registered yet.'
                      : 'No vehicles found for the selected search or filter.'}
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>

        <div className="table-footer">
          Showing {loading ? 0 : filteredVehicles.length} of {totalVehicles} registered vehicles
        </div>
      </section>
    </>
  )
}

function App() {
  const location = useLocation()
  const navigate = useNavigate()

  const [user, setUser] = useState(null)
  const [profileOpen, setProfileOpen] = useState(false)
  const [notificationOpen, setNotificationOpen] = useState(false)
  const [loadingUser, setLoadingUser] = useState(true)

  const [notifications, setNotifications] = useState([])
  const [unreadCount, setUnreadCount] = useState(0)
  const [notificationsLoading, setNotificationsLoading] = useState(false)
  const [notificationError, setNotificationError] = useState('')
  const [notificationActionError, setNotificationActionError] = useState('')

  const profileRef = useRef(null)
  const notificationRef = useRef(null)

  const token = localStorage.getItem('access_token')

  // =========================================
  // AUTHENTICATION
  // =========================================

  useEffect(() => {
    if (!token) {
      setUser(null)
      setLoadingUser(false)
      return
    }

    const fetchUser = async () => {
      try {
        const response = await fetch('https://fleetflow-fleet-management-logistics.onrender.com/auth/me', {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        })

        if (!response.ok) {
          throw new Error('Session expired')
        }

        const data = await response.json()
        setUser(data)
      } catch (error) {
        localStorage.removeItem('access_token')
        setUser(null)
        navigate('/', { replace: true })
      } finally {
        setLoadingUser(false)
      }
    }

    setLoadingUser(true)
    fetchUser()
  }, [token, navigate])

  // =========================================
  // NOTIFICATIONS
  // =========================================

  const fetchNotifications = useCallback(async () => {
    if (!token) return

    try {
      setNotificationsLoading(true)
      setNotificationError('')

      const headers = {
        Authorization: `Bearer ${token}`,
      }

      const [notificationsResponse, countResponse] = await Promise.all([
        fetch('https://fleetflow-fleet-management-logistics.onrender.com/notifications/', { headers }),
        fetch('https://fleetflow-fleet-management-logistics.onrender.com/notifications/unread-count', { headers }),
      ])

      if (!notificationsResponse.ok || !countResponse.ok) {
        throw new Error('Unable to load notifications.')
      }

      const notificationsData = await notificationsResponse.json()
      const countData = await countResponse.json()

      setNotifications(
        Array.isArray(notificationsData) ? notificationsData : []
      )

      setUnreadCount(countData.unread_count || 0)
    } catch (error) {
      setNotificationError(error.message || 'Failed to load notifications.')
    } finally {
      setNotificationsLoading(false)
    }
  }, [token])

  useEffect(() => {
    if (!token || !user) return

    fetchNotifications()

    const interval = setInterval(fetchNotifications, 15000)

    return () => clearInterval(interval)
  }, [token, user, fetchNotifications])

  const markNotificationRead = async (notificationId) => {
    try {
      setNotificationActionError('')

      const response = await fetch(
        `https://fleetflow-fleet-management-logistics.onrender.com/notifications/${notificationId}/read`,
        {
          method: 'PATCH',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ is_read: true }),
        }
      )

      if (!response.ok) {
        throw new Error('Unable to mark notification as read.')
      }

      await fetchNotifications()
    } catch (error) {
      setNotificationActionError(error.message)
    }
  }

  const markAllNotificationsRead = async () => {
    try {
      setNotificationActionError('')

      const response = await fetch(
        'https://fleetflow-fleet-management-logistics.onrender.com/notifications/mark-all-read',
        {
          method: 'PATCH',
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      )

      if (!response.ok) {
        throw new Error('Unable to mark all notifications as read.')
      }

      await fetchNotifications()
    } catch (error) {
      setNotificationActionError(error.message)
    }
  }

  const deleteNotification = async (notificationId) => {
    try {
      setNotificationActionError('')

      const response = await fetch(
        `https://fleetflow-fleet-management-logistics.onrender.com/notifications/${notificationId}`,
        {
          method: 'DELETE',
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      )

      if (!response.ok) {
        throw new Error('Unable to delete notification.')
      }

      await fetchNotifications()
    } catch (error) {
      setNotificationActionError(error.message)
    }
  }

  // =========================================
  // CLOSE DROPDOWNS WHEN CLICKING OUTSIDE
  // =========================================

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (profileRef.current && !profileRef.current.contains(event.target)) {
        setProfileOpen(false)
      }

      if (
        notificationRef.current &&
        !notificationRef.current.contains(event.target)
      ) {
        setNotificationOpen(false)
      }
    }

    document.addEventListener('mousedown', handleClickOutside)

    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
    }
  }, [])

  // =========================================
  // LOGOUT
  // =========================================

  const handleLogout = () => {
    localStorage.removeItem('access_token')

    setUser(null)
    setNotifications([])
    setUnreadCount(0)
    setProfileOpen(false)
    setNotificationOpen(false)

    navigate('/', { replace: true })
  }

  // =========================================
  // PUBLIC PAGES
  // =========================================

  if (location.pathname === '/forgot-password') {
    return <ForgotPassword />
  }

  if (location.pathname === '/reset-password') {
    return <ResetPassword />
  }

  if (!token) {
    if (location.pathname === '/login') {
      return <Login />
    }

    if (location.pathname === '/signup') {
      return <Signup />
    }

    if (location.pathname === '/') {
      return <Welcome />
    }

    return <Navigate to="/" replace />
  }

  if (loadingUser || !user) {
    return <div className="loading-screen">Loading your account...</div>
  }

  if (
    location.pathname === '/login' ||
    location.pathname === '/signup'
  ) {
    return <Navigate to="/" replace />
  }

  // =========================================
  // USER DETAILS AND ROLE PERMISSIONS
  // =========================================

  const displayName = user.full_name || user.username || 'User'
  const displayRole = user.role || 'User'
  const initial = displayName.charAt(0).toUpperCase()

  const normalizedRole = String(user.role || '').trim().toLowerCase()

  const isAdministrator = normalizedRole === 'administrator'
  const isFleetManager = normalizedRole === 'fleet manager'
  const isDispatcher = normalizedRole === 'dispatcher'
  const isDriver = normalizedRole === 'driver'

  const canManageOperations = isFleetManager || isDispatcher

  const canViewAnalytics = isAdministrator || canManageOperations
  const canViewShipments = isAdministrator || canManageOperations || isDriver
  const canViewTracking = isAdministrator || canManageOperations || isDriver
  const canViewReports = isAdministrator || canManageOperations

  // Administrator, Fleet Manager and Dispatcher can access Background Jobs.
  const canViewBackgroundJobs =
    isAdministrator || isFleetManager || isDispatcher

  // Dispatcher must not access these three modules.
  const canViewMaintenance = isAdministrator || isFleetManager
  const canViewFleetPerformance = isAdministrator || isFleetManager
  const canViewFuelMonitoring = isAdministrator || isFleetManager

  return (
    <div className="dashboard">
      <aside className="sidebar">
        <div className="brand">
          <span className="brand-icon">🚚</span>
          <h2>FleetFlow</h2>
        </div>

        <p className="menu-heading">MAIN MENU</p>

        <nav className="navigation">
          {isAdministrator && (
            <>
              <NavLink to="/" end className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
                <span>▦</span> Fleet Monitoring
              </NavLink>

              <NavLink to="/fleet-performance" className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
                <span>🏆</span> Driver Performance Reports
              </NavLink>

              <NavLink to="/analytics" className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
                <span>📈</span> Operational Analytics
              </NavLink>

              <NavLink to="/shipments" className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
                <span>📦</span> Shipment Monitoring
              </NavLink>

              <NavLink to="/maintenance" className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
                <span>🔧</span> Maintenance Analytics
              </NavLink>

              <NavLink to="/reports" className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
                <span>📊</span> Reports
              </NavLink>

              <NavLink to="/user-management" className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
                <span>👥</span> User Management
              </NavLink>
            </>
          )}

          {canManageOperations && (
            <>
              <NavLink to="/" end className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
                <span>▦</span> Dashboard
              </NavLink>

              <NavLink to="/vehicles" className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
                <span>🚛</span> Vehicles
              </NavLink>

              <NavLink to="/drivers" className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
                <span>👤</span> Drivers
              </NavLink>

              <NavLink to="/assignments" className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
                <span>📋</span> Assignments
              </NavLink>

              {isFleetManager && (
                <NavLink to="/maintenance" className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
                  <span>🔧</span> Maintenance
                </NavLink>
              )}

              <NavLink to="/reports" className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
                <span>📊</span> Reports
              </NavLink>

              <NavLink to="/analytics" className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
                <span>📈</span> Operational Analytics
              </NavLink>

              {isFleetManager && (
                <>
                  <NavLink to="/fleet-performance" className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
                    <span>🏆</span> Fleet Performance
                  </NavLink>

                  <NavLink to="/fuel-monitoring" className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
                    <span>⛽</span> Fuel Monitoring
                  </NavLink>
                </>
              )}

              <NavLink to="/shipments" className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
                <span>📦</span> Shipments
              </NavLink>

              <NavLink to="/trip-scheduling" className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
                <span>🗓️</span> Trip Scheduling
              </NavLink>

              <NavLink to="/real-time-tracking" className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
                <span>📍</span> Real-Time Tracking
              </NavLink>
            </>
          )}

          {isDriver && (
            <>
              <NavLink to="/" end className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
                <span>▦</span> Dashboard
              </NavLink>

              <NavLink to="/my-performance" className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
                <span>🏆</span> My Performance
              </NavLink>

              <NavLink to="/assignments" className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
                <span>📋</span> My Assignments
              </NavLink>

              <NavLink to="/shipments" className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
                <span>📦</span> My Shipments
              </NavLink>

              <NavLink to="/trip-scheduling" className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
                <span>🗓️</span> Trip Scheduling
              </NavLink>

              <NavLink to="/real-time-tracking" className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
                <span>📍</span> Real-Time Tracking
              </NavLink>
            </>
          )}

          {canViewBackgroundJobs && (
            <NavLink
              to="/background-jobs"
              className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}
            >
              <span>⚙️</span> Background Jobs
            </NavLink>
          )}
        </nav>

        <div className="sidebar-bottom">
          <p>Fleet Management System</p>
          <span>Version 1.0</span>
        </div>
      </aside>

      <main className="main-content">
        <header className="topbar">
          <div>
            <h1>
              {isAdministrator
                ? 'Administrator Dashboard'
                : isDispatcher
                  ? 'Dispatcher Dashboard'
                  : isDriver
                    ? 'Driver Dashboard'
                    : 'Fleet Monitoring Dashboard'}
            </h1>

            <p>
              {isAdministrator
                ? 'Review platform activity, fleet performance and system information.'
                : isDriver
                  ? 'View your personal performance, attendance and trip information.'
                  : 'Monitor and manage your fleet operations.'}
            </p>
          </div>

          <div className="topbar-actions">
            <div className="notification-wrapper" ref={notificationRef}>
              <button
                type="button"
                className="notification-button"
                onClick={() => {
                  setNotificationOpen(!notificationOpen)
                  setProfileOpen(false)
                  setNotificationActionError('')
                  fetchNotifications()
                }}
                aria-label="Open notifications"
                aria-expanded={notificationOpen}
              >
                <span>🔔</span>
                {unreadCount > 0 && (
                  <span className="notification-badge">
                    {unreadCount > 99 ? '99+' : unreadCount}
                  </span>
                )}
              </button>

              {notificationOpen && (
                <div className="notification-dropdown">
                  <div className="notification-dropdown-header">
                    <strong>Notifications</strong>
                    <span>{unreadCount} unread notifications</span>

                    {unreadCount > 0 && (
                      <button
                        type="button"
                        className="mark-all-read-button"
                        onClick={markAllNotificationsRead}
                      >
                        Mark All as Read
                      </button>
                    )}
                  </div>

                  {notificationActionError && (
                    <div className="notification-action-error">
                      {notificationActionError}
                    </div>
                  )}

                  {notificationsLoading ? (
                    <div className="notification-empty">
                      Loading notifications...
                    </div>
                  ) : notificationError ? (
                    <div className="notification-empty">
                      {notificationError}
                      <br />
                      <button type="button" onClick={fetchNotifications}>
                        Try Again
                      </button>
                    </div>
                  ) : notifications.length === 0 ? (
                    <div className="notification-empty">
                      No notifications available.
                    </div>
                  ) : (
                    <div className="notification-list">
                      {notifications.map(notification => (
                        <div
                          key={notification.id}
                          className={`notification-item ${notification.is_read ? 'read' : 'unread'}`}
                        >
                          <button
                            type="button"
                            className="notification-content-button"
                            onClick={() => {
                              if (!notification.is_read) {
                                markNotificationRead(notification.id)
                              }
                            }}
                          >
                            <div className="notification-item-heading">
                              <strong>{notification.title}</strong>
                              {!notification.is_read && (
                                <span className="unread-dot"></span>
                              )}
                            </div>

                            <p>{notification.message}</p>

                            <small>
                              {new Date(notification.created_at).toLocaleString()}
                            </small>

                            <span className="notification-click-hint">
                              {notification.is_read
                                ? 'Already read'
                                : 'Click to mark as read'}
                            </span>
                          </button>

                          <button
                            type="button"
                            className="notification-delete-button"
                            onClick={() => deleteNotification(notification.id)}
                            aria-label="Delete notification"
                            title="Delete notification"
                          >
                            🗑️
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="profile-wrapper" ref={profileRef}>
              <button
                type="button"
                className="profile profile-button"
                onClick={() => {
                  setProfileOpen(!profileOpen)
                  setNotificationOpen(false)
                }}
                aria-expanded={profileOpen}
              >
                <div className="profile-avatar">{initial}</div>

                <div className="profile-text">
                  <strong>{displayRole}</strong>
                  <small>{displayName}</small>
                </div>

                <span className="profile-arrow">⌄</span>
              </button>

              {profileOpen && (
                <div className="profile-dropdown">
                  <div className="dropdown-user">
                    <strong>{displayName}</strong>
                    <span>{user.email}</span>
                    <small>{displayRole}</small>
                  </div>

                  <button
                    type="button"
                    className="dropdown-item"
                    onClick={() => {
                      setProfileOpen(false)
                      navigate('/profile')
                    }}
                  >
                    👤 My Profile
                  </button>

                  <button
                    type="button"
                    className="dropdown-item"
                    onClick={() => {
                      setProfileOpen(false)
                      navigate('/account-details')
                    }}
                  >
                    ⚙️ Account Details
                  </button>

                  <button
                    type="button"
                    className="dropdown-item logout-item"
                    onClick={handleLogout}
                  >
                    ↪ Logout
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        <Routes>
          <Route
            path="/"
            element={isDriver ? <DriverDashboard /> : <Dashboard />}
          />

          <Route path="/profile" element={<Profile />} />
          <Route path="/account-details" element={<AccountDetails />} />

          <Route
            path="/my-performance"
            element={isDriver ? <DriverDashboard /> : <Navigate to="/" replace />}
          />

          <Route
            path="/vehicles"
            element={canManageOperations ? <Vehicles /> : <Navigate to="/" replace />}
          />

          <Route
            path="/drivers"
            element={
              canManageOperations
                ? <Drivers role={normalizedRole} />
                : <Navigate to="/" replace />
            }
          />

          <Route
            path="/assignments"
            element={canManageOperations || isDriver ? <Assignments /> : <Navigate to="/" replace />}
          />

          <Route
            path="/trip-scheduling"
            element={canManageOperations || isDriver ? <TripScheduling /> : <Navigate to="/" replace />}
          />

          <Route
            path="/maintenance"
            element={
              canViewMaintenance
                ? <Maintenance />
                : <Navigate to="/" replace />
            }
          />

          <Route
            path="/reports"
            element={canViewReports ? <Reports /> : <Navigate to="/" replace />}
          />

          <Route
            path="/analytics"
            element={canViewAnalytics ? <Analytics /> : <Navigate to="/" replace />}
          />

          <Route
            path="/fleet-performance"
            element={
              canViewFleetPerformance
                ? <FleetPerformance />
                : <Navigate to="/" replace />
            }
          />

          <Route
            path="/fuel-monitoring"
            element={
              canViewFuelMonitoring
                ? <FuelMonitoring />
                : <Navigate to="/" replace />
            }
          />

          <Route
            path="/background-jobs"
            element={
              canViewBackgroundJobs ? (
                <BackgroundJobs />
              ) : (
                <section
                  className="overview-section"
                  style={{
                    margin: '30px',
                    padding: '30px',
                    textAlign: 'center',
                  }}
                >
                  <div style={{ fontSize: '42px', marginBottom: '15px' }}>
                    🔒
                  </div>

                  <h2>Access Denied</h2>

                  <p style={{ marginTop: '12px' }}>
                    You do not have permission to access this resource.
                  </p>
                </section>
              )
            }
          />

          <Route
            path="/shipments"
            element={canViewShipments ? <Shipments /> : <Navigate to="/" replace />}
          />

          <Route
            path="/real-time-tracking"
            element={canViewTracking ? <RealTimeTracking /> : <Navigate to="/" replace />}
          />

          <Route
            path="/user-management"
            element={isAdministrator ? <UserManagement /> : <Navigate to="/" replace />}
          />

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>

        <footer className="footer">
          FleetFlow © | Fleet Management & Logistics Platform
        </footer>
      </main>
    </div>
  )
}

export default App
