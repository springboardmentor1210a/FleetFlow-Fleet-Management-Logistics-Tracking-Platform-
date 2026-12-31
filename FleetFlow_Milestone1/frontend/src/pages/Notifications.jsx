import { useCallback, useEffect, useState } from 'react'
import { Bell, Check, CheckCheck, Mail, MessageSquare, Phone, Smartphone } from 'lucide-react'
import api from '../api'
import Topbar from '../components/Topbar'
import './notifications.css'

const formatDate = value => new Date(value).toLocaleString()
const decodeVapidKey = value => {
  const padding = '='.repeat((4 - value.length % 4) % 4)
  const base64 = (value + padding).replace(/-/g, '+').replace(/_/g, '/')
  return Uint8Array.from(atob(base64), character => character.charCodeAt(0))
}

export default function Notifications() {
  const [items, setItems] = useState([])
  const [unreadCount, setUnreadCount] = useState(0)
  const [config, setConfig] = useState(null)
  const [preferences, setPreferences] = useState({ email: '', email_enabled: true, sms_enabled: true, push_enabled: false, phone_number: '' })
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  const load = useCallback(async () => {
    try {
      const [notificationResponse, configResponse] = await Promise.all([
        api.get('/notifications', { params: { limit: 100 } }),
        api.get('/notifications/config'),
      ])
      setItems(notificationResponse.data.items)
      setUnreadCount(notificationResponse.data.unread_count)
      setConfig(configResponse.data)
      setPreferences(configResponse.data.preferences)
    } catch (requestError) {
      setError(requestError.response?.data?.detail || 'Unable to load notifications.')
    }
  }, [])

  useEffect(() => { load() }, [load])

  async function markRead(notification) {
    if (notification.read_at) return
    try {
      await api.patch(`/notifications/${notification.id}/read`)
      setItems(current => current.map(item => item.id === notification.id
        ? { ...item, read_at: new Date().toISOString() }
        : item))
      setUnreadCount(count => Math.max(0, count - 1))
    } catch (requestError) {
      setError(requestError.response?.data?.detail || 'Unable to mark notification as read.')
    }
  }

  async function markAllRead() {
    setBusy('read-all')
    setError('')
    try {
      await api.post('/notifications/read-all')
      setItems(current => current.map(item => ({ ...item, read_at: item.read_at || new Date().toISOString() })))
      setUnreadCount(0)
    } catch (requestError) {
      setError(requestError.response?.data?.detail || 'Unable to mark notifications as read.')
    } finally {
      setBusy('')
    }
  }

  async function savePreferences(event) {
    event.preventDefault()
    setBusy('preferences')
    setError('')
    setSuccess('')
    try {
      await api.put('/notifications/preferences', preferences)
      setSuccess('Notification preferences saved.')
      await load()
    } catch (requestError) {
      setError(requestError.response?.data?.detail || 'Unable to save notification preferences.')
    } finally {
      setBusy('')
    }
  }

  async function togglePush() {
    setBusy('push')
    setError('')
    setSuccess('')
    try {
      if (!config?.push_configured || !config.vapid_public_key) {
        throw new Error('Push delivery is not configured on the server yet.')
      }
      if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) {
        throw new Error('This browser does not support web push notifications.')
      }
      const enable = !preferences.push_enabled
      const registration = await navigator.serviceWorker.register('/sw.js')
      if (enable) {
        const permission = await Notification.requestPermission()
        if (permission !== 'granted') throw new Error('Browser notification permission was not granted.')
        const subscription = await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: decodeVapidKey(config.vapid_public_key),
        })
        await api.post('/notifications/push-subscriptions', subscription.toJSON())
        await api.put('/notifications/preferences', { ...preferences, push_enabled: true })
      } else {
        const subscription = await registration.pushManager.getSubscription()
        if (subscription) {
          await api.delete('/notifications/push-subscriptions', { params: { endpoint: subscription.endpoint } })
          await subscription.unsubscribe()
        }
        await api.put('/notifications/preferences', { ...preferences, push_enabled: false })
      }
      setSuccess(enable ? 'Browser push notifications enabled.' : 'Browser push notifications disabled.')
      await load()
    } catch (requestError) {
      setError(requestError.response?.data?.detail || requestError.message || 'Unable to update push notifications.')
    } finally {
      setBusy('')
    }
  }

  const updatePreference = (name, value) => setPreferences(current => ({ ...current, [name]: value }))

  return <div className="page-content notification-page">
    <Topbar title="Notifications" subtitle="Delivery updates, maintenance alerts, and notification preferences."/>
    {error && <div className="notice error" role="alert">{error}</div>}
    {success && <div className="notice success" role="status">{success}</div>}

    <section className="content-card glass-panel notification-preferences">
      <div className="section-title-row">
        <div><h2><Bell size={19}/> Notification channels</h2><p>In-app alerts are always on. Enable optional channels below.</p></div>
      </div>
      <form onSubmit={savePreferences}>
        <div className="notification-channel-grid">
          <label className="notification-channel">
            <Mail size={19}/><span><strong>Email notifications</strong><small>{config?.email_configured ? 'Configured' : 'Not configured by administrator'}</small></span>
            <input type="checkbox" checked={preferences.email_enabled} disabled={!config?.email_configured} onChange={event => updatePreference('email_enabled', event.target.checked)}/>
          </label>
          <label className="notification-channel">
            <MessageSquare size={19}/><span><strong>SMS notifications</strong><small>{config?.sms_configured ? 'Configured' : 'Not configured by administrator'}</small></span>
            <input type="checkbox" checked={preferences.sms_enabled} disabled={!config?.sms_configured} onChange={event => updatePreference('sms_enabled', event.target.checked)}/>
          </label>
          <div className="notification-channel">
            <Smartphone size={19}/><span><strong>Browser push</strong><small>{config?.push_configured ? 'Requires browser permission' : 'Not configured by administrator'}</small></span>
            <button type="button" className="secondary-button" disabled={busy === 'push' || !config?.push_configured} onClick={togglePush}>
              {busy === 'push' ? 'Updating…' : preferences.push_enabled ? 'Disable' : 'Enable'}
            </button>
          </div>
        </div>
        <label className="notification-phone"><Mail size={16}/> Email address
          <input type="email" autoComplete="email" required maxLength="255" value={preferences.email || ''} onChange={event => updatePreference('email', event.target.value)}/>
        </label>
        <label className="notification-phone"><Phone size={16}/> Phone number for SMS
          <input type="tel" autoComplete="tel" required minLength="8" maxLength="30" value={preferences.phone_number || ''} onChange={event => updatePreference('phone_number', event.target.value)} placeholder="Phone number with country code"/>
        </label>
        <div className="notification-preference-actions"><button type="submit" className="primary-button" disabled={busy === 'preferences'}>{busy === 'preferences' ? 'Saving…' : 'Save preferences'}</button></div>
      </form>
    </section>

    <section className="content-card glass-panel notification-history">
      <div className="section-title-row">
        <div><h2>Recent notifications</h2><p>{unreadCount} unread · event history for your account</p></div>
        <button type="button" className="secondary-button" disabled={!unreadCount || busy === 'read-all'} onClick={markAllRead}><CheckCheck size={16}/> Mark all read</button>
      </div>
      <div className="notification-list">
        {items.map(notification => <article key={notification.id} className={`notification-item ${notification.read_at ? 'read' : 'unread'}`}>
          <div className="notification-item-icon"><Bell size={17}/></div>
          <div className="notification-item-content">
            <div className="notification-item-heading"><strong>{notification.title}</strong><span>{notification.category.replaceAll('_', ' ')}</span></div>
            <p>{notification.message}</p>
            <small>{formatDate(notification.created_at)}</small>
            {Object.keys(notification.delivery_results || {}).some(channel => channel !== 'in_app') &&
              <small className="notification-delivery-status">Optional delivery: {Object.entries(notification.delivery_results)
                .filter(([channel]) => channel !== 'in_app')
                .map(([channel, result]) => `${channel} ${result}`)
                .join(' · ')}</small>}
          </div>
          {!notification.read_at && <button type="button" className="notification-mark-read" aria-label="Mark as read" onClick={() => markRead(notification)}><Check size={16}/></button>}
        </article>)}
        {!items.length && <div className="notification-list-empty">No notifications yet. New maintenance, assignment, delivery, status, and route alerts will appear here.</div>}
      </div>
    </section>
  </div>
}
