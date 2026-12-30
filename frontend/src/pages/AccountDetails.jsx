import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import './AccountDetails.css'

function AccountDetails() {
  const navigate = useNavigate()
  const token = localStorage.getItem('access_token')

  const [account, setAccount] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const [showPasswordForm, setShowPasswordForm] = useState(false)
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')

  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState('')
  const [passwordError, setPasswordError] = useState('')

  useEffect(() => {
    const fetchAccount = async () => {
      try {
        const response = await fetch(
          'https://fleetflow-fleet-management-logistics.onrender.com/auth/me',
          {
            headers: {
              Authorization: `Bearer ${token}`,
            },
          }
        )

        if (!response.ok) {
          throw new Error('Unable to load account details.')
        }

        const data = await response.json()
        setAccount(data)

      } catch (err) {
        setError(err.message)
      } finally {
        setLoading(false)
      }
    }

    fetchAccount()
  }, [token])

  const handlePasswordChange = async (event) => {
    event.preventDefault()

    setMessage('')
    setPasswordError('')

    if (newPassword.length < 8) {
      setPasswordError('New password must contain at least 8 characters.')
      return
    }

    if (newPassword !== confirmPassword) {
      setPasswordError('New password and confirm password do not match.')
      return
    }

    setSaving(true)

    try {
      const response = await fetch(
        'https://fleetflow-fleet-management-logistics.onrender.com/auth/change-password',
        {
          method: 'PATCH',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            current_password: currentPassword,
            new_password: newPassword,
          }),
        }
      )

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.detail || 'Unable to change password.')
      }

      setMessage('Password changed successfully.')
      setCurrentPassword('')
      setNewPassword('')
      setConfirmPassword('')
      setShowPasswordForm(false)

    } catch (err) {
      setPasswordError(err.message)
    } finally {
      setSaving(false)
    }
  }

  if (loading) {
    return <div className="account-page">Loading account details...</div>
  }

  if (!account) {
    return <div className="account-page">{error || 'Account unavailable.'}</div>
  }

  return (
    <div className="account-page">

      <div className="account-page-header">
        <div>
          <h2>Account Details</h2>
          <p>Manage your account information and security settings.</p>
        </div>

        <button
          className="account-back-button"
          onClick={() => navigate('/')}
        >
          ← Dashboard
        </button>
      </div>

      {message && (
        <div className="account-success">{message}</div>
      )}

      {error && (
        <div className="account-error">{error}</div>
      )}

      <div className="account-card">

        <div className="account-card-heading">
          <h3>Account Information</h3>
          <span className="account-status">
            {account.is_active ? 'Active Account' : 'Inactive Account'}
          </span>
        </div>

        <div className="account-info-grid">

          <div className="account-info-item">
            <label>User ID</label>
            <strong>{account.id}</strong>
          </div>

          <div className="account-info-item">
            <label>Username</label>
            <strong>{account.username || '-'}</strong>
          </div>

          <div className="account-info-item">
            <label>Email Address</label>
            <strong>{account.email}</strong>
          </div>

          <div className="account-info-item">
            <label>Account Role</label>
            <strong>{account.role}</strong>
          </div>

          <div className="account-info-item">
            <label>Account Status</label>
            <strong>{account.is_active ? 'Active' : 'Inactive'}</strong>
          </div>

        </div>

      </div>

      <div className="account-card">

        <div className="account-card-heading">
          <div>
            <h3>Security Settings</h3>
            <p>Keep your FleetFlow account secure.</p>
          </div>

          <span className="security-icon">🔒</span>
        </div>

        <div className="password-section">
          <div>
            <strong>Password</strong>
            <p>Change your current account password.</p>
          </div>

          {!showPasswordForm && (
            <button
              className="change-password-button"
              onClick={() => {
                setMessage('')
                setPasswordError('')
                setShowPasswordForm(true)
              }}
            >
              Change Password
            </button>
          )}
        </div>

        {passwordError && (
          <div className="account-error">{passwordError}</div>
        )}

        {showPasswordForm && (
          <form
            className="password-form"
            onSubmit={handlePasswordChange}
          >

            <div className="account-field">
              <label>Current Password</label>
              <input
                type="password"
                value={currentPassword}
                onChange={e => setCurrentPassword(e.target.value)}
                required
                autoComplete="current-password"
              />
            </div>

            <div className="account-field">
              <label>New Password</label>
              <input
                type="password"
                value={newPassword}
                onChange={e => setNewPassword(e.target.value)}
                minLength={8}
                required
                autoComplete="new-password"
              />
            </div>

            <div className="account-field">
              <label>Confirm New Password</label>
              <input
                type="password"
                value={confirmPassword}
                onChange={e => setConfirmPassword(e.target.value)}
                minLength={8}
                required
                autoComplete="new-password"
              />
            </div>

            <div className="password-form-actions">

              <button
                type="button"
                className="account-cancel-button"
                onClick={() => {
                  setShowPasswordForm(false)
                  setCurrentPassword('')
                  setNewPassword('')
                  setConfirmPassword('')
                  setPasswordError('')
                }}
              >
                Cancel
              </button>

              <button
                type="submit"
                className="account-save-button"
                disabled={saving}
              >
                {saving ? 'Updating...' : 'Update Password'}
              </button>

            </div>

          </form>
        )}

      </div>

    </div>
  )
}

export default AccountDetails