import { useEffect, useState } from 'react'
import './Vehicles.css'

const API_URL = 'https://fleetflow-fleet-management-logistics.onrender.com/vehicles/'

const emptyForm = {
  registration_number: '',
  vehicle_type: 'Truck',
  make: '',
  model: '',
  year: '',
  capacity: '',
  fuel_type: 'Diesel',
  status: 'Available',
  current_location: '',
  assigned_driver_id: '',
}

// Return capacity unit according to vehicle type
const getCapacityUnit = (vehicleType) => {
  const type = String(vehicleType || '').trim().toLowerCase()

  if (['truck', 'mini truck', 'trailer'].includes(type)) {
    return 'tonnes'
  }

  if (['car', 'van', 'bus'].includes(type)) {
    return 'members'
  }

  return 'units'
}

function Vehicles() {
  const [vehicles, setVehicles] = useState([])
  const [form, setForm] = useState(emptyForm)
  const [editingId, setEditingId] = useState(null)
  const [showForm, setShowForm] = useState(false)
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  const getToken = () => localStorage.getItem('access_token')

  const request = async (url, options = {}) => {
    const token = getToken()

    if (!token) {
      throw new Error('Please log in again. Authentication token not found.')
    }

    const response = await fetch(url, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
        ...options.headers,
      },
    })

    if (!response.ok) {
      let message = 'Something went wrong.'

      try {
        const data = await response.json()
        message = data.detail || message
      } catch {
        message = response.statusText || message
      }

      throw new Error(message)
    }

    if (response.status === 204) return null

    return response.json()
  }

  const loadVehicles = async () => {
    try {
      setLoading(true)
      setError('')

      const data = await request(API_URL)
      setVehicles(data)
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadVehicles()
  }, [])

  const handleChange = (event) => {
    const { name, value } = event.target

    setForm((previous) => ({
      ...previous,
      [name]: value,
    }))
  }

  const resetForm = () => {
    setForm(emptyForm)
    setEditingId(null)
    setShowForm(false)
  }

  const handleSubmit = async (event) => {
    event.preventDefault()

    try {
      setSaving(true)
      setError('')
      setSuccess('')

      const payload = {
        registration_number: form.registration_number.trim().toUpperCase(),
        vehicle_type: form.vehicle_type,
        make: form.make.trim() || null,
        model: form.model.trim() || null,
        year: form.year ? Number(form.year) : null,
        capacity: form.capacity ? Number(form.capacity) : null,
        fuel_type: form.fuel_type || null,
        status: form.status,
        current_location: form.current_location.trim() || null,
        assigned_driver_id: form.assigned_driver_id
          ? Number(form.assigned_driver_id)
          : null,
      }

      if (!payload.registration_number || !payload.vehicle_type) {
        throw new Error('Registration number and vehicle type are required.')
      }

      if (editingId !== null) {
        await request(`${API_URL}${editingId}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        })

        setSuccess('Vehicle updated successfully.')
      } else {
        await request(API_URL, {
          method: 'POST',
          body: JSON.stringify(payload),
        })

        setSuccess('Vehicle registered successfully.')
      }

      resetForm()
      await loadVehicles()
    } catch (err) {
      setError(err.message)
    } finally {
      setSaving(false)
    }
  }

  const handleEdit = (vehicle) => {
    setForm({
      registration_number: vehicle.registration_number || '',
      vehicle_type: vehicle.vehicle_type || 'Truck',
      make: vehicle.make || '',
      model: vehicle.model || '',
      year: vehicle.year || '',
      capacity: vehicle.capacity ?? '',
      fuel_type: vehicle.fuel_type || 'Diesel',
      status: vehicle.status || 'Available',
      current_location: vehicle.current_location || '',
      assigned_driver_id: vehicle.assigned_driver_id || '',
    })

    setEditingId(vehicle.id)
    setShowForm(true)
    setError('')
    setSuccess('')

    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const handleDelete = async (vehicle) => {
    const confirmed = window.confirm(
      `Are you sure you want to delete ${vehicle.registration_number}?`
    )

    if (!confirmed) return

    try {
      setError('')
      setSuccess('')

      await request(`${API_URL}${vehicle.id}`, {
        method: 'DELETE',
      })

      setSuccess('Vehicle deleted successfully.')
      await loadVehicles()
    } catch (err) {
      setError(err.message)
    }
  }

  const filteredVehicles = vehicles.filter((vehicle) => {
    const searchText = search.toLowerCase()

    return (
      vehicle.registration_number?.toLowerCase().includes(searchText) ||
      vehicle.vehicle_type?.toLowerCase().includes(searchText) ||
      vehicle.make?.toLowerCase().includes(searchText) ||
      vehicle.current_location?.toLowerCase().includes(searchText) ||
      vehicle.status?.toLowerCase().includes(searchText) ||
      String(vehicle.capacity ?? '').toLowerCase().includes(searchText)
    )
  })

  const activeCount = vehicles.filter(
    (vehicle) => vehicle.status === 'Active'
  ).length

  const availableCount = vehicles.filter(
    (vehicle) => vehicle.status === 'Available'
  ).length

  const maintenanceCount = vehicles.filter(
    (vehicle) => vehicle.status === 'Maintenance'
  ).length

  return (
    <div className="vehicles-page">

      <div className="vehicles-header">
        <div>
          <h1>Vehicle Management</h1>
          <p>Register, monitor and manage your fleet vehicles.</p>
        </div>

        <button
          className="vehicle-add-button"
          onClick={() => {
            resetForm()
            setShowForm(true)
            setError('')
            setSuccess('')
          }}
        >
          + Add Vehicle
        </button>
      </div>

      {error && <div className="vehicle-alert error">{error}</div>}
      {success && <div className="vehicle-alert success">{success}</div>}

      <div className="vehicle-stats">

        <div className="vehicle-stat-card">
          <span>Total Vehicles</span>
          <h2>{vehicles.length}</h2>
        </div>

        <div className="vehicle-stat-card">
          <span>Active</span>
          <h2>{activeCount}</h2>
        </div>

        <div className="vehicle-stat-card">
          <span>Available</span>
          <h2>{availableCount}</h2>
        </div>

        <div className="vehicle-stat-card">
          <span>Maintenance</span>
          <h2>{maintenanceCount}</h2>
        </div>

      </div>

      {showForm && (
        <div className="vehicle-form-card">

          <div className="vehicle-form-heading">
            <h2>{editingId ? 'Update Vehicle' : 'Register New Vehicle'}</h2>

            <button
              className="vehicle-close-button"
              onClick={resetForm}
              type="button"
            >
              ✕
            </button>
          </div>

          <form onSubmit={handleSubmit}>

            <div className="vehicle-form-grid">

              <div className="vehicle-field">
                <label>Registration Number *</label>
                <input
                  name="registration_number"
                  value={form.registration_number}
                  onChange={handleChange}
                  placeholder="TS09AB1234"
                  required
                />
              </div>

              <div className="vehicle-field">
                <label>Vehicle Type *</label>
                <select
                  name="vehicle_type"
                  value={form.vehicle_type}
                  onChange={handleChange}
                  required
                >
                  <option value="Truck">Truck</option>
                  <option value="Van">Van</option>
                  <option value="Mini Truck">Mini Truck</option>
                  <option value="Trailer">Trailer</option>
                  <option value="Bus">Bus</option>
                  <option value="Car">Car</option>
                  <option value="Other">Other</option>
                </select>
              </div>

              <div className="vehicle-field">
                <label>Make</label>
                <input
                  name="make"
                  value={form.make}
                  onChange={handleChange}
                  placeholder="Tata"
                />
              </div>

              <div className="vehicle-field">
                <label>Model</label>
                <input
                  name="model"
                  value={form.model}
                  onChange={handleChange}
                  placeholder="407"
                />
              </div>

              <div className="vehicle-field">
                <label>Manufacturing Year</label>
                <input
                  type="number"
                  name="year"
                  value={form.year}
                  onChange={handleChange}
                  min="1900"
                  max="2100"
                  placeholder="2024"
                />
              </div>

              <div className="vehicle-field">
                <label>
                  Capacity ({getCapacityUnit(form.vehicle_type)})
                </label>

                <input
                  type="number"
                  step="0.01"
                  name="capacity"
                  value={form.capacity}
                  onChange={handleChange}
                  min="0.01"
                  placeholder={`Enter capacity in ${getCapacityUnit(form.vehicle_type)}`}
                />

                <small>
                  {getCapacityUnit(form.vehicle_type) === 'tonnes'
                    ? 'Enter the maximum load capacity in tonnes.'
                    : getCapacityUnit(form.vehicle_type) === 'members'
                      ? 'Enter the maximum number of people the vehicle can carry.'
                      : 'Enter the vehicle capacity.'}
                </small>
              </div>

              <div className="vehicle-field">
                <label>Fuel Type</label>
                <select
                  name="fuel_type"
                  value={form.fuel_type}
                  onChange={handleChange}
                >
                  <option value="Diesel">Diesel</option>
                  <option value="Petrol">Petrol</option>
                  <option value="CNG">CNG</option>
                  <option value="Electric">Electric</option>
                  <option value="Hybrid">Hybrid</option>
                </select>
              </div>

              <div className="vehicle-field">
                <label>Status</label>
                <select
                  name="status"
                  value={form.status}
                  onChange={handleChange}
                >
                  <option value="Available">Available</option>
                  <option value="Active">Active</option>
                  <option value="Maintenance">Maintenance</option>
                  <option value="Inactive">Inactive</option>
                </select>
              </div>

              <div className="vehicle-field">
                <label>Current Location</label>
                <input
                  name="current_location"
                  value={form.current_location}
                  onChange={handleChange}
                  placeholder="Hyderabad"
                />
              </div>

              <div className="vehicle-field">
                <label>Assigned Driver ID</label>
                <input
                  type="number"
                  name="assigned_driver_id"
                  value={form.assigned_driver_id}
                  onChange={handleChange}
                  min="1"
                  placeholder="Leave blank if unassigned"
                />
              </div>

            </div>

            <div className="vehicle-form-actions">

              <button
                type="button"
                className="vehicle-cancel-button"
                onClick={resetForm}
              >
                Cancel
              </button>

              <button
                type="submit"
                className="vehicle-save-button"
                disabled={saving}
              >
                {saving
                  ? 'Saving...'
                  : editingId
                    ? 'Update Vehicle'
                    : 'Register Vehicle'}
              </button>

            </div>

          </form>
        </div>
      )}

      <div className="vehicle-table-card">

        <div className="vehicle-table-heading">
          <div>
            <h2>Registered Vehicles</h2>
            <p>Manage all vehicles in your fleet.</p>
          </div>

          <input
            className="vehicle-search"
            type="search"
            placeholder="Search vehicles..."
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </div>

        {loading ? (
          <div className="vehicle-loading">Loading vehicles...</div>
        ) : filteredVehicles.length === 0 ? (
          <div className="vehicle-empty">
            No vehicles found.
          </div>
        ) : (

          <div className="vehicle-table-wrapper">

            <table className="vehicle-table">

              <thead>
                <tr>
                  <th>ID</th>
                  <th>Registration No.</th>
                  <th>Vehicle Type</th>
                  <th>Make / Model</th>
                  <th>Capacity</th>
                  <th>Fuel</th>
                  <th>Location</th>
                  <th>Driver ID</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>

              <tbody>
                {filteredVehicles.map((vehicle) => (

                  <tr key={vehicle.id}>

                    <td>VH-{String(vehicle.id).padStart(3, '0')}</td>

                    <td className="vehicle-registration">
                      {vehicle.registration_number}
                    </td>

                    <td>{vehicle.vehicle_type}</td>

                    <td>
                      {[vehicle.make, vehicle.model].filter(Boolean).join(' ') || '—'}
                    </td>

                    <td>
                      {vehicle.capacity !== null &&
                      vehicle.capacity !== undefined &&
                      vehicle.capacity !== ''
                        ? `${vehicle.capacity} ${getCapacityUnit(vehicle.vehicle_type)}`
                        : 'Not specified'}
                    </td>

                    <td>{vehicle.fuel_type || '—'}</td>

                    <td>{vehicle.current_location || '—'}</td>

                    <td>{vehicle.assigned_driver_id ?? 'Unassigned'}</td>

                    <td>
                      <span
                        className={`vehicle-status ${
                          vehicle.status?.toLowerCase().replace(/\s+/g, '-')
                        }`}
                      >
                        {vehicle.status}
                      </span>
                    </td>

                    <td>
                      <div className="vehicle-actions">

                        <button
                          className="vehicle-edit-button"
                          onClick={() => handleEdit(vehicle)}
                          title="Edit vehicle"
                        >
                          Edit
                        </button>

                        <button
                          className="vehicle-delete-button"
                          onClick={() => handleDelete(vehicle)}
                          title="Delete vehicle"
                        >
                          Delete
                        </button>

                      </div>
                    </td>

                  </tr>

                ))}
              </tbody>

            </table>

          </div>

        )}

        <div className="vehicle-table-footer">
          Showing {filteredVehicles.length} of {vehicles.length} vehicles
        </div>

      </div>

    </div>
  )
}

export default Vehicles