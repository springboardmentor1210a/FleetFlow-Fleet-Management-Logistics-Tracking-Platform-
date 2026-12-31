import { NavLink } from 'react-router-dom'
import { Headset, LayoutDashboard, Truck, Users, Package, MapPinned, ClipboardList, Wrench, ChartNoAxesCombined, Settings, LogOut, Workflow, Clock3, Bell } from 'lucide-react'
import TruckMark from './TruckMark'
import { useAuth } from '../context/AuthContext'
import { routeRoles } from '../auth/roles'

const items = [
  { to: '/dashboard', label: 'Dashboard', Icon: LayoutDashboard, roles: routeRoles['/dashboard'] },
  { to: '/vehicles', label: 'Vehicles', Icon: Truck, roles: routeRoles['/vehicles'] },
  { to: '/dispatchers', label: 'Dispatcher Management', Icon: Headset, roles: routeRoles['/dispatchers'] },
  { to: '/drivers', label: 'Drivers', Icon: Users, roles: routeRoles['/drivers'] },
  { to: '/shipments', label: 'Shipments', driverLabel: 'My Deliveries', Icon: Package, roles: routeRoles['/shipments'] },
  { to: '/assignments', label: 'Assignments', Icon: ClipboardList, roles: routeRoles['/assignments'] },
  { to: '/tracking', label: 'Live Tracking', Icon: MapPinned, roles: routeRoles['/tracking'] },
  { to: '/attendance', label: 'My Attendance', Icon: Clock3, roles: routeRoles['/attendance'] },
  { to: '/maintenance', label: 'Maintenance', Icon: Wrench, roles: routeRoles['/maintenance'] },
  { to: '/background-jobs', label: 'Background Jobs', Icon: Workflow, roles: routeRoles['/background-jobs'] },
  { to: '/notifications', label: 'Notifications', Icon: Bell, roles: routeRoles['/notifications'] },
  { to: '/reports', label: 'Reports', Icon: ChartNoAxesCombined, roles: routeRoles['/reports'] },
  { to: '/settings', label: 'Settings', Icon: Settings, roles: routeRoles['/settings'] },
]

export default function Sidebar() {
  const { user, logout } = useAuth()
  return (
    <aside className="sidebar glass-panel">
      <div className="sidebar-brand"><TruckMark /></div>
      <nav className="side-nav">
        {items.filter(item => item.roles.includes(user?.role)).map(({ to, label, driverLabel, Icon }) => (
          <NavLink key={to} to={to} className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
            <Icon size={19} strokeWidth={2.1} /><span>{user?.role === 'Driver' ? driverLabel || label : label}</span>
          </NavLink>
        ))}
      </nav>
      <div className="sidebar-bottom">
        <div className="mini-truck-scene"><div className="road-glow" /><div className="mini-truck"><span /></div></div>
        <div className="sidebar-user">
          <div className="avatar">{user?.full_name?.slice(0, 1) || 'A'}</div>
          <div className="user-copy"><strong>{user?.role === 'Administrator' ? 'Admin' : user?.full_name || 'Admin User'}</strong><small>{user?.role || 'Administrator'}</small></div>
        </div>
        <button className="logout-button" onClick={logout}><LogOut size={16} /> Logout</button>
      </div>
    </aside>
  )
}
