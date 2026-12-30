import { useState } from 'react'
import { Link, useSearchParams, useNavigate } from 'react-router-dom'
import './ResetPassword.css'

function ResetPassword() {
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()

  const token = searchParams.get('token')

  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  const handleSubmit = async (e) => {
    e.preventDefault()

    setMessage('')
    setError('')

    if (!token) {
      setError('Invalid or missing password reset link.')
      return
    }

    if (newPassword.length < 8) {
      setError('Password must contain at least 8 characters.')
      return
    }

    if (newPassword !== confirmPassword) {
      setError('Passwords do not match.')
      return
    }

    setLoading(true)

    try {
      const response = await fetch(
        'https://fleetflow-fleet-management-logistics.onrender.com/auth/reset-password',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            token,
            new_password: newPassword,
          }),
        }
      )

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.detail || 'Unable to reset password.')
      }

      setMessage(data.message || 'Password reset successfully.')

      setTimeout(() => {
        navigate('/login')
      }, 2000)

    } catch (err) {
      setError(err.message || 'Something went wrong.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="reset-page">
      <div className="reset-card">

        <div className="reset-icon">🔑</div>

        <h2>Reset Password</h2>

        <p className="reset-description">
          Enter your new password below.
        </p>

        <form onSubmit={handleSubmit}>

          <label>New Password</label>

          <input
            type="password"
            placeholder="Enter new password"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            minLength={8}
            required
          />

          <label>Confirm New Password</label>

          <input
            type="password"
            placeholder="Confirm new password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            minLength={8}
            required
          />

          {message && (
            <div className="reset-success">
              {message}
            </div>
          )}

          {error && (
            <div className="reset-error">
              {error}
            </div>
          )}

          <button type="submit" disabled={loading}>
            {loading ? 'Updating Password...' : 'Reset Password'}
          </button>

        </form>

        <div className="reset-footer">
          <Link to="/login">← Back to Login</Link>
        </div>

      </div>
    </div>
  )
}

export default ResetPassword