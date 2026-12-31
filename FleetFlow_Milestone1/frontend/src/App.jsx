import { Navigate, Route, Routes } from 'react-router-dom'
import { useAuth } from './context/AuthContext'
import AppShell from './components/AppShell'
import Login from './pages/Login'
import Register from './pages/Register'
import Dashboard from './pages/Dashboard'
import Vehicles from './pages/Vehicles'
import Dispatchers from './pages/Dispatchers'
import Drivers from './pages/Drivers'
import Shipments from './pages/Shipments'
import Assignments from './pages/Assignments'
import Maintenance from './pages/Maintenance'
import Tracking from './pages/Tracking'
import OperationalPages from './pages/OperationalPages'
import BackgroundJobs from './pages/BackgroundJobs'
import DriverDashboard from './pages/DriverDashboard'
import DriverAttendance from './pages/DriverAttendance'
import Notifications from './pages/Notifications'
import { routeRoles } from './auth/roles'

function Protected({children}) {
  const {user,loading}=useAuth()
  if(loading)return <div className="loading-screen"><div className="loader-ring"/><span>Loading FleetFlow...</span></div>
  return user?children:<Navigate to="/login" replace/>
}
function RoleProtected({roles, children}) {
  const { user, loading } = useAuth()
  if (loading) return <div className="loading-screen"><div className="loader-ring"/><span>Checking access…</span></div>
  return roles.includes(user?.role) ? children : <Navigate to="/dashboard" replace/>
}
function HomeRedirect(){const {user}=useAuth();return <Navigate to={user?'/dashboard':'/login'} replace/>}

export default function App(){
  return <Routes>
    <Route path="/login" element={<Login/>}/>
    <Route path="/login/:roleSlug" element={<Login/>}/>
    <Route path="/register" element={<Register key="manager"/>}/>
    <Route path="/register/dispatcher" element={<Register key="dispatcher" dispatcher/>}/>
    <Route path="/register/driver" element={<Register key="driver" driver/>}/>
    <Route path="/" element={<HomeRedirect/>}/>
    <Route element={<Protected><AppShell/></Protected>}>
      <Route path="/dashboard" element={<RoleProtected roles={routeRoles['/dashboard']}><Dashboard/></RoleProtected>}/>
      <Route path="/vehicles" element={<RoleProtected roles={routeRoles['/vehicles']}><Vehicles/></RoleProtected>}/>
      <Route path="/dispatchers" element={<RoleProtected roles={routeRoles['/dispatchers']}><Dispatchers/></RoleProtected>}/>
      <Route path="/drivers" element={<RoleProtected roles={routeRoles['/drivers']}><Drivers/></RoleProtected>}/>
      <Route path="/shipments" element={<RoleProtected roles={routeRoles['/shipments']}><Shipments/></RoleProtected>}/>
      <Route path="/assignments" element={<RoleProtected roles={routeRoles['/assignments']}><Assignments/></RoleProtected>}/>
      <Route path="/tracking" element={<RoleProtected roles={routeRoles['/tracking']}><Tracking/></RoleProtected>}/>
      <Route path="/attendance" element={<RoleProtected roles={routeRoles['/attendance']}><DriverAttendance/></RoleProtected>}/>
      <Route path="/maintenance" element={<RoleProtected roles={routeRoles['/maintenance']}><Maintenance/></RoleProtected>}/>
      <Route path="/background-jobs" element={<RoleProtected roles={routeRoles['/background-jobs']}><BackgroundJobs/></RoleProtected>}/>
      <Route path="/reports" element={<RoleProtected roles={routeRoles['/reports']}><OperationalPages mode="reports"/></RoleProtected>}/>
      <Route path="/settings" element={<RoleProtected roles={routeRoles['/settings']}><OperationalPages mode="settings"/></RoleProtected>}/>
      <Route path="/notifications" element={<RoleProtected roles={routeRoles['/notifications']}><Notifications/></RoleProtected>}/>
    </Route>
    <Route path="*" element={<HomeRedirect/>}/>
  </Routes>
}
