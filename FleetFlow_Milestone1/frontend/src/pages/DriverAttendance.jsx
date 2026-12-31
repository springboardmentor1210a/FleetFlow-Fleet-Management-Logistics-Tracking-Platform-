import { useCallback, useEffect, useState } from 'react'
import { CalendarDays, Check, Clock3, LogIn, LogOut } from 'lucide-react'
import api from '../api'
import Topbar from '../components/Topbar'
import { useAuth } from '../context/AuthContext'
import './role-access.css'

const localDate = () => {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
}
const formatTime = value => value ? new Date(value).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '—'

export default function DriverAttendance() {
  const { user } = useAuth()
  const [attendanceDate, setAttendanceDate] = useState(localDate)
  const [record, setRecord] = useState(null)
  const [checkInStatus, setCheckInStatus] = useState('Present')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const isCurrentDate = attendanceDate === localDate()

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const { data } = await api.get('/attendance/me', { params: { attendance_date: attendanceDate } })
      setRecord(data)
    } catch (requestError) {
      setError(requestError.response?.data?.detail || 'Unable to load attendance.')
    } finally {
      setLoading(false)
    }
  }, [attendanceDate])

  useEffect(() => { load() }, [load])

  async function checkIn() {
    setLoading(true)
    setError('')
    setMessage('')
    try {
      const { data } = await api.post('/attendance/me/check-in', {
        attendance_date: attendanceDate,
        status: checkInStatus,
      })
      setRecord(data)
      setMessage('Your check-in has been recorded.')
    } catch (requestError) {
      setError(requestError.response?.data?.detail || 'Unable to check in.')
    } finally {
      setLoading(false)
    }
  }

  async function checkOut() {
    setLoading(true)
    setError('')
    setMessage('')
    try {
      const { data } = await api.post('/attendance/me/check-out', null, { params: { attendance_date: attendanceDate } })
      setRecord(data)
      setMessage('Your check-out has been recorded.')
    } catch (requestError) {
      setError(requestError.response?.data?.detail || 'Unable to check out.')
    } finally {
      setLoading(false)
    }
  }

  const checkedIn = ['Present', 'Late'].includes(record?.status) && record?.checked_in_at
  const checkedOut = Boolean(record?.checked_out_at)

  return <div className="page-content driver-portal-page">
    <Topbar title="My Attendance" subtitle="Record your shift check-in and check-out."/>
    <section className="content-card glass-panel driver-attendance-card">
      <div className="driver-attendance-heading">
        <div><span className="driver-attendance-icon"><Clock3 size={21}/></span><div><h2>Shift attendance</h2><p>{user?.full_name} · Driver</p></div></div>
        <label><CalendarDays size={16}/><span>Work date</span><input type="date" value={attendanceDate} onChange={event => { setMessage(''); setAttendanceDate(event.target.value) }}/></label>
      </div>
      {error && <div className="notice error" role="alert">{error}</div>}
      {message && <div className="notice success" role="status">{message}</div>}
      <div className="driver-attendance-status-row">
        <span>Attendance status</span><strong className={`driver-attendance-badge ${record?.status?.toLowerCase().replaceAll(' ', '-') || ''}`}>{loading && !record ? 'Loading…' : record?.status || 'Not marked'}</strong>
      </div>
      <div className="driver-attendance-times">
        <article><span><LogIn size={15}/> Check-in time</span><strong>{formatTime(record?.checked_in_at)}</strong></article>
        <article><span><LogOut size={15}/> Check-out time</span><strong>{formatTime(record?.checked_out_at)}</strong></article>
      </div>
      {isCurrentDate && !checkedIn && <div className="driver-checkin-controls">
        <label>Shift status<select value={checkInStatus} onChange={event => setCheckInStatus(event.target.value)}><option>Present</option><option>Late</option></select></label>
        <button type="button" className="primary-button" disabled={loading} onClick={checkIn}><LogIn size={16}/>{loading ? 'Saving…' : 'Check in'}</button>
      </div>}
      {isCurrentDate && checkedIn && !checkedOut && <button type="button" className="primary-button driver-checkout-button" disabled={loading} onClick={checkOut}><Check size={16}/>{loading ? 'Saving…' : 'Check out'}</button>}
      {checkedOut && <p className="driver-attendance-complete">Your shift attendance is complete for this date.</p>}
      {!isCurrentDate && <p className="driver-attendance-readonly">Past and future dates are view-only. You can check in and out only for today.</p>}
      {record?.note && <p className="driver-attendance-note"><strong>Manager note:</strong> {record.note}</p>}
    </section>
  </div>
}
