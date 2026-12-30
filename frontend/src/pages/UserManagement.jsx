import { useState, useEffect, useCallback } from 'react'
import './UserManagement.css'

const API_URL = 'https://fleetflow-fleet-management-logistics.onrender.com'

const ROLES = [
  'Driver',
  'Fleet Manager',
  'Administrator',
  'Dispatcher',
]

function UserManagement() {
  const [users, setUsers] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [updatingUser, setUpdatingUser] = useState(null)
  const [search, setSearch] = useState('')
  const [selectedRole, setSelectedRole] = useState('All')

  const fetchUsers = useCallback(async () => {
    try {
      setLoading(true)
      setError('')

      const token = localStorage.getItem('access_token')

      const response = await fetch(`${API_URL}/users/all-members`, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      })

      if (!response.ok) {
        throw new Error(
          response.status === 403
            ? 'You do not have permission to view users.'
            : 'Unable to load registered users.'
        )
      }

      const data = await response.json()

      setUsers(Array.isArray(data.members) ? data.members : [])

    } catch (err) {
      setError(err.message || 'Something went wrong.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchUsers()
  }, [fetchUsers])

  const handleRoleChange = async (userId, newRole, currentRole) => {
    if (newRole === currentRole) return

    const confirmed = window.confirm(
      `Are you sure you want to change this user's role from ${currentRole} to ${newRole}?`
    )

    if (!confirmed) return

    try {
      setUpdatingUser(userId)
      setError('')
      setSuccess('')

      const token = localStorage.getItem('access_token')

      const response = await fetch(
        `${API_URL}/users/assign-role/${userId}`,
        {
          method: 'PUT',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            role: newRole,
          }),
        }
      )

      const data = await response.json()

      if (!response.ok) {
        throw new Error(
          data.detail || "Unable to update the user's role."
        )
      }

      setSuccess(
        `Role successfully updated for ${data.full_name}.`
      )

      await fetchUsers()

    } catch (err) {
      setError(err.message || 'Failed to update user role.')
    } finally {
      setUpdatingUser(null)
    }
  }

  const filteredUsers = users.filter(user => {
    const searchText = search.toLowerCase()

    const matchesSearch =
      (user.full_name || '').toLowerCase().includes(searchText) ||
      (user.username || '').toLowerCase().includes(searchText) ||
      (user.email || '').toLowerCase().includes(searchText)

    const matchesRole =
      selectedRole === 'All' || user.role === selectedRole

    return matchesSearch && matchesRole
  })

  const getRoleClass = role => {
    return (role || 'unknown')
      .toLowerCase()
      .replace(/\s+/g, '-')
  }

  return (
    <div className="user-management-page">

      <div className="user-management-heading">
        <div>
          <h2>User Management</h2>
          <p>View registered platform users and manage their roles.</p>
        </div>

        <button
          type="button"
          className="user-refresh-button"
          onClick={fetchUsers}
          disabled={loading}
        >
          ↻ {loading ? 'Refreshing...' : 'Refresh Users'}
        </button>
      </div>

      <div className="user-summary-grid">

        <div className="user-summary-card">
          <span className="user-summary-icon">👥</span>
          <div>
            <p>Total Users</p>
            <h3>{loading ? '...' : users.length}</h3>
          </div>
        </div>

        <div className="user-summary-card">
          <span className="user-summary-icon">🚛</span>
          <div>
            <p>Drivers</p>
            <h3>
              {loading
                ? '...'
                : users.filter(user => user.role === 'Driver').length}
            </h3>
          </div>
        </div>

        <div className="user-summary-card">
          <span className="user-summary-icon">📋</span>
          <div>
            <p>Fleet Managers</p>
            <h3>
              {loading
                ? '...'
                : users.filter(
                    user => user.role === 'Fleet Manager'
                  ).length}
            </h3>
          </div>
        </div>

        <div className="user-summary-card">
          <span className="user-summary-icon">🛡️</span>
          <div>
            <p>Administrators</p>
            <h3>
              {loading
                ? '...'
                : users.filter(
                    user => user.role === 'Administrator'
                  ).length}
            </h3>
          </div>
        </div>

      </div>

      <section className="user-table-section">

        <div className="user-table-heading">
          <div>
            <h3>Registered Users</h3>
            <p>View user information and update assigned roles.</p>
          </div>

          <span className="user-count">
            {filteredUsers.length} Users
          </span>
        </div>

        <div className="user-filter-bar">

          <input
            type="text"
            placeholder="Search by name, username or email..."
            value={search}
            onChange={event => setSearch(event.target.value)}
          />

          <select
            value={selectedRole}
            onChange={event => setSelectedRole(event.target.value)}
          >
            <option value="All">All Roles</option>
            {ROLES.map(role => (
              <option key={role} value={role}>
                {role}
              </option>
            ))}
          </select>

        </div>

        {error && (
          <div className="user-message user-error">
            {error}
          </div>
        )}

        {success && (
          <div className="user-message user-success">
            {success}
          </div>
        )}

        <div className="user-table-container">

          <table className="user-table">

            <thead>
              <tr>
                <th>User ID</th>
                <th>User Information</th>
                <th>Email Address</th>
                <th>Current Role</th>
                <th>Account Status</th>
                <th>Change Role</th>
              </tr>
            </thead>

            <tbody>

              {loading ? (
                <tr>
                  <td colSpan="6" className="user-empty">
                    Loading registered users...
                  </td>
                </tr>
              ) : filteredUsers.length === 0 ? (
                <tr>
                  <td colSpan="6" className="user-empty">
                    No users found.
                  </td>
                </tr>
              ) : (
                filteredUsers.map(user => (
                  <tr key={user.id}>

                    <td>
                      <strong>USR-{String(user.id).padStart(3, '0')}</strong>
                    </td>

                    <td>
                      <div className="user-information">
                        <strong>{user.full_name || user.username}</strong>
                        <small>@{user.username || '-'}</small>
                      </div>
                    </td>

                    <td>{user.email}</td>

                    <td>
                      <span
                        className={`user-role-badge ${getRoleClass(user.role)}`}
                      >
                        {user.role}
                      </span>
                    </td>

                    <td>
                      <span
                        className={`user-status ${
                          user.is_active ? 'active' : 'inactive'
                        }`}
                      >
                        {user.is_active ? 'Active' : 'Inactive'}
                      </span>
                    </td>

                    <td>
                      <select
                        className="user-role-select"
                        value={user.role}
                        disabled={updatingUser === user.id}
                        onChange={event =>
                          handleRoleChange(
                            user.id,
                            event.target.value,
                            user.role
                          )
                        }
                      >
                        {ROLES.map(role => (
                          <option key={role} value={role}>
                            {role}
                          </option>
                        ))}
                      </select>

                      {updatingUser === user.id && (
                        <small className="user-updating">
                          Updating...
                        </small>
                      )}
                    </td>

                  </tr>
                ))
              )}

            </tbody>

          </table>

        </div>

        <div className="user-table-footer">
          Showing {loading ? 0 : filteredUsers.length} of {users.length} registered users
        </div>

      </section>

    </div>
  )
}

export default UserManagement