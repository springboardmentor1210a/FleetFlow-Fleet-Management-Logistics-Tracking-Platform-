import { useEffect, useRef, useState } from 'react'
import { Bell, Search, ChevronDown, Settings, LogOut, Package } from 'lucide-react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import api from '../api'

export default function Topbar({ title, subtitle, searchValue, onSearch }) {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [search, setSearch] = useState(searchValue ?? '')
  const [openMenu, setOpenMenu] = useState('')
  const [notifications, setNotifications] = useState([])
  const [unreadCount, setUnreadCount] = useState(0)
  const topbarRef = useRef(null)
  const canSearchVehicles = ['Administrator', 'Fleet Manager', 'Dispatcher'].includes(user?.role)
  const canViewMaintenance = ['Administrator', 'Fleet Manager'].includes(user?.role)

  useEffect(() => {
    setSearch(searchValue ?? '')
  }, [searchValue])

  useEffect(() => {
    if (!user?.id) return undefined
    let active = true
    const loadNotifications = async () => {
      try {
        const { data } = await api.get('/notifications', { params: { limit: 5 } })
        if (active) {
          setNotifications(data.items)
          setUnreadCount(data.unread_count)
        }
      } catch {
        if (active) setNotifications([])
      }
    }
    loadNotifications()
    const timer = window.setInterval(loadNotifications, 30000)
    return () => {
      active = false
      window.clearInterval(timer)
    }
  }, [user?.id])

  useEffect(() => {
    function closeMenus(event) {
      if (!topbarRef.current?.contains(event.target)) setOpenMenu('')
    }
    document.addEventListener('mousedown', closeMenus)
    return () => document.removeEventListener('mousedown', closeMenus)
  }, [])

  function submitSearch(event) {
    event.preventDefault()
    const query = search.trim()
    onSearch?.(query)
    if (!query) return
    if (location.pathname === '/vehicles') return
    if (location.pathname === '/drivers') return
    if (location.pathname === '/shipments') return
    navigate(`/vehicles?search=${encodeURIComponent(query)}`)
  }

  function performLogout() {
    setOpenMenu('')
    logout()
    navigate('/login', { replace: true })
  }

  async function openNotification(notification) {
    if (!notification.read_at) {
      try {
        await api.patch(`/notifications/${notification.id}/read`)
        setUnreadCount(count => Math.max(0, count - 1))
        setNotifications(items => items.map(item => item.id === notification.id
          ? { ...item, read_at: new Date().toISOString() }
          : item))
      } catch {
        return
      }
    }
    setOpenMenu('')
    navigate(notification.link_url || '/notifications')
  }

  return (
    <header className="topbar" ref={topbarRef}>
      <div className="page-heading"><h1>{title}</h1><p>{subtitle}</p></div>
      <div className="top-actions">
        {canSearchVehicles && <form className="global-search" onSubmit={submitSearch}>
          <Search size={17} />
          <input value={search} onChange={event => { setSearch(event.target.value); onSearch?.(event.target.value) }} placeholder="Search drivers, vehicles..." />
        </form>}
        <div className="topbar-menu-wrap">
          <button type="button" className="icon-button notification-button" aria-label={`Notifications${unreadCount ? `, ${unreadCount} unread` : ''}`} aria-expanded={openMenu === 'notifications'} onClick={() => setOpenMenu(openMenu === 'notifications' ? '' : 'notifications')}><Bell size={19} />{unreadCount > 0 && <i>{unreadCount > 9 ? '9+' : unreadCount}</i>}</button>
          {openMenu === 'notifications' && <div className="topbar-popover notification-popover">
            <strong>Notifications {unreadCount > 0 && <small>{unreadCount} unread</small>}</strong>
            {notifications.map(notification => <button type="button" key={notification.id} className={notification.read_at ? '' : 'notification-unread'} onClick={() => openNotification(notification)}>
              <Package size={16}/><span><b>{notification.title}</b><small>{notification.message}</small></span>
            </button>)}
            {!notifications.length && <p className="notification-empty">You’re all caught up.</p>}
            <button type="button" onClick={() => { setOpenMenu(''); navigate('/notifications') }}><Bell size={16}/><span><b>Open notification center</b><small>History and delivery preferences</small></span></button>
            {canViewMaintenance && <button type="button" onClick={() => { setOpenMenu(''); navigate('/maintenance') }}><Settings size={16}/><span><b>Fleet maintenance</b><small>Review maintenance schedules</small></span></button>}
          </div>}
        </div>
        <div className="topbar-menu-wrap">
          <button type="button" className="profile-chip" aria-expanded={openMenu === 'profile'} onClick={() => setOpenMenu(openMenu === 'profile' ? '' : 'profile')}>
            <span className="profile-avatar">{user?.full_name?.slice(0,1) || 'A'}</span>
            <span>{user?.role === 'Administrator' ? 'Admin' : user?.role || 'Admin'}</span>
            <ChevronDown size={15}/>
          </button>
          {openMenu === 'profile' && <div className="topbar-popover profile-popover">
            <div className="profile-popover-name"><strong>{user?.full_name}</strong><small>{user?.email}</small></div>
            <button type="button" onClick={() => { setOpenMenu(''); navigate('/settings') }}><Settings size={16}/> Account settings</button>
            <button type="button" onClick={performLogout}><LogOut size={16}/> Logout</button>
          </div>}
        </div>
      </div>
    </header>
  )
}
