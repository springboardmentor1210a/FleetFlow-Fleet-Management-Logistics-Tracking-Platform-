import { useCallback, useEffect, useMemo, useState } from 'react'
import { ClipboardList, RefreshCw, Save, Search } from 'lucide-react'
import api from '../api'
import Topbar from '../components/Topbar'
import { useAuth } from '../context/AuthContext'
import './assignments.css'

const operationsRoles = ['Administrator', 'Fleet Manager', 'Dispatcher']
const terminalStatuses = ['Delivered', 'Cancelled']

export default function Assignments() {
  const { user } = useAuth()
  const [shipments, setShipments] = useState([])
  const [drivers, setDrivers] = useState([])
  const [vehicles, setVehicles] = useState([])
  const [drafts, setDrafts] = useState({})
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(false)
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const canManage = operationsRoles.includes(user?.role)

  const load = useCallback(async () => {
    if (!canManage) return
    setLoading(true)
    setError('')
    try {
      const [shipmentResponse, driverResponse, vehicleResponse] = await Promise.all([
        api.get('/shipments'),
        api.get('/users/drivers'),
        api.get('/vehicles'),
      ])
      const nextShipments = shipmentResponse.data
      setShipments(nextShipments)
      setDrivers(driverResponse.data)
      setVehicles(vehicleResponse.data)
      setDrafts(Object.fromEntries(nextShipments.map(shipment => [shipment.id, {
        driverId: shipment.assigned_driver_id ? String(shipment.assigned_driver_id) : '',
        vehicleId: shipment.assigned_vehicle_id ? String(shipment.assigned_vehicle_id) : '',
      }])))
    } catch (requestError) {
      setError(requestError.response?.data?.detail || 'Unable to load dispatch assignments.')
    } finally {
      setLoading(false)
    }
  }, [canManage])

  useEffect(() => { load() }, [load])

  const filteredShipments = useMemo(() => {
    const query = search.trim().toLowerCase()
    if (!query) return shipments
    return shipments.filter(shipment => [
      shipment.tracking_number,
      shipment.origin_name,
      shipment.destination_name,
      shipment.assigned_driver_name,
      shipment.assigned_vehicle_name,
      shipment.status,
    ].some(value => value?.toLowerCase().includes(query)))
  }, [search, shipments])

  function updateDraft(shipmentId, field, value) {
    setDrafts(previous => ({
      ...previous,
      [shipmentId]: { ...previous[shipmentId], [field]: value },
    }))
  }

  function hasChanges(shipment) {
    const draft = drafts[shipment.id]
    return draft && (
      draft.driverId !== (shipment.assigned_driver_id ? String(shipment.assigned_driver_id) : '') ||
      draft.vehicleId !== (shipment.assigned_vehicle_id ? String(shipment.assigned_vehicle_id) : '')
    )
  }

  async function saveAssignment(shipment) {
    const draft = drafts[shipment.id]
    if (!draft) return
    setBusy(shipment.id)
    setError('')
    try {
      await api.patch(`/shipments/${shipment.id}`, {
        assigned_driver_id: draft.driverId ? Number(draft.driverId) : null,
        assigned_vehicle_id: draft.vehicleId ? Number(draft.vehicleId) : null,
      })
      await load()
    } catch (requestError) {
      setError(requestError.response?.data?.detail || 'Unable to save this assignment.')
    } finally {
      setBusy('')
    }
  }

  const openShipments = shipments.filter(shipment => !terminalStatuses.includes(shipment.status))
  const needsAssignment = openShipments.filter(shipment => !shipment.assigned_driver_id || !shipment.assigned_vehicle_id)

  if (!canManage) return <div className="page-content">
    <Topbar title="Dispatch Assignments" subtitle="Assign active drivers and vehicles to shipments."/>
    <div className="notice error" role="alert">Only Administrators, Fleet Managers, and Dispatchers can manage assignments.</div>
  </div>

  return <div className="page-content">
    <Topbar title="Dispatch Assignments" subtitle="Assign active drivers and vehicles to shipments."/>
    {error && <div className="notice error" role="alert">{error}</div>}
    <section className="assignment-summary" aria-label="Assignment summary">
      <article className="content-card glass-panel assignment-summary-card">
        <span>Open shipments</span><strong>{openShipments.length}</strong>
      </article>
      <article className="content-card glass-panel assignment-summary-card">
        <span>Need assignment</span><strong>{needsAssignment.length}</strong>
      </article>
      <article className="content-card glass-panel assignment-summary-card">
        <span>Active drivers</span><strong>{drivers.length}</strong>
      </article>
    </section>
    <section className="content-card glass-panel operational-card assignment-board">
      <div className="section-title-row">
        <div><h2><ClipboardList size={20}/> Shipment assignments</h2><p>Choose an active driver and an available vehicle for each shipment.</p></div>
        <button type="button" className="secondary-button" onClick={load} disabled={loading}><RefreshCw size={15}/>{loading ? 'Refreshing…' : 'Refresh'}</button>
      </div>
      <label className="table-search assignment-search"><Search size={18}/><input value={search} onChange={event => setSearch(event.target.value)} placeholder="Search tracking, route, driver or status"/></label>
      <div className="table-scroll"><table className="data-table assignment-table">
        <thead><tr><th>Shipment</th><th>Status</th><th>Driver</th><th>Vehicle</th><th>Action</th></tr></thead>
        <tbody>
          {filteredShipments.map(shipment => {
            const draft = drafts[shipment.id] || { driverId: '', vehicleId: '' }
            const terminal = terminalStatuses.includes(shipment.status)
            const hasInactiveDriver = shipment.assigned_driver_id && !drivers.some(driver => driver.id === shipment.assigned_driver_id)
            const assignedVehicle = vehicles.find(vehicle => vehicle.id === shipment.assigned_vehicle_id)
            const hasUnavailableVehicle = assignedVehicle?.status === 'Maintenance'
            return <tr key={shipment.id}>
              <td><strong className="strong-cell">{shipment.tracking_number}</strong><small className="assignment-route">{shipment.origin_name} → {shipment.destination_name}</small></td>
              <td>{shipment.status}</td>
              <td><select
                className="assignment-select"
                aria-label={`Assign driver for ${shipment.tracking_number}`}
                value={draft.driverId}
                disabled={terminal || busy === shipment.id}
                onChange={event => updateDraft(shipment.id, 'driverId', event.target.value)}
              >
                <option value="">Unassigned</option>
                {hasInactiveDriver && <option value={String(shipment.assigned_driver_id)}>{shipment.assigned_driver_name} (inactive)</option>}
                {drivers.map(driver => <option key={driver.id} value={String(driver.id)}>{driver.full_name}</option>)}
              </select></td>
              <td><select
                className="assignment-select"
                aria-label={`Assign vehicle for ${shipment.tracking_number}`}
                value={draft.vehicleId}
                disabled={terminal || busy === shipment.id}
                onChange={event => updateDraft(shipment.id, 'vehicleId', event.target.value)}
              >
                <option value="">Unassigned</option>
                {hasUnavailableVehicle && <option value={String(assignedVehicle.id)}>{assignedVehicle.vehicle_id} (Maintenance)</option>}
                {vehicles.filter(vehicle => vehicle.status !== 'Maintenance').map(vehicle => (
                  <option key={vehicle.id} value={String(vehicle.id)}>{vehicle.vehicle_id} · {vehicle.registration_number}</option>
                ))}
              </select></td>
              <td><button
                type="button"
                className="primary-button assignment-save"
                disabled={terminal || !hasChanges(shipment) || busy === shipment.id}
                onClick={() => saveAssignment(shipment)}
              ><Save size={14}/>{busy === shipment.id ? 'Saving…' : 'Save'}</button></td>
            </tr>
          })}
          {!filteredShipments.length && <tr><td colSpan="5" className="empty-state">{search ? 'No shipments match your search.' : 'No shipments available for assignment.'}</td></tr>}
        </tbody>
      </table></div>
    </section>
  </div>
}
