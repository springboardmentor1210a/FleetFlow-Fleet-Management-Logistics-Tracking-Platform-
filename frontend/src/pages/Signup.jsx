import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import './Signup.css'

const API_URL = 'https://fleetflow-fleet-management-logistics.onrender.com'

function Signup() {
  const navigate = useNavigate()

  const [form, setForm] = useState({
    full_name: '',
    email: '',
    password: '',
    confirm_password: '',
    role: 'Driver',
  })

  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  const handleChange = (event) => {
    const { name, value } = event.target

    setForm((previous) => ({
      ...previous,
      [name]: value,
    }))

    setError('')
  }

  const getErrorMessage = (detail) => {
    if (typeof detail === 'string') return detail

    if (Array.isArray(detail)) {
      return detail
        .map((item) => item.msg || 'Please check your entered details.')
        .join(' ')
    }

    return 'Unable to create your account. Please try again.'
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    setError('')
    setSuccess('')

    if (form.full_name.trim().length < 2) {
      setError('Please enter your full name.')
      return
    }

    if (form.password.length < 8) {
      setError('Password must contain at least 8 characters.')
      return
    }

    if (form.password !== form.confirm_password) {
      setError('Passwords do not match.')
      return
    }

    setLoading(true)

    try {
      const response = await fetch(`${API_URL}/auth/register`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          full_name: form.full_name.trim(),
          email: form.email.trim().toLowerCase(),
          password: form.password,
          role: form.role,
        }),
      })

      const data = await response.json().catch(() => ({}))

      if (!response.ok) {
        throw new Error(
          getErrorMessage(data.detail || data.message)
        )
      }

      setSuccess(
        `Your ${form.role} account has been created successfully.`
      )

      setTimeout(() => {
        navigate('/login', {
          state: {
            registrationSuccess: true,
            registeredEmail: form.email.trim().toLowerCase(),
          },
        })
      }, 1200)
    } catch (err) {
      setError(err.message || 'Something went wrong. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <main className="signup-page">
      <section className="signup-visual">
        <div className="signup-visual-overlay">
          <button
            type="button"
            className="signup-brand"
            onClick={() => navigate('/')}
          >
            <span className="signup-brand-icon">🚚</span>
            <span>FleetFlow</span>
          </button>

          <div className="signup-visual-content">
            <span className="signup-eyebrow">
              YOUR JOURNEY STARTS HERE
            </span>

            <h1>
              Smarter logistics.
              <br />
              <span>Better journeys.</span>
            </h1>

            <p>
              Join FleetFlow and experience a smarter way to manage
              fleet operations, coordinate drivers and track shipments.
            </p>

            <div className="signup-feature-list">
              <div>
                <span>✓</span>
                Vehicle and driver management
              </div>
              <div>
                <span>✓</span>
                Shipment and trip tracking
              </div>
              <div>
                <span>✓</span>
                Smarter fleet operations
              </div>
            </div>
          </div>

          <div className="signup-visual-footer">
            FleetFlow — Fleet Management & Logistics Platform
          </div>
        </div>
      </section>

      <section className="signup-form-section">
        <div className="signup-form-container">
          <button
            type="button"
            className="signup-back-button"
            onClick={() => navigate('/')}
          >
            ← Back to Home
          </button>

          <div className="signup-heading">
            <span className="signup-heading-tag">CREATE YOUR ACCOUNT</span>
            <h2>Get started with FleetFlow</h2>
            <p>
              Enter your details below to create your account.
            </p>
          </div>

          <form className="signup-form" onSubmit={handleSubmit}>
            <div className="signup-field">
              <label htmlFor="full_name">Full Name</label>
              <input
                id="full_name"
                name="full_name"
                type="text"
                placeholder="Enter your full name"
                value={form.full_name}
                onChange={handleChange}
                autoComplete="name"
                minLength={2}
                required
              />
            </div>

            <div className="signup-field">
              <label htmlFor="role">Select Your Role</label>
              <select
                id="role"
                name="role"
                value={form.role}
                onChange={handleChange}
                required
              >
                <option value="Driver">Driver</option>
                <option value="Fleet Manager">Fleet Manager</option>
                <option value="Dispatcher">Dispatcher</option>
              </select>
            </div>

            <div className="signup-field">
              <label htmlFor="email">Email Address</label>
              <input
                id="email"
                name="email"
                type="email"
                placeholder="Enter your email address"
                value={form.email}
                onChange={handleChange}
                autoComplete="email"
                required
              />
            </div>

            <div className="signup-field">
              <label htmlFor="password">Password</label>
              <input
                id="password"
                name="password"
                type="password"
                placeholder="Create a password (minimum 8 characters)"
                value={form.password}
                onChange={handleChange}
                autoComplete="new-password"
                minLength={8}
                required
              />
              <small>Password must contain at least 8 characters.</small>
            </div>

            <div className="signup-field">
              <label htmlFor="confirm_password">Confirm Password</label>
              <input
                id="confirm_password"
                name="confirm_password"
                type="password"
                placeholder="Enter your password again"
                value={form.confirm_password}
                onChange={handleChange}
                autoComplete="new-password"
                required
              />
            </div>

            {error && (
              <div className="signup-message signup-error" role="alert">
                {error}
              </div>
            )}

            {success && (
              <div className="signup-message signup-success" role="status">
                {success}
              </div>
            )}

            <button
              type="submit"
              className="signup-submit-button"
              disabled={loading}
            >
              {loading ? 'Creating Account...' : 'Create Account'}
              {!loading && <span>→</span>}
            </button>
          </form>

          <div className="signup-login-link">
            Already have an account?{' '}
            <button type="button" onClick={() => navigate('/login')}>
              Log In
            </button>
          </div>
        </div>
      </section>
    </main>
  )
}

export default Signup