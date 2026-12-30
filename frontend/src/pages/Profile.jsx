import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import './Profile.css'

function Profile() {
  const navigate = useNavigate()
  const token = localStorage.getItem('access_token')

  const [profile, setProfile] = useState(null)
  const [formData, setFormData] = useState({
    full_name: '',
    username: '',
    email: '',
  })

  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [editing, setEditing] = useState(false)

  useEffect(() => {
    const fetchProfile = async () => {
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
          throw new Error('Unable to load profile.')
        }

        const data = await response.json()

        setProfile(data)
        setFormData({
          full_name: data.full_name || '',
          username: data.username || '',
          email: data.email || '',
        })
      } catch (err) {
        setError(err.message)
      } finally {
        setLoading(false)
      }
    }

    fetchProfile()
  }, [token])

  const handleChange = (e) => {
    setFormData({
      ...formData,
      [e.target.name]: e.target.value,
    })
  }

  const handleSave = async (e) => {
    e.preventDefault()

    setSaving(true)
    setMessage('')
    setError('')

    try {
      const response = await fetch(
        'https://fleetflow-fleet-management-logistics.onrender.com/auth/me',
        {
          method: 'PATCH',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(formData),
        }
      )

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.detail || 'Unable to update profile.')
      }

      setProfile(data)

      setFormData({
        full_name: data.full_name,
        username: data.username,
        email: data.email,
      })

      setMessage('Profile updated successfully.')
      setEditing(false)

      // Refresh login session if email was changed.
      if (data.email !== profile.email) {
        localStorage.removeItem('access_token')
        navigate('/login', { replace: true })
      }
    } catch (err) {
      setError(err.message)
    } finally {
      setSaving(false)
    }
  }

  if (loading) {
    return <div className="profile-page">Loading profile...</div>
  }

  if (!profile) {
    return <div className="profile-page">{error || 'Profile unavailable.'}</div>
  }

  const initial = (profile.full_name || profile.username || 'U')
    .charAt(0)
    .toUpperCase()

  return (
    <div className="profile-page">

      <div className="profile-page-header">
        <div>
          <h2>My Profile</h2>
          <p>View and manage your personal information.</p>
        </div>

        <button
          className="profile-back-button"
          onClick={() => navigate('/')}
        >
          ← Dashboard
        </button>
      </div>

      {message && (
        <div className="profile-success">{message}</div>
      )}

      {error && (
        <div className="profile-error">{error}</div>
      )}

      <div className="profile-details-card">

        <div className="profile-details-heading">

          <div className="profile-large-avatar">
            {initial}
          </div>

          <div>
            <h3>{profile.full_name}</h3>
            <p>{profile.role}</p>
          </div>

          {!editing && (
            <button
              className="profile-edit-button"
              onClick={() => {
                setMessage('')
                setError('')
                setEditing(true)
              }}
            >
              ✎ Edit Profile
            </button>
          )}

        </div>

        <div className="profile-divider"></div>

        <form onSubmit={handleSave}>

          <div className="profile-form-grid">

            <div className="profile-field">
              <label>Full Name</label>
              <input
                name="full_name"
                value={formData.full_name}
                onChange={handleChange}
                disabled={!editing}
                required
                minLength={2}
              />
            </div>

            <div className="profile-field">
              <label>Username</label>
              <input
                name="username"
                value={formData.username}
                onChange={handleChange}
                disabled={!editing}
                required
                minLength={2}
              />
            </div>

            <div className="profile-field">
              <label>Email Address</label>
              <input
                type="email"
                name="email"
                value={formData.email}
                onChange={handleChange}
                disabled={!editing}
                required
              />
            </div>

            <div className="profile-field">
              <label>Account Role</label>
              <input
                value={profile.role}
                disabled
                readOnly
              />
            </div>

            <div className="profile-field">
              <label>Account Status</label>
              <input
                value={profile.is_active ? 'Active' : 'Inactive'}
                disabled
                readOnly
              />
            </div>

            <div className="profile-field">
              <label>User ID</label>
              <input
                value={profile.id}
                disabled
                readOnly
              />
            </div>

          </div>

          {editing && (
            <div className="profile-form-actions">

              <button
                type="button"
                className="profile-cancel-button"
                onClick={() => {
                  setFormData({
                    full_name: profile.full_name,
                    username: profile.username,
                    email: profile.email,
                  })
                  setEditing(false)
                  setError('')
                  setMessage('')
                }}
              >
                Cancel
              </button>

              <button
                type="submit"
                className="profile-save-button"
                disabled={saving}
              >
                {saving ? 'Saving...' : 'Save Changes'}
              </button>

            </div>
          )}

        </form>

      </div>

    </div>
  )
}

export default Profile