import { useEffect, useState } from 'react'
import { ArrowLeft, LockKeyhole, Mail, Phone, UserRound } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import api from '../api'
import TruckMark from '../components/TruckMark'
import { useAuth } from '../context/AuthContext'
import { roleHome } from '../auth/roles'
import './role-access.css'

function readSavedRegistration(storageKey) {
  try {
    const saved = sessionStorage.getItem(storageKey)
    return saved ? JSON.parse(saved) : null
  } catch {
    sessionStorage.removeItem(storageKey)
    return null
  }
}

export default function Register({ driver = false, dispatcher = false }) {
  const storageKey = dispatcher ? 'fleetflow_dispatcher_registration' : driver ? 'fleetflow_driver_registration' : 'fleetflow_registration'
  const reviewer = driver || dispatcher ? 'fleet manager' : 'administrator'
  const pending = `Your request is pending ${reviewer} approval. This page will sign you in once approved.`
  const [form, setForm] = useState({ username: '', full_name: '', email: '', phone_number: '', password: '', confirm_password: '' })
  const [request, setRequest] = useState(() => dispatcher ? null : readSavedRegistration(storageKey))
  const [message, setMessage] = useState('')
  const [decision, setDecision] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const { loginWithToken } = useAuth()
  const navigate = useNavigate()

  useEffect(() => {
    if (!request) return undefined
    let cancelled = false
    let timer

    async function checkStatus() {
      try {
        const { data } = await api.get(`/auth/register/${request.registration_id}/status`, {
          headers: { 'X-Registration-Token': request.registration_token },
        })
        if (cancelled) return
        if (data.status === 'Approved' && data.access_token && data.user) {
          sessionStorage.removeItem(storageKey)
          loginWithToken(data.access_token, data.user)
          navigate(roleHome[data.user.role] || '/dashboard', { replace: true })
          return
        }
        if (data.status === 'Approved') {
          sessionStorage.removeItem(storageKey)
          setRequest(null)
          setDecision('approved-unavailable')
          return
        }
        if (data.status === 'Rejected') {
          sessionStorage.removeItem(storageKey)
          setRequest(null)
          setDecision('rejected')
          setMessage(data.review_note || '')
          return
        }
        setMessage(pending)
      } catch (requestError) {
        if (cancelled) return
        if (requestError.response && requestError.response.status < 500) {
          sessionStorage.removeItem(storageKey)
          setRequest(null)
          setError(requestError.response.data?.detail || 'Unable to verify this registration request.')
          return
        }
        setMessage('Could not check approval right now. Retrying automatically…')
      }
      timer = window.setTimeout(checkStatus, 4000)
    }

    checkStatus()
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [loginWithToken, navigate, request, pending, storageKey])

  function setField(name, value) {
    setForm(previous => ({ ...previous, [name]: value }))
  }

  async function submit(event) {
    event.preventDefault()
    setError('')
    setDecision('')
    if (form.password !== form.confirm_password) {
      setError('Passwords do not match.')
      return
    }
    setBusy(true)
    try {
      if (dispatcher) {
        const { data } = await api.post('/auth/register/dispatcher', form)
        setForm({ username: '', full_name: '', email: '', phone_number: '', password: '', confirm_password: '' })
        setMessage(data.message)
        return
      }
      const { data } = await api.post(driver ? '/auth/register/driver' : '/auth/register', {
        ...(driver && {
          license_number: form.license_number.trim(),
          license_category: form.license_category.trim(),
          license_expiry: form.license_expiry,
        }),
        username: form.username.trim(),
        full_name: form.full_name.trim(),
        email: form.email.trim(),
        phone_number: form.phone_number.trim(),
        password: form.password,
      })
      const nextRequest = {
        registration_id: data.registration_id,
        registration_token: data.registration_token,
      }
      sessionStorage.setItem(storageKey, JSON.stringify(nextRequest))
      setRequest(nextRequest)
      setForm({ username: '', full_name: '', email: '', phone_number: '', password: '', confirm_password: '' })
      setMessage(pending)
    } catch (requestError) {
      const detail = requestError.response?.data?.detail
      setError(Array.isArray(detail) ? detail.map(item => item.msg).join(' ') : detail || 'Unable to submit your registration request.')
    } finally {
      setBusy(false)
    }
  }

  function startAgain() {
    setDecision('')
    setMessage('')
    setError('')
  }

  return <div className="login-screen">
    <div className="login-stars" />
    <div className="login-shell glass-panel">
      <section className="login-brand-pane">
        <div className="login-brand-logo"><TruckMark /></div>
        <h2>Fleet Management &amp;<br/>Logistics Tracking Platform</h2>
        <div className="login-truck-scene"><div className="sunset-glow"/><div className="highway"/><div className="hero-truck"><div className="trailer"/><div className="cab"/><i/><i/></div><div className="distant-truck"/></div>
      </section>
      <section className="login-form-pane">
        <div className="login-form-card register-form-card glass-panel">
          <Link className="login-back-link" to={dispatcher ? '/login/dispatcher' : driver ? '/login/driver' : '/login/fleet-manager'}><ArrowLeft size={15}/> {dispatcher ? 'Dispatcher' : driver ? 'Driver' : 'Fleet Manager'} login</Link>
          <h1>Request <span>access</span></h1>
          <p className="login-subtitle">Request a {dispatcher ? 'Dispatcher' : driver ? 'Driver' : 'Fleet Manager'} account. Your {reviewer} must approve it before you can sign in.</p>
          {dispatcher && message ? <div className="form-success" role="status">
            <strong>{message}</strong>
            <p><Link className="account-request-link" to="/login/dispatcher">Return to dispatcher login</Link></p>
          </div> : request ? <div className="form-success" role="status">
            <strong>Registration submitted</strong>
            <p>{message || 'Waiting for approval…'}</p>
          </div> : decision ? <div className="form-success" role="status">
            <strong>{decision === 'rejected' ? 'Request not approved' : 'Approval complete'}</strong>
            <p>{decision === 'rejected'
              ? message || 'Your request was not approved. Contact your reviewer if you need more information.'
              : 'Your account was approved but is currently inactive. Please contact your reviewer.'}</p>
            {decision === 'rejected' && <button type="button" className="text-link" onClick={startAgain}>Submit another request</button>}
          </div> : <form onSubmit={submit}>
            <label className="field-label">Full name</label>
            <div className="input-wrap"><UserRound/><input autoComplete="name" value={form.full_name} onChange={event => setField('full_name', event.target.value)} placeholder="Enter your full name" required minLength={2} maxLength={120}/></div>
            <label className="field-label">Username</label>
            <div className="input-wrap"><UserRound/><input autoComplete="username" value={form.username} onChange={event => setField('username', event.target.value)} placeholder="Choose a username" required minLength={2} maxLength={50}/></div>
            <label className="field-label">Email</label>
            <div className="input-wrap"><Mail/><input type="email" autoComplete="email" value={form.email} onChange={event => setField('email', event.target.value)} placeholder="Enter your email" required maxLength={255}/></div>
            <label className="field-label">Phone number</label>
            <div className="input-wrap"><Phone/><input type="tel" autoComplete="tel" value={form.phone_number} onChange={event => setField('phone_number', event.target.value)} placeholder="Phone number with country code" required minLength={8} maxLength={30}/></div>
            {driver && [
              ['license_number', 'Driving license number', 'As printed on your license'],
              ['license_category', 'License category', 'e.g. LMV or HMV'],
              ['license_expiry', 'License expiry date', ''],
            ].map(([name, label, placeholder]) => <div key={name}>
              <label className="field-label" htmlFor={name}>{label}</label>
              <div className="input-wrap"><UserRound/><input id={name} type={placeholder ? 'text' : 'date'}
                value={form[name] || ''} onChange={event => setField(name, event.target.value)}
                placeholder={placeholder} required maxLength={50}/></div>
            </div>)}
            <label className="field-label">Password</label>
            <div className="input-wrap"><LockKeyhole/><input type="password" autoComplete="new-password" value={form.password} onChange={event => setField('password', event.target.value)} placeholder="At least 8 characters" required minLength={8} maxLength={72}/></div>
            <label className="field-label">Confirm password</label>
            <div className="input-wrap"><LockKeyhole/><input type="password" autoComplete="new-password" value={form.confirm_password} onChange={event => setField('confirm_password', event.target.value)} placeholder="Re-enter your password" required minLength={8} maxLength={72}/></div>
            {error && <div className="form-error" role="alert">{error}</div>}
            <button className="primary-button login-submit register-submit" disabled={busy}>{busy ? 'Submitting…' : 'Submit registration request'}</button>
          </form>}
          {!dispatcher && !request && !decision && <div className="demo-hint">No account is created until an Administrator approves your request.</div>}
        </div>
      </section>
    </div>
  </div>
}
