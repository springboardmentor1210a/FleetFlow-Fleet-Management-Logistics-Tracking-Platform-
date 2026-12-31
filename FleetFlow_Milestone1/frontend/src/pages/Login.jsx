import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Eye, EyeOff, LockKeyhole, UserRound, MapPin, Users, Package, LogIn, ArrowLeft } from 'lucide-react'
import TruckMark from '../components/TruckMark'
import { useAuth } from '../context/AuthContext'
import { roleHome, rolePortals } from '../auth/roles'
import './role-access.css'

export default function Login() {
  const { roleSlug } = useParams()
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [show, setShow] = useState(false)
  const [changeRequired, setChangeRequired] = useState(false)
  const [remember, setRemember] = useState(true)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const { login } = useAuth()
  const navigate = useNavigate()
  const portal = rolePortals.find(item => item.slug === roleSlug)

  useEffect(() => {
    if (roleSlug && !portal) navigate('/login', { replace: true })
  }, [navigate, portal, roleSlug])

  useEffect(() => {
    setChangeRequired(false)
    setError('')
    setPassword('')
  }, [roleSlug])

  async function submit(e) {
    e.preventDefault(); setError(''); setBusy(true)
    try {
      const fields = new FormData(e.currentTarget)
      if (changeRequired && fields.get('new_password') !== fields.get('confirm')) {
        setError('New passwords do not match.')
        return
      }
      const signedInUser = await login(username.trim(), password, remember, portal?.role,
        changeRequired ? fields.get('new_password') : undefined)
      navigate(roleHome[signedInUser.role] || '/dashboard')
    }
    catch (err) {
      const detail = err.response?.data?.detail
      if (detail === 'Initial password change required') {
        setChangeRequired(true)
        setError('Choose a new password to complete your first sign-in.')
      } else if (err.response?.status === 404) setError('Sign-in endpoint not found. Check the API URL.')
      else if (typeof detail === 'string') setError(detail)
      else if (err.response?.status === 422) setError('Check your username and password format.')
      else setError('The sign-in service is unavailable. Please try again.')
    }
    finally { setBusy(false) }
  }

  if (!portal) return <div className="login-screen">
    <div className="login-stars" />
    <div className="login-shell glass-panel">
      <section className="login-brand-pane">
        <div className="login-brand-logo"><TruckMark /></div>
        <h2>Fleet Management &<br/>Logistics Tracking Platform</h2>
        <div className="login-feature-row">
          <div><span><MapPin/></span><b>Track<br/>Vehicles</b></div>
          <i/>
          <div><span><Users/></span><b>Manage<br/>Drivers</b></div>
          <i/>
          <div><span><Package/></span><b>Optimize<br/>Operations</b></div>
        </div>
        <div className="login-truck-scene"><div className="sunset-glow"/><div className="highway"/><div className="hero-truck"><div className="trailer"/><div className="cab"/><i/><i/></div><div className="distant-truck"/></div>
      </section>
      <section className="login-form-pane">
        <div className="role-portal-card glass-panel">
          <h1>Choose your <span>workspace</span></h1>
          <p className="login-subtitle">Sign in to the FleetFlow portal for your role.</p>
          <div className="role-portal-grid">
            {rolePortals.map(({ slug, title, description, Icon }) => (
              <Link className="role-portal-option" key={slug} to={`/login/${slug}`}>
                <span className="role-portal-icon"><Icon size={21}/></span>
                <strong>{title}</strong>
                <small>{description}</small>
              </Link>
            ))}
          </div>
          <div className="role-portal-note">Your account must be assigned the selected role. Access is checked by the server.</div>
        </div>
      </section>
    </div>
  </div>

  return <div className="login-screen">
    <div className="login-stars" />
    <div className="login-shell glass-panel">
      <section className="login-brand-pane">
        <div className="login-brand-logo"><TruckMark /></div>
        <h2>Fleet Management &<br/>Logistics Tracking Platform</h2>
        <div className="login-feature-row">
          <div><span><MapPin/></span><b>Track<br/>Vehicles</b></div>
          <i/>
          <div><span><Users/></span><b>Manage<br/>Drivers</b></div>
          <i/>
          <div><span><Package/></span><b>Optimize<br/>Operations</b></div>
        </div>
        <div className="login-truck-scene"><div className="sunset-glow"/><div className="highway"/><div className="hero-truck"><div className="trailer"/><div className="cab"/><i/><i/></div><div className="distant-truck"/></div>
      </section>
      <section className="login-form-pane">
        <div className="login-form-card glass-panel">
          <Link className="login-back-link" to="/login"><ArrowLeft size={15}/> Change role</Link>
          <h1>{portal.title} <span>Login</span></h1>
          <p className="login-subtitle">Sign in to your {portal.title} workspace</p>
          <form onSubmit={submit}>
            <label className="field-label">Username</label>
            <div className="input-wrap"><UserRound/><input autoComplete="username" value={username} onChange={e=>setUsername(e.target.value)} placeholder="Enter your username" required minLength={2}/></div>
            <label className="field-label">Password</label>
            <div className="input-wrap"><LockKeyhole/><input autoComplete="current-password" type={show ? 'text' : 'password'} value={password} onChange={e=>setPassword(e.target.value)} placeholder="Enter your password" required/><button type="button" className="eye-button" onClick={()=>setShow(!show)} aria-label="Toggle password visibility">{show?<EyeOff/>:<Eye/>}</button></div>
            {changeRequired && <>
              <label className="field-label" htmlFor="replacement">New password</label>
              <div className="input-wrap"><LockKeyhole/><input id="replacement" type="password" name="new_password" required minLength={8} maxLength={72} autoComplete="new-password"/></div>
              <label className="field-label" htmlFor="repeat">Confirm new password</label>
              <div className="input-wrap"><LockKeyhole/><input id="repeat" type="password" name="confirm" required minLength={8} maxLength={72} autoComplete="new-password"/></div>
            </>}
            <div className="form-options"><label className="remember"><input type="checkbox" checked={remember} onChange={e=>setRemember(e.target.checked)}/> Remember me</label><button type="button" className="text-link" onClick={()=>setError('Please contact your system administrator to reset your password.')}>Forgot Password?</button></div>
            {error && <div className="form-error" role="alert">{error}</div>}
            <button className="primary-button login-submit" disabled={busy}><LogIn size={21}/>{busy?'Signing in...':changeRequired?'Change password and sign in':'Login'}</button>
          </form>
          {portal.role === 'Dispatcher' && <Link className="account-request-link" to="/register/dispatcher"><UserRound size={16}/> Request Registration</Link>}
          {portal.role === 'Driver' && <Link className="account-request-link" to="/register/driver"><UserRound size={16}/> Register as a driver</Link>}
          {portal.role === 'Fleet Manager' && <Link className="account-request-link" to="/register"><UserRound size={16}/> Request a Fleet Manager account</Link>}
          {portal.role === 'Driver' && (
            <div className="demo-hint">New drivers need fleet manager approval before signing in.</div>
          )}
        </div>
      </section>
    </div>
  </div>
}
