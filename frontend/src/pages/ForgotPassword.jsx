import { useState } from 'react'
import { Link } from 'react-router-dom'
import './ForgotPassword.css'

function ForgotPassword() {
  const [email, setEmail] = useState('')
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  const handleSubmit = async (e) => {
    e.preventDefault()

    setMessage('')
    setError('')
    setLoading(true)

    try {
      const response = await fetch(
        'https://fleetflow-fleet-management-logistics.onrender.com/auth/forgot-password',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ email }),
        }
      )

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.detail || 'Unable to process request.')
      }

      setMessage(
        'If an account exists with this email, a reset link has been generated. Check the FleetFlow backend terminal.'
      )

    } catch (err) {
      setError(err.message || 'Something went wrong.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="forgot-page">
      <div className="forgot-card">

        <div className="forgot-icon">🔐</div>

        <h2>Forgot Password?</h2>

        <p className="forgot-description">
          Enter your registered email address to generate a password reset link.
        </p>

        <form onSubmit={handleSubmit}>

          <label>Email Address</label>

          <input
            type="email"
            placeholder="Enter your registered email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />

          {message && (
            <div className="forgot-success">
              {message}
            </div>
          )}

          {error && (
            <div className="forgot-error">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
          >
            {loading ? 'Generating Link...' : 'Generate Reset Link'}
          </button>

        </form>

        <div className="forgot-footer">
          <Link to="/login">← Back to Login</Link>
        </div>

      </div>
    </div>
  )
}

export default ForgotPassword