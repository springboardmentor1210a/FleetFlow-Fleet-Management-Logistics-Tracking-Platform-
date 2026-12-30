import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import './Login.css'

function Login() {
  const navigate = useNavigate()

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  const handleLogin = async (e) => {
    e.preventDefault()
    setError('')
    setLoading(true)

    try {
      const formData = new URLSearchParams()
      formData.append('username', email)
      formData.append('password', password)

      const response = await fetch(
        'https://fleetflow-fleet-management-logistics.onrender.com/auth/login',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded',
          },
          body: formData,
        }
      )

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.detail || 'Invalid email or password')
      }

      localStorage.setItem('access_token', data.access_token)
      navigate('/')
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="login-page">

      <div className="login-left">
        <div className="login-brand">
          🚚 <span>FleetFlow</span>
        </div>

        <div className="login-message">
          <h1>Manage Your Fleet.<br />Move Forward.</h1>
          <p>
            Smart fleet management and logistics tracking
            for efficient transportation operations.
          </p>
        </div>

        <div className="login-bottom">
          FleetFlow Management Platform © 2026
        </div>
      </div>

      <div className="login-right">
        <div className="login-card">

          <div className="login-icon">🚛</div>

          <h2>Welcome Back!</h2>
          <p className="login-subtitle">
            Sign in to continue to your account.
          </p>

          <form onSubmit={handleLogin}>

            <label>Email Address</label>
            <input
              type="email"
              placeholder="Enter your registered email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />

            <label>Password</label>

            <div className="password-field">
              <input
                type={showPassword ? 'text' : 'password'}
                placeholder="Enter your password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />

              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="show-password"
              >
                {showPassword ? 'Hide' : 'Show'}
              </button>
            </div>

            <div className="forgot-password-link">
              <button
                type="button"
                onClick={() => navigate('/forgot-password')}
              >
                Forgot Password?
              </button>
            </div>

            {error && <div className="login-error">{error}</div>}

            <button
              type="submit"
              className="login-button"
              disabled={loading}
            >
              {loading ? 'Signing In...' : 'Sign In →'}
            </button>

          </form>

          <div className="login-footer">
            Secure access for FleetFlow users
          </div>

        </div>
      </div>

    </div>
  )
}

export default Login