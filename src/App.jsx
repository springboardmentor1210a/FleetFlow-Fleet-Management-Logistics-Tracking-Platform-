import ETACalculator from './ETACalculator'
import MapView from './MapView'
import RouteOptimizer from './RouteOptimizer'
import TripScheduler from './TripScheduler'
import LiveTracking from './LiveTracking'
import 'leaflet/dist/leaflet.css'
import { useState } from 'react'
import './App.css'

const initialVehicles = [
  { id: 'VH-101', name: 'Volvo FH16', type: 'Truck', driver: 'Arjun Kumar', status: 'On Trip', fuel: 78 },
  { id: 'VH-102', name: 'Tata Prima', type: 'Truck', driver: 'Ravi Teja', status: 'Available', fuel: 92 },
  { id: 'VH-103', name: 'Ashok Leyland', type: 'Truck', driver: 'Suresh Babu', status: 'Maintenance', fuel: 24 },
  { id: 'VH-104', name: 'Mahindra Bolero', type: 'Van', driver: 'Kiran Reddy', status: 'On Trip', fuel: 65 },
  { id: 'VH-105', name: 'Eicher Pro', type: 'Truck', driver: 'Anil Kumar', status: 'Available', fuel: 81 },
]

const initialShipments = [
  { id: 'SH-2001', from: 'Hyderabad', to: 'Vijayawada', driver: 'Arjun Kumar', status: 'In Transit' },
  { id: 'SH-2002', from: 'Chennai', to: 'Bengaluru', driver: 'Ravi Teja', status: 'Delivered' },
  { id: 'SH-2003', from: 'Mumbai', to: 'Hyderabad', driver: 'Kiran Reddy', status: 'In Transit' },
  { id: 'SH-2004', from: 'Delhi', to: 'Chennai', driver: 'Suresh Babu', status: 'Pending' },
]

const initialDrivers = [
  { name: 'Arjun Kumar', license: 'DL-78421', phone: '98765 43210', status: 'On Trip' },
  { name: 'Ravi Teja', license: 'DL-78422', phone: '98765 43211', status: 'Available' },
  { name: 'Suresh Babu', license: 'DL-78423', phone: '98765 43212', status: 'Available' },
  { name: 'Kiran Reddy', license: 'DL-78424', phone: '98765 43213', status: 'On Trip' },
  { name: 'Anil Kumar', license: 'DL-78425', phone: '98765 43214', status: 'Available' },
]

const menu = [
  { label: 'Overview', icon: '▦' },
  { label: 'Vehicles', icon: '▣' },
  { label: 'Drivers', icon: '♙' },
  { label: 'Shipments', icon: '⇢' },
  { label: 'Map', icon: '🗺️' },
  { label: 'Route Optimization', icon: '↗' },
  { label: 'Trip Scheduling', icon: '🗓️' },
  { label: 'Live Tracking', icon: '📡' },
  { label: 'Maintenance', icon: '⚙' },
  { label: 'Operational Analytics', icon: '📊' },
  { label: 'Fleet Performance', icon: '📈' },
  { label: 'ETA Calculator', icon: '⏱️' },
  { label: 'Fuel & Expenses', icon: '▤' },
  { label: 'Background Jobs', icon: '⚙️' },
]

const shipmentStatuses = [
  'Pending',
  'Assigned',
  'In Transit',
  'Delayed',
  'Delivered',
  'Cancelled',
]

function App()  {
  const [vehicles, setVehicles] = useState(initialVehicles)
  const [drivers, setDrivers] = useState(initialDrivers)
  const [active, setActive] = useState('Overview')
  const [shipments, setShipments] = useState(initialShipments)
  const [search, setSearch] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [vehicleName, setVehicleName] = useState('')
  const [vehicleType, setVehicleType] = useState('Truck')
  const [vehicleDriver, setVehicleDriver] = useState('')
  const [vehicleStatus, setVehicleStatus] = useState('Available')
  const [showShipmentForm, setShowShipmentForm] = useState(false)
  const [shipmentFrom, setShipmentFrom] = useState('')
  const [shipmentTo, setShipmentTo] = useState('')
  const [shipmentDriver, setShipmentDriver] = useState('')
  const [shipmentStatus, setShipmentStatus] = useState('Pending')
  const [shipmentSearch, setShipmentSearch] = useState('')
  const [maintenanceRecords, setMaintenanceRecords] = useState([])
  const [showMaintenanceForm, setShowMaintenanceForm] = useState(false)
  const [maintenanceVehicle, setMaintenanceVehicle] = useState('VH-103')
  const [maintenanceCategory, setMaintenanceCategory] = useState('Oil Change')
  const [serviceDate, setServiceDate] = useState('')
  const [nextServiceDate, setNextServiceDate] = useState('')
  const [maintenanceCost, setMaintenanceCost] = useState('')
  const [maintenanceStatus, setMaintenanceStatus] = useState('Pending')
  const [inspectionDate, setInspectionDate] = useState('')
const [inspectionStatus, setInspectionStatus] = useState('Passed')
const [inspectionNotes, setInspectionNotes] = useState('')
  // Milestone 3 Task 6 - Fuel Monitoring Analytics
  const [fuelRecords, setFuelRecords] = useState([])
  const [showFuelForm, setShowFuelForm] = useState(false)
  const [fuelVehicle, setFuelVehicle] = useState('VH-101')
  const [fuelDate, setFuelDate] = useState('')
  const [fuelLitres, setFuelLitres] = useState('')
  const [fuelCost, setFuelCost] = useState('')
  const [fuelOdometer, setFuelOdometer] = useState('')
  const [fuelLevelAfter, setFuelLevelAfter] = useState('')

  // Milestone 3 Task 7 - Background Jobs demo (frontend simulation)
  const [jobRecords, setJobRecords] = useState([
    { id: 1, name: 'Daily Maintenance Reminder', type: 'Scheduled', status: 'Pending', schedule: 'Daily at 09:00 AM' },
    { id: 2, name: 'Upcoming Service Alert', type: 'Maintenance Alert', status: 'Pending', schedule: 'Daily at 09:30 AM' },
    { id: 3, name: 'Fleet Operations Report', type: 'Report', status: 'Completed', schedule: 'On demand' },
  ])


  const filteredVehicles = vehicles.filter(v =>
    `${v.id} ${v.name} ${v.driver} ${v.status}`
      .toLowerCase().includes(search.toLowerCase())
  )

  const filteredShipments = shipments.filter(s =>
    `${s.id} ${s.from} ${s.to} ${s.driver} ${s.status}`
      .toLowerCase().includes(shipmentSearch.toLowerCase())
  )
const assignDriverToVehicle = (driverName, vehicleId) => {
  const selectedVehicle = vehicles.find(v => v.id === vehicleId)
  const previousVehicle = vehicles.find(v => v.driver === driverName)
  const previousDriver = selectedVehicle?.driver

  setVehicles(current =>
    current.map(v => {
      if (v.driver === driverName) {
        return { ...v, driver: 'Unassigned' }
      }

      if (v.id === vehicleId) {
        return { ...v, driver: driverName }
      }

      return v
    })
  )

  setDrivers(current =>
    current.map(d => {
      if (d.name === previousDriver && previousDriver !== driverName) {
        return { ...d, status: 'Available' }
      }

      if (d.name === driverName) {
        const newStatus = !vehicleId
          ? 'Available'
          : selectedVehicle?.status === 'On Trip'
          ? 'On Trip'
          : selectedVehicle?.status === 'Maintenance'
          ? 'Unavailable'
          : 'Available'

        return { ...d, status: newStatus }
      }

      return d
    })
  )
}

const updateDriverStatus = (driverName, nextStatus) => {
  setDrivers(current =>
    current.map(d =>
      d.name === driverName ? { ...d, status: nextStatus } : d
    )
  )
}
  const addVehicle = (e) => {
    e.preventDefault()
    const newVehicle = {
      id: `VH-${101 + vehicles.length}`,
      name: vehicleName.trim(),
      type: vehicleType,
      driver: vehicleDriver || 'Unassigned',
      status: vehicleStatus,
      fuel: 100,
    }

    setVehicles([...vehicles, newVehicle])
    setVehicleName('')
    setVehicleDriver('')
    setVehicleType('Truck')
    setVehicleStatus('Available')
    setShowForm(false)
  }

  const addShipment = (e) => {
    e.preventDefault()
    const newShipment = {
      id: `SH-${2001 + shipments.length}`,
      from: shipmentFrom.trim(),
      to: shipmentTo.trim(),
      driver: shipmentDriver || 'Unassigned',
      status: shipmentStatus,
    }

    setShipments([...shipments, newShipment])
    setShipmentFrom('')
    setShipmentTo('')
    setShipmentDriver('')
    setShipmentStatus('Pending')
    setShowShipmentForm(false)
  }

  const addFuelEntry = (e) => {
    e.preventDefault()
    const selectedVehicle = vehicles.find(v => v.id === fuelVehicle)
    const litres = Number(fuelLitres)
    const cost = Number(fuelCost)
    if (!selectedVehicle || litres <= 0 || cost < 0) return

    const newRecord = {
      id: Date.now(),
      vehicle: fuelVehicle,
      vehicleName: selectedVehicle.name,
      date: fuelDate,
      litres,
      cost,
      odometer: Number(fuelOdometer),
      fuelLevelAfter: fuelLevelAfter === '' ? null : Number(fuelLevelAfter)
    }
    setFuelRecords(current => [newRecord, ...current])
    if (fuelLevelAfter !== '') {
      setVehicles(current => current.map(v =>
        v.id === fuelVehicle ? { ...v, fuel: Number(fuelLevelAfter) } : v
      ))
    }
    setFuelLitres('')
    setFuelCost('')
    setFuelOdometer('')
    setFuelLevelAfter('')
    setFuelDate('')
    setShowFuelForm(false)
  }

  const getMaintenanceReminder = (date) => {
    if (!date) return 'Date not set'

    const today = new Date()
    today.setHours(0, 0, 0, 0)

    const serviceDate = new Date(date + 'T00:00:00')
    const daysLeft = Math.ceil(
      (serviceDate - today) / (1000 * 60 * 60 * 24)
    )

    if (daysLeft < 0) return 'Overdue'
    if (daysLeft === 0) return 'Due Today'
    if (daysLeft <= 7) return `Due in ${daysLeft} days`

    return `Upcoming in ${daysLeft} days`
  }

  const addMaintenance = (e) => {
    e.preventDefault()
    const selectedVehicle = vehicles.find(v => v.id === maintenanceVehicle)
    const newRecord = {
      id: Date.now(),
      vehicle: maintenanceVehicle,
      vehicleName: selectedVehicle ? selectedVehicle.name : '',
      driver: selectedVehicle ? selectedVehicle.driver : 'Unassigned',
      category: maintenanceCategory,
      serviceDate,
      nextServiceDate,
      cost: Number(maintenanceCost),
      status: maintenanceStatus,
      inspectionDate,
inspectionStatus,
inspectionNotes,
    }

    setMaintenanceRecords(current => [...current, newRecord])
    setMaintenanceCost('')
    setServiceDate('')
    setNextServiceDate('')
    setMaintenanceCategory('Oil Change')
    setMaintenanceStatus('Pending')
    setShowMaintenanceForm(false)
  }

  const updateMaintenanceStatus = (recordId, nextStatus) => {
    setMaintenanceRecords(current => current.map(record =>
      record.id === recordId ? { ...record, status: nextStatus } : record
    ))
  }

  const updateShipmentStatus = (shipmentId, nextStatus) => {
    setShipments(shipments.map(s =>
      s.id === shipmentId ? { ...s, status: nextStatus } : s
    ))
  }

  const runBackgroundJob = (jobName, jobType = 'Manual') => {
    const newJob = {
      id: Date.now(),
      name: jobName,
      type: jobType,
      status: 'Completed',
      schedule: 'Just now',
    }
    setJobRecords(current => [newJob, ...current])
  }

  const pendingJobsCount = jobRecords.filter(job => job.status === 'Pending').length
  const completedJobsCount = jobRecords.filter(job => job.status === 'Completed').length
  const failedJobsCount = jobRecords.filter(job => job.status === 'Failed').length

  const available = vehicles.filter(v => v.status === 'Available').length
  const onTrip = vehicles.filter(v => v.status === 'On Trip').length
  const maintenance = vehicles.filter(v => v.status === 'Maintenance').length
  const inTransit = shipments.filter(s => s.status === 'In Transit').length
  const delivered = shipments.filter(s => s.status === 'Delivered').length
  const pending = shipments.filter(s => s.status === 'Pending').length
const lowFuel = vehicles.filter(v => v.fuel < 30).length
const completedDeliveries = delivered
const totalShipments = shipments.length
  const totalMaintenanceCost = maintenanceRecords.reduce((sum, r) => sum + (Number(r.cost) || 0), 0)
  const overdueMaintenance = maintenanceRecords.filter(r => getMaintenanceReminder(r.nextServiceDate) === 'Overdue' && r.status !== 'Completed')
  const upcomingMaintenance = maintenanceRecords.filter(r => {
    const reminder = getMaintenanceReminder(r.nextServiceDate)
    return (reminder === 'Due Today' || reminder.startsWith('Due in') || reminder.startsWith('Upcoming in')) && r.status !== 'Completed'
  })
  const pendingMaintenance = maintenanceRecords.filter(r => r.status === 'Pending')
  const maintenanceAlerts = [...overdueMaintenance, ...upcomingMaintenance, ...pendingMaintenance.filter(r => !overdueMaintenance.some(o => o.id === r.id) && !upcomingMaintenance.some(u => u.id === r.id))]
  const vehicleUtilization = vehicles.length ? Math.round((vehicles.filter(v => v.status === 'On Trip').length / vehicles.length) * 100) : 0
  const driverOnTripCount = drivers.filter(d => d.status === 'On Trip').length
  const availableDriverCount = drivers.filter(d => d.status === 'Available').length
  const deliveryRate = totalShipments ? Math.round((delivered / totalShipments) * 100) : 0
  const delayedShipments = shipments.filter(s => s.status === 'Delayed').length
  const assignedDriversCount = vehicles.filter(v => v.driver && v.driver !== 'Unassigned').length
  // Fleet Performance metrics are calculated from the current vehicle records.
  const averageFuelLevel = vehicles.length
    ? Math.round(vehicles.reduce((sum, v) => sum + (Number(v.fuel) || 0), 0) / vehicles.length)
    : 0
  const activeFleetRate = vehicles.length
    ? Math.round((vehicles.filter(v => v.status === 'On Trip' || v.status === 'Available').length / vehicles.length) * 100)
    : 0
  const vehiclePerformance = vehicles.map(v => {
    const fuelScore = Math.max(0, Math.min(100, Number(v.fuel) || 0))
    const statusScore = v.status === 'On Trip' ? 100 : v.status === 'Available' ? 85 : 30
    const score = Math.round((fuelScore * 0.4) + (statusScore * 0.6))
    return { ...v, performanceScore: score }
  })
  const bestPerformingVehicle = [...vehiclePerformance]
    .filter(v => v.status !== 'Maintenance')
    .sort((a, b) => b.performanceScore - a.performanceScore)[0]
  const totalFuelLitres = fuelRecords.reduce((sum, r) => sum + r.litres, 0)
  const totalFuelCost = fuelRecords.reduce((sum, r) => sum + r.cost, 0)
  const averageFuelPrice = totalFuelLitres ? totalFuelCost / totalFuelLitres : 0
  const lowFuelVehicles = vehicles.filter(v => Number(v.fuel) < 30)
  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-icon">F</div>
          <div> 
            <h2>FleetFlow</h2>
            <span>LOGISTICS MANAGEMENT</span>
          </div>
        </div>

        <div className="menu-label">MAIN MENU</div>
        <nav>
          {menu.map(item => (
            <button
              key={item.label}
              className={`nav-item ${active === item.label ? 'active' : ''}`}
              onClick={() => {
                setActive(item.label)
                setSearch('')
                setShipmentSearch('')
              }}
            >
              <span className="nav-icon">{item.icon}</span>
              {item.label}
              {item.label === 'Vehicles' && (
                <span className="nav-count">{vehicles.length}</span>
              )}
            </button>
          ))}
        </nav>

        <div className="sidebar-bottom">
          <div className="help-card">
            <div className="help-icon">?</div>
            <strong>Need some help?</strong>
            <p>Contact our support team anytime.</p>
            <button onClick={() => alert('Support: support@fleetflow.demo')}>
              Contact Support
            </button>
          </div>

          <div className="profile">
            <div className="avatar">GS</div>
            <div className="profile-info">
              <strong>Fleet Admin</strong>
              <span>Administrator</span>
            </div>
            <span className="profile-dots">•••</span>
          </div>
        </div>
      </aside>

      <main className="main-area">
        <header className="topbar">
          <div className="breadcrumb">FleetFlow <span>/</span> {active}</div>
          <div className="topbar-right">
            <span className="online-dot"></span>
            <span className="system-status">System Operational</span>
            <button className="notification-btn" onClick={() => alert('You are all caught up!')} title="Notifications">♧</button>
            <div className="avatar small">GS</div>
          </div>
        </header>

        <div className="page-content">
          <div className="page-heading">
            <div>
              <p className="eyebrow">FLEET OPERATIONS MANAGEMENT</p>
              <h1>{active === 'Overview' ? 'Dashboard Overview' : active}</h1>
              <p className="subtitle">
                {active === 'Overview'
                  ? "Here's what's happening with your fleet today."
                  : `Manage and monitor your ${active.toLowerCase()}.`}
              </p>
            </div>

            <div className="heading-actions">
              {active === 'Vehicles' && (
                <button className="primary-btn" onClick={() => setShowForm(true)}>
                  ＋ Add Vehicle
                </button>
              )}
              {active === 'Shipments' && (
                <button className="primary-btn" onClick={() => setShowShipmentForm(true)}>
                  ＋ Add Shipment
                </button>
              )}
              {active === 'Maintenance' && (
                <button className="primary-btn" onClick={() => setShowMaintenanceForm(true)}>
                  ＋ Add Maintenance
                </button>
              )}
              {active === 'Fuel & Expenses' && (
                <button className="primary-btn" onClick={() => setShowFuelForm(true)}>
                  ＋ Add Fuel Entry
                </button>
              )}
              <button className="date-btn" onClick={() => alert('FleetFlow Dashboard')}>
                ▣ Dashboard
              </button>
            </div>
          </div>

          {/* OVERVIEW */}
          {active === 'Overview' && (
            <>
              <section className="stats-grid">
                <StatCard title="Total Vehicles" value={vehicles.length} change="+2.5%" note="vs last month" icon="▣" color="blue" />
                <StatCard title="Active Drivers" value={drivers.length} change="+4.8%" note="vs last month" icon="♙" color="purple" />
                <StatCard title="Active Shipments" value={inTransit} change="+12.3%" note="currently in transit" icon="⇢" color="orange" />
                <StatCard title="Monthly Revenue" value="₹2.4L" change="+8.2%" note="vs last month" icon="₹" color="green" />
              </section>

              <section className="middle-grid">
                <section className="stats-grid">
  <StatCard
    title="Completed Deliveries"
    value={completedDeliveries}
    change="Live count"
    note="successfully delivered"
    icon="✓"
    color="green"
  />
  <StatCard
    title="Pending Shipments"
    value={pending}
    change="Needs attention"
    note="awaiting dispatch"
    icon="…"
    color="orange"
  />
  <StatCard
    title="Low Fuel Vehicles"
    value={lowFuel}
    change="Fuel alert"
    note="below 30% fuel"
    icon="⛽"
    color="orange"
  />
  <StatCard
    title="Total Shipments"
    value={totalShipments}
    change="Current records"
    note="all shipment statuses"
    icon="⇢"
    color="blue"
  />
</section>
                <div className="panel delivery-panel">
                  <div className="panel-header">
                    <div>
                      <h3>Delivery Overview</h3>
                      <p>Shipment performance this week</p>
                    </div>
                    <button className="date-btn" onClick={() => alert('Weekly overview')}>
                      This Week ▾
                    </button>
                  </div>

                  <div className="chart">
                    <div className="chart-y-labels">
                      <span>100</span><span>75</span><span>50</span><span>25</span><span>0</span>
                    </div>
                    <div className="chart-graph">
                      {[42, 65, 52, 80, 58, 90, 68].map((v, i) => (
                        <div className="bar-group" key={i}>
                          <div className="bar-pair">
                            <div className="bar planned" style={{ height: `${v}%` }}></div>
                            <div className="bar completed" style={{ height: `${Math.min(v + 12, 100)}%` }}></div>
                          </div>
                          <span>{['Mon','Tue','Wed','Thu','Fri','Sat','Sun'][i]}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                  <div className="chart-legend">
                    <span><i className="legend-dot planned-dot"></i> Planned</span>
                    <span><i className="legend-dot completed-dot"></i> Completed</span>
                  </div>
                </div>

                <div className="panel fleet-panel">
                  <div className="panel-header">
                    <div><h3>Fleet Status</h3><p>Current vehicle availability</p></div>
                    <button className="more-btn">•••</button>
                  </div>
                  <div className="fleet-donut">
                    <div className="donut">
                      <div className="donut-inner"><strong>{vehicles.length}</strong><span>Total Fleet</span></div>
                    </div>
                  </div>
                  <div className="fleet-status-list">
                    <StatusLine label="Available" value={available} color="status-green" />
                    <StatusLine label="On Trip" value={onTrip} color="status-blue" />
                    <StatusLine label="Maintenance" value={maintenance} color="status-orange" />
                  </div>
                </div>
              </section>

              <section className="panel table-panel">
                <div className="panel-header">
                  <div><h3>Recent Vehicles</h3><p>Overview of your fleet vehicles</p></div>
                  <button className="text-btn" onClick={() => setActive('Vehicles')}>View All Vehicles →</button>
                </div>
                <VehicleTable vehicles={vehicles.slice(0, 4)} />
              </section>
            </>
          )}

          {/* VEHICLES */}
          {active === 'Vehicles' && (
            <section className="panel table-panel">
              <div className="panel-header vehicle-header">
                <div>
                  <h3>All Vehicles ({vehicles.length})</h3>
                  <p>Manage your vehicles and their current status</p>
                </div>
                <input className="search-input" placeholder="⌕ Search vehicles..." value={search} onChange={e => setSearch(e.target.value)} />
              </div>
              <VehicleTable vehicles={filteredVehicles} />
            </section>
          )}

          {/* DRIVERS - MILESTONE 3 TASK 2 */}
{active === 'Drivers' && (
  <section className="panel table-panel">
    <div className="panel-header">
      <div>
        <h3>Driver Management ({drivers.length})</h3>
        <p>Assign vehicles and manage driver availability</p>
      </div>
    </div>

    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            <th>DRIVER</th>
            <th>LICENSE</th>
            <th>PHONE</th>
            <th>ASSIGNED VEHICLE</th>
            <th>DRIVER STATUS</th>
          </tr>
        </thead>

        <tbody>
          {drivers.map(d => {
            const assignedVehicle = vehicles.find(
              v => v.driver === d.name
            )

            return (
              <tr key={d.license}>
                <td>
                  <div className="driver-cell">
                    <div className="avatar table-avatar">
                      {d.name.split(' ').map(n => n[0]).join('')}
                    </div>
                    <strong>{d.name}</strong>
                  </div>
                </td>

                <td>{d.license}</td>
                <td>{d.phone}</td>

                <td>
                  <select
                    value={assignedVehicle?.id || ''}
                    onChange={e =>
                      assignDriverToVehicle(d.name, e.target.value)
                    }
                  >
                    <option value="">Unassigned</option>

                    {vehicles
                      .filter(v =>
                        v.driver === 'Unassigned' ||
                        v.driver === d.name ||
                        v.id === assignedVehicle?.id
                      )
                      .map(v => (
                        <option key={v.id} value={v.id}>
                          {v.id} - {v.name}
                        </option>
                      ))}
                  </select>
                </td>

                <td>
                  <select
                    value={d.status}
                    onChange={e =>
                      updateDriverStatus(d.name, e.target.value)
                    }
                  >
                    <option>Available</option>
                    <option>On Trip</option>
                    <option>Unavailable</option>
                  </select>
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  </section>
)}

          {/* SHIPMENTS / TASK 3 DELIVERY MONITORING */}
          {active === 'Shipments' && (
            <section className="panel table-panel">
              <div className="panel-header vehicle-header">
                <div>
                  <h3>Delivery Status Monitoring ({shipments.length})</h3>
                  <p>Monitor shipment progress and delivery status</p>
                </div>
                <input
                  className="search-input"
                  placeholder="⌕ Search shipments..."
                  value={shipmentSearch}
                  onChange={e => setShipmentSearch(e.target.value)}
                />
              </div>

              {/* Status summary cards */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '16px', padding: '20px' }}>
                {[
                  { label: 'Pending Shipments', count: pending, color: '#f59e0b' },
                  { label: 'In Transit', count: inTransit, color: '#3b82f6' },
                  { label: 'Delivered', count: delivered, color: '#22c55e' },
                ].map(item => (
                  <div key={item.label} style={{ background: '#f7f9fc', borderRadius: '12px', padding: '18px' }}>
                    <p style={{ margin: '0 0 8px', color: '#64748b' }}>{item.label}</p>
                    <h2 style={{ margin: 0, color: item.color }}>{item.count}</h2>
                  </div>
                ))}
              </div>

              {/* Shipment monitoring table */}
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>SHIPMENT ID</th>
                      <th>ORIGIN</th>
                      <th>DESTINATION</th>
                      <th>DRIVER</th>
                      <th>STATUS</th>
                      <th>DELIVERY PROGRESS</th>
                      <th>UPDATE</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredShipments.map(s => {
                      const progress =
                        s.status === 'Delivered' ? 100 :
                        s.status === 'In Transit' ? 65 :
                        s.status === 'Delayed' ? 40 :
                        s.status === 'Assigned' ? 25 :
                        s.status === 'Pending' ? 10 : 0

                      return (
                        <tr key={s.id}>
                          <td><strong>{s.id}</strong></td>
                          <td>{s.from}</td>
                          <td>{s.to}</td>
                          <td>{s.driver}</td>
                          <td><StatusBadge status={s.status} /></td>
                          <td style={{ minWidth: '130px' }}>
                            <div style={{ background: '#e5e7eb', borderRadius: '10px', height: '8px', overflow: 'hidden' }}>
                              <div style={{ width: `${progress}%`, height: '100%', background: progress === 100 ? '#22c55e' : '#3b82f6', borderRadius: '10px' }} />
                            </div>
                            <small>{progress}%</small>
                          </td>
                          <td>
                            <select value={s.status} onChange={e => updateShipmentStatus(s.id, e.target.value)}>
                              {shipmentStatuses.map(status => <option key={status}>{status}</option>)}
                            </select>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
                {filteredShipments.length === 0 && (
                  <p className="empty-row">No shipments match your search.</p>
                )}
              </div>
            </section>
          )}

          {/* MAP */}
          {active === 'Map' && (
            <section className="panel table-panel">
              <div className="panel-header">
                <div>
                  <h3>Fleet GPS & Location Map</h3>
                  <p>Shipment locations and route visualization</p>
                </div>
              </div>
              <MapView />
            </section>
          )}
             {active === 'Route Optimization' && <RouteOptimizer />}
             {active === 'Trip Scheduling' && <TripScheduler />}
             {active === 'Live Tracking' && <LiveTracking />}
             {active === 'ETA Calculator' && <ETACalculator />}
          {/* MAINTENANCE – MILESTONE 3 TASK 1 */}
          {active === 'Maintenance' && (
            <>
              {/* MILESTONE 3 TASK 3 - MAINTENANCE ALERTS */}
              <section className="stats-grid">
                <StatCard title="Overdue Services" value={overdueMaintenance.length} change="Action required" note="past next service date" icon="⚠" color="orange" />
                <StatCard title="Upcoming Services" value={upcomingMaintenance.length} change="Reminder" note="due soon or today" icon="◷" color="blue" />
                <StatCard title="Pending Records" value={pendingMaintenance.length} change="Awaiting service" note="pending maintenance" icon="…" color="purple" />
                <StatCard title="Total Service Cost" value={`₹${totalMaintenanceCost.toLocaleString('en-IN')}`} change="Recorded amount" note="maintenance expenses" icon="₹" color="green" />
              </section>

              <section className="panel table-panel" style={{ marginTop: '20px' }}>
                <div className="panel-header">
                  <div><h3>Maintenance Alerts & Reports</h3><p>Overdue, upcoming and pending service notifications</p></div>
                </div>
                <div className="table-wrap">
                  <table>
                    <thead><tr><th>VEHICLE</th><th>SERVICE</th><th>NEXT SERVICE</th><th>ALERT</th><th>STATUS</th><th>COST</th></tr></thead>
                    <tbody>
                      {maintenanceAlerts.map(record => {
                        const reminder = getMaintenanceReminder(record.nextServiceDate)
                        const alertText = reminder === 'Overdue' ? 'Overdue service' : reminder === 'Due Today' ? 'Due today' : reminder.startsWith('Due in') || reminder.startsWith('Upcoming in') ? 'Upcoming service' : 'Pending service'
                        return (
                          <tr key={record.id}>
                            <td><strong>{record.vehicle}</strong><br /><small>{record.vehicleName}</small></td>
                            <td>{record.category}</td>
                            <td>{record.nextServiceDate || 'Not set'}</td>
                            <td><StatusBadge status={alertText === 'Overdue service' ? 'Delayed' : alertText === 'Due today' ? 'Maintenance' : 'Pending'} /> {alertText}</td>
                            <td>{record.status}</td>
                            <td>₹{(Number(record.cost) || 0).toLocaleString('en-IN')}</td>
                          </tr>
                        )
                      })}
                      {maintenanceAlerts.length === 0 && <tr><td colSpan="6" className="empty-row">No active maintenance alerts. Add a maintenance record to generate reminders.</td></tr>}
                    </tbody>
                  </table>
                </div>
              </section>

              <section className="stats-grid" style={{ marginTop: '20px' }}>
                <StatCard title="Vehicles in Maintenance" value={maintenance} change="Current fleet" note="requiring service" icon="⚙" color="orange" />
                <StatCard title="Maintenance Records" value={maintenanceRecords.length} change="Total entries" note="service history" icon="▤" color="blue" />
                <StatCard title="Pending Services" value={maintenanceRecords.filter(r => r.status === 'Pending').length} change="Needs attention" note="not yet completed" icon="…" color="purple" />
                <StatCard title="Maintenance Cost" value={`₹${maintenanceRecords.reduce((sum, r) => sum + r.cost, 0).toLocaleString('en-IN')}`} change="Recorded total" note="from added records" icon="₹" color="green" />
              </section>

              <section className="panel table-panel" style={{ marginTop: '20px' }}>
                <div className="panel-header">
                  <div><h3>Maintenance Schedule</h3><p>Vehicles requiring service and inspection</p></div>
                </div>
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr><th>VEHICLE</th><th>TYPE</th><th>DRIVER</th><th>STATUS</th><th>FUEL</th></tr>
                    </thead>
                    <tbody>
                      {vehicles.filter(v => v.status === 'Maintenance').map(v => (
                        <tr key={v.id}>
                          <td><strong>{v.id}</strong></td>
                          <td>{v.name}</td>
                          <td>{v.driver}</td>
                          <td><StatusBadge status={v.status} /></td>
                          <td>{v.fuel}%</td>
                        </tr>
                      ))}
                      {vehicles.filter(v => v.status === 'Maintenance').length === 0 && (
                        <tr><td colSpan="5" className="empty-row">No vehicles require maintenance.</td></tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </section>

              <section className="panel table-panel" style={{ marginTop: '20px' }}>
                <div className="panel-header">
                  <div><h3>Maintenance History ({maintenanceRecords.length})</h3><p>Service records, costs and upcoming service dates</p></div>
                </div>
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
  <th>VEHICLE</th>
  <th>CATEGORY</th>
  <th>SERVICE DATE</th>
  <th>NEXT SERVICE</th>
  <th>REMINDER</th>
  <th>COST</th>
  <th>STATUS</th>
  <th>INSPECTION DATE</th>
  <th>RESULT</th>
  <th>NOTES</th>
</tr>
                    </thead>
                    <tbody>
                      {maintenanceRecords.map(record => (
                        <tr key={record.id}>
                          <td><strong>{record.vehicle}</strong><br /><small>{record.vehicleName}</small></td>
                          <td>{record.category}</td>
                          <td>{record.serviceDate}</td>
                          <td>{record.nextServiceDate}</td>
                          <td>
                            <span className={`status-badge ${getMaintenanceReminder(record.nextServiceDate) === 'Overdue' ? 'badge-orange' : 'badge-blue'}`}>
                              {getMaintenanceReminder(record.nextServiceDate)}
                            </span>
                          </td>
                          <td>₹{record.cost.toLocaleString('en-IN')}</td>
                          <td>
                            <select value={record.status} onChange={e => updateMaintenanceStatus(record.id, e.target.value)}>
                              <option>Pending</option><option>In Progress</option><option>Completed</option>
                            </select>
                          </td>
                          
 

<td>{record.inspectionDate || 'Not scheduled'}</td>
<td>{record.inspectionStatus || 'Not checked'}</td>
<td>{record.inspectionNotes || '-'}</td>
</tr>
                        
                      ))}
                      {maintenanceRecords.length === 0 && (<tr><td colSpan="10" className="empty-row">
                        No maintenance records added yet. Click “Add Maintenance” to create one.</td></tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </section>
            </>
          )}

          {/* MILESTONE 3 TASK 4 - OPERATIONAL ANALYTICS */}
          {active === 'Operational Analytics' && (
            <>
              <section className="stats-grid">
                <StatCard title="Fleet Utilization" value={`${vehicleUtilization}%`} change="On-trip vehicles" note={`${onTrip} of ${vehicles.length} vehicles`} icon="▣" color="blue" />
                <StatCard title="Delivery Success Rate" value={`${deliveryRate}%`} change="Delivered shipments" note={`${delivered} of ${totalShipments} shipments`} icon="✓" color="green" />
                <StatCard title="Drivers On Trip" value={driverOnTripCount} change="Currently active" note={`${availableDriverCount} available drivers`} icon="♙" color="purple" />
                <StatCard title="Delayed Shipments" value={delayedShipments} change="Needs attention" note="delayed deliveries" icon="⚠" color="orange" />
              </section>

              <section className="middle-grid" style={{ marginTop: '20px' }}>
                <div className="panel table-panel">
                  <div className="panel-header"><div><h3>Fleet Performance</h3><p>Vehicle status and utilization overview</p></div></div>
                  <div className="table-wrap">
                    <table>
                      <thead><tr><th>VEHICLE</th><th>DRIVER</th><th>STATUS</th><th>FUEL</th><th>UTILIZATION</th></tr></thead>
                      <tbody>
                        {vehicles.map(v => (
                          <tr key={v.id}>
                            <td><strong>{v.id}</strong><br /><small>{v.name}</small></td>
                            <td>{v.driver}</td>
                            <td><StatusBadge status={v.status} /></td>
                            <td>{v.fuel}%</td>
                            <td>{v.status === 'On Trip' ? 'Active' : v.status === 'Maintenance' ? 'Unavailable' : 'Idle / Available'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                <div className="panel fleet-panel">
                  <div className="panel-header"><div><h3>Operational Summary</h3><p>Current fleet and logistics indicators</p></div></div>
                  <div className="fleet-status-list">
                    <StatusLine label="Available Vehicles" value={available} color="status-green" />
                    <StatusLine label="Vehicles On Trip" value={onTrip} color="status-blue" />
                    <StatusLine label="In Maintenance" value={maintenance} color="status-orange" />
                    <StatusLine label="Delivered Shipments" value={delivered} color="status-green" />
                    <StatusLine label="In Transit Shipments" value={inTransit} color="status-blue" />
                    <StatusLine label="Pending Shipments" value={pending} color="status-orange" />
                  </div>
                </div>
              </section>

              <section className="panel table-panel" style={{ marginTop: '20px' }}>
                <div className="panel-header"><div><h3>Driver Performance</h3><p>Driver assignment, availability and delivery activity</p></div></div>
                <div className="table-wrap">
                  <table>
                    <thead><tr><th>DRIVER</th><th>ASSIGNED VEHICLE</th><th>STATUS</th><th>SHIPMENTS</th><th>DELIVERED</th></tr></thead>
                    <tbody>
                      {drivers.map(d => {
                        const assigned = vehicles.find(v => v.driver === d.name)
                        const driverShipments = shipments.filter(s => s.driver === d.name)
                        const driverDelivered = driverShipments.filter(s => s.status === 'Delivered').length
                        return (
                          <tr key={d.license}>
                            <td><strong>{d.name}</strong></td>
                            <td>{assigned ? assigned.id : 'Unassigned'}</td>
                            <td><StatusBadge status={d.status} /></td>
                            <td>{driverShipments.length}</td>
                            <td>{driverDelivered}</td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              </section>

              <section className="panel table-panel" style={{ marginTop: '20px' }}>
                <div className="panel-header"><div><h3>Shipment Analytics</h3><p>Delivery status distribution</p></div></div>
                <div className="fleet-status-list" style={{ padding: '20px' }}>
                  {shipmentStatuses.map(status => {
                    const count = shipments.filter(s => s.status === status).length
                    const percentage = totalShipments ? Math.round((count / totalShipments) * 100) : 0
                    return (
                      <div key={status} style={{ marginBottom: '14px' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '6px' }}><strong>{status}</strong><span>{count} ({percentage}%)</span></div>
                        <div style={{ height: '9px', background: '#e5e7eb', borderRadius: '10px', overflow: 'hidden' }}>
                          <div style={{ width: `${percentage}%`, height: '100%', background: '#3b82f6', borderRadius: '10px' }} />
                        </div>
                      </div>
                    )
                  })}
                </div>
              </section>
            </>
          )}

          {/* MILESTONE 3 TASK 5 - FLEET PERFORMANCE DASHBOARD */}
          {active === 'Fleet Performance' && (
            <>
              <section className="stats-grid">
                <StatCard title="Fleet Availability" value={`${activeFleetRate}%`} change="Operational vehicles" note={`${available + onTrip} of ${vehicles.length} vehicles`} icon="▣" color="blue" />
                <StatCard title="Average Fuel Level" value={`${averageFuelLevel}%`} change="Fleet fuel average" note="based on recorded vehicle fuel" icon="⛽" color="green" />
                <StatCard title="Vehicles On Trip" value={onTrip} change="Currently active" note="vehicles assigned to trips" icon="↗" color="purple" />
                <StatCard title="Vehicles in Maintenance" value={maintenance} change="Service required" note="currently unavailable" icon="⚙" color="orange" />
              </section>

              <section className="middle-grid" style={{ marginTop: '20px' }}>
                <div className="panel fleet-panel">
                  <div className="panel-header">
                    <div><h3>Fleet Performance Summary</h3><p>Current operational condition of the fleet</p></div>
                  </div>
                  <div className="fleet-status-list">
                    <StatusLine label="Available Vehicles" value={available} color="status-green" />
                    <StatusLine label="Vehicles On Trip" value={onTrip} color="status-blue" />
                    <StatusLine label="Vehicles in Maintenance" value={maintenance} color="status-orange" />
                    <StatusLine label="Average Fuel Level" value={`${averageFuelLevel}%`} color="status-green" />
                  </div>
                </div>

                <div className="panel fleet-panel">
                  <div className="panel-header">
                    <div><h3>Top Performing Vehicle</h3><p>Based on current status and fuel level</p></div>
                  </div>
                  {bestPerformingVehicle ? (
                    <div style={{ padding: '20px' }}>
                      <h2 style={{ margin: '0 0 8px' }}>{bestPerformingVehicle.id}</h2>
                      <p style={{ margin: '0 0 12px', color: '#64748b' }}>{bestPerformingVehicle.name}</p>
                      <strong>{bestPerformingVehicle.performanceScore}/100 Performance Score</strong>
                      <p style={{ marginBottom: 0 }}>Driver: {bestPerformingVehicle.driver}</p>
                      <p style={{ marginBottom: 0 }}>Status: {bestPerformingVehicle.status} · Fuel: {bestPerformingVehicle.fuel}%</p>
                    </div>
                  ) : (
                    <p style={{ padding: '20px' }}>No vehicle performance data available.</p>
                  )}
                </div>
              </section>

              <section className="panel table-panel" style={{ marginTop: '20px' }}>
                <div className="panel-header">
                  <div><h3>Vehicle-wise Performance</h3><p>Monitor fuel level, operational status and performance score</p></div>
                </div>
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr><th>VEHICLE</th><th>DRIVER</th><th>STATUS</th><th>FUEL LEVEL</th><th>PERFORMANCE SCORE</th><th>PERFORMANCE</th></tr>
                    </thead>
                    <tbody>
                      {vehiclePerformance.map(v => (
                        <tr key={v.id}>
                          <td><strong>{v.id}</strong><br /><small>{v.name}</small></td>
                          <td>{v.driver}</td>
                          <td><StatusBadge status={v.status} /></td>
                          <td>
                            <div className="fuel-cell">
                              <div className="fuel-track">
                                <div className={`fuel-fill ${v.fuel < 30 ? 'low' : ''}`} style={{ width: `${v.fuel}%` }} />
                              </div>
                              <span>{v.fuel}%</span>
                            </div>
                          </td>
                          <td><strong>{v.performanceScore}/100</strong></td>
                          <td>{v.status === 'Maintenance' ? 'Needs Service' : v.performanceScore >= 85 ? 'Excellent' : v.performanceScore >= 70 ? 'Good' : 'Monitor'}</td>
                        </tr>
                      ))}
                      {vehiclePerformance.length === 0 && (
                        <tr><td colSpan="6" className="empty-row">No vehicle records available.</td></tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </section>

              <section className="panel table-panel" style={{ marginTop: '20px' }}>
                <div className="panel-header">
                  <div><h3>Performance Insights</h3><p>Suggested operational attention based on current fleet data</p></div>
                </div>
                <div style={{ padding: '20px', display: 'grid', gap: '12px' }}>
                  <p style={{ margin: 0 }}>• {lowFuel} vehicle(s) have low fuel levels below 30%.</p>
                  <p style={{ margin: 0 }}>• {maintenance} vehicle(s) are currently in maintenance.</p>
                  <p style={{ margin: 0 }}>• {available} vehicle(s) are available for new assignments.</p>
                  <p style={{ margin: 0 }}>• {onTrip} vehicle(s) are currently on trip.</p>
                </div>
              </section>
            </>
          )}

          {/* MILESTONE 3 TASK 6 - FUEL MONITORING ANALYTICS */}
          {active === 'Fuel & Expenses' && (
            <>
              <section className="stats-grid">
                <StatCard title="Total Fuel Recorded" value={`${totalFuelLitres.toLocaleString('en-IN')} L`} change="From fuel entries" note="recorded consumption" icon="⛽" color="orange" />
                <StatCard title="Total Fuel Expenses" value={`₹${totalFuelCost.toLocaleString('en-IN')}`} change="Recorded amount" note="fuel purchase cost" icon="₹" color="green" />
                <StatCard title="Average Cost / Litre" value={`₹${averageFuelPrice.toFixed(2)}`} change="Calculated average" note="cost divided by litres" icon="↗" color="blue" />
                <StatCard title="Low Fuel Vehicles" value={lowFuelVehicles.length} change="Fuel alert" note="below 30% fuel" icon="⚠" color="purple" />
              </section>

              <section className="middle-grid" style={{ marginTop: '20px' }}>
                <div className="panel fleet-panel">
                  <div className="panel-header">
                    <div><h3>Vehicle-wise Fuel Monitoring</h3><p>Current fuel level across the fleet</p></div>
                  </div>
                  <div style={{ padding: '20px' }}>
                    {vehicles.map(v => (
                      <div key={v.id} style={{ marginBottom: '18px' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', gap: '12px', marginBottom: '7px' }}>
                          <strong>{v.id} · {v.name}</strong>
                          <span>{v.fuel}%</span>
                        </div>
                        <div className="fuel-track">
                          <div className={`fuel-fill ${v.fuel < 30 ? 'low' : ''}`} style={{ width: `${Math.max(0, Math.min(100, Number(v.fuel) || 0))}%` }} />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="panel fleet-panel">
                  <div className="panel-header">
                    <div><h3>Low Fuel Alerts</h3><p>Vehicles with fuel below 30%</p></div>
                  </div>
                  <div className="fleet-status-list" style={{ padding: '20px' }}>
                    {lowFuelVehicles.length ? lowFuelVehicles.map(v => (
                      <div key={v.id} className="status-line">
                        <span><i className="legend-dot status-orange"></i>{v.id} · {v.name}</span>
                        <strong>{v.fuel}%</strong>
                      </div>
                    )) : <p>All vehicles have sufficient recorded fuel levels.</p>}
                  </div>
                </div>
              </section>

              <section className="panel table-panel" style={{ marginTop: '20px' }}>
                <div className="panel-header">
                  <div><h3>Fuel Entry History ({fuelRecords.length})</h3><p>Fuel purchases recorded for fleet vehicles</p></div>
                </div>
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr><th>DATE</th><th>VEHICLE</th><th>FUEL (L)</th><th>TOTAL COST</th><th>COST / LITRE</th><th>ODOMETER</th></tr>
                    </thead>
                    <tbody>
                      {fuelRecords.map(record => (
                        <tr key={record.id}>
                          <td>{record.date}</td>
                          <td><strong>{record.vehicle}</strong><br /><small>{record.vehicleName}</small></td>
                          <td>{record.litres.toLocaleString('en-IN')}</td>
                          <td>₹{record.cost.toLocaleString('en-IN')}</td>
                          <td>₹{(record.cost / record.litres).toFixed(2)}</td>
                          <td>{record.odometer.toLocaleString('en-IN')} km</td>
                        </tr>
                      ))}
                      {fuelRecords.length === 0 && (
                        <tr><td colSpan="6" className="empty-row">No fuel entries yet. Click “Add Fuel Entry” to record a fuel purchase.</td></tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </section>
            </>
          )}

          {/* MILESTONE 3 TASK 7 - BACKGROUND JOBS DEMO */}
          {active === 'Background Jobs' && (
            <>
              <section className="stats-grid">
                <StatCard title="Total Jobs" value={jobRecords.length} change="Job records" note="background job history" icon="⚙" color="blue" />
                <StatCard title="Pending Jobs" value={pendingJobsCount} change="Waiting to run" note="scheduled job queue" icon="◷" color="orange" />
                <StatCard title="Completed Jobs" value={completedJobsCount} change="Successful demo runs" note="completed job records" icon="✓" color="green" />
                <StatCard title="Failed Jobs" value={failedJobsCount} change="Requires attention" note="failed job records" icon="⚠" color="purple" />
              </section>

              <section className="middle-grid" style={{ marginTop: '20px' }}>
                <div className="panel fleet-panel">
                  <div className="panel-header">
                    <div>
                      <h3>Maintenance Reminders</h3>
                      <p>Reminder summary based on saved maintenance records</p>
                    </div>
                  </div>
                  <div className="fleet-status-list" style={{ padding: '20px' }}>
                    <StatusLine label="Overdue services" value={overdueMaintenance.length} color="status-orange" />
                    <StatusLine label="Upcoming services" value={upcomingMaintenance.length} color="status-blue" />
                    <StatusLine label="Pending maintenance" value={pendingMaintenance.length} color="status-orange" />
                    <StatusLine label="Active alerts" value={maintenanceAlerts.length} color="status-green" />
                  </div>
                  <div style={{ padding: '0 20px 20px' }}>
                    <button className="primary-btn" onClick={() => runBackgroundJob('Maintenance Reminder Check', 'Maintenance Alert')}>
                      Run Maintenance Reminder
                    </button>
                  </div>
                </div>

                <div className="panel fleet-panel">
                  <div className="panel-header">
                    <div>
                      <h3>Scheduled Jobs</h3>
                      <p>Demo schedule for automated fleet activities</p>
                    </div>
                  </div>
                  <div className="fleet-status-list" style={{ padding: '20px' }}>
                    <StatusLine label="Maintenance reminder" value="09:00 AM daily" color="status-blue" />
                    <StatusLine label="Service alert check" value="09:30 AM daily" color="status-orange" />
                    <StatusLine label="Fleet report" value="On demand" color="status-green" />
                  </div>
                  <div style={{ padding: '0 20px 20px' }}>
                    <button className="primary-btn" onClick={() => runBackgroundJob('Scheduled Maintenance Alerts', 'Scheduled')}>
                      Run Scheduled Alerts
                    </button>
                  </div>
                </div>
              </section>

              <section className="panel table-panel" style={{ marginTop: '20px' }}>
                <div className="panel-header">
                  <div>
                    <h3>Background Job History ({jobRecords.length})</h3>
                    <p>Monitor scheduled tasks and manual demo executions</p>
                  </div>
                  <button className="primary-btn" onClick={() => runBackgroundJob('Fleet Operations Report', 'Report')}>
                    Generate Fleet Report
                  </button>
                </div>
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr><th>JOB NAME</th><th>TYPE</th><th>SCHEDULE / LAST RUN</th><th>STATUS</th></tr>
                    </thead>
                    <tbody>
                      {jobRecords.map(job => (
                        <tr key={job.id}>
                          <td><strong>{job.name}</strong></td>
                          <td>{job.type}</td>
                          <td>{job.schedule}</td>
                          <td><StatusBadge status={job.status} /></td>
                        </tr>
                      ))}
                      {jobRecords.length === 0 && (
                        <tr><td colSpan="4" className="empty-row">No background jobs available.</td></tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </section>

              <section className="panel table-panel" style={{ marginTop: '20px' }}>
                <div className="panel-header">
                  <div>
                    <h3>Maintenance Alert Queue</h3>
                    <p>Vehicles that need service attention</p>
                  </div>
                </div>
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr><th>VEHICLE</th><th>SERVICE</th><th>NEXT SERVICE</th><th>REMINDER</th><th>STATUS</th></tr>
                    </thead>
                    <tbody>
                      {maintenanceAlerts.map(record => (
                        <tr key={record.id}>
                          <td><strong>{record.vehicle}</strong><br /><small>{record.vehicleName}</small></td>
                          <td>{record.category}</td>
                          <td>{record.nextServiceDate || 'Not set'}</td>
                          <td>{getMaintenanceReminder(record.nextServiceDate)}</td>
                          <td>{record.status}</td>
                        </tr>
                      ))}
                      {maintenanceAlerts.length === 0 && (
                        <tr><td colSpan="5" className="empty-row">No maintenance alerts. Add maintenance records to populate this queue.</td></tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </section>
              <p className="subtitle" style={{ marginTop: '14px' }}>
                Demo note: These controls update the dashboard job history locally. Actual Celery workers and Redis scheduling are not connected in this demo.
              </p>
            </>
          )}

          <footer className="footer">
            © 2026 FleetFlow Logistics Management
            <span>Built for smarter fleet operations.</span>
          </footer>
        </div>
      </main>

      {/* MILESTONE 3 TASK 6 - ADD FUEL ENTRY MODAL */}
      {showFuelForm && (
        <div className="modal-backdrop" onClick={() => setShowFuelForm(false)}>
          <form className="vehicle-form" onClick={e => e.stopPropagation()} onSubmit={addFuelEntry}>
            <div className="form-header">
              <h2>Add Fuel Entry</h2>
              <button type="button" onClick={() => setShowFuelForm(false)}>✕</button>
            </div>
            <label>
              Select Vehicle
              <select required value={fuelVehicle} onChange={e => setFuelVehicle(e.target.value)}>
                {vehicles.map(v => <option key={v.id} value={v.id}>{v.id} - {v.name}</option>)}
              </select>
            </label>
            <label>
              Fuel Date
              <input type="date" required value={fuelDate} onChange={e => setFuelDate(e.target.value)} />
            </label>
            <label>
              Fuel Quantity (Litres)
              <input type="number" min="0.01" step="0.01" required placeholder="e.g. 50" value={fuelLitres} onChange={e => setFuelLitres(e.target.value)} />
            </label>
            <label>
              Total Fuel Cost (₹)
              <input type="number" min="0" step="0.01" required placeholder="e.g. 5000" value={fuelCost} onChange={e => setFuelCost(e.target.value)} />
            </label>
            <label>
              Odometer Reading (km)
              <input type="number" min="0" step="1" required placeholder="e.g. 45200" value={fuelOdometer} onChange={e => setFuelOdometer(e.target.value)} />
            </label>
            <label>
              Fuel Level After Refuelling (%) - Optional
              <input type="number" min="0" max="100" step="1" placeholder="e.g. 85" value={fuelLevelAfter} onChange={e => setFuelLevelAfter(e.target.value)} />
            </label>
            <div className="form-actions">
              <button type="button" className="cancel-btn" onClick={() => setShowFuelForm(false)}>Cancel</button>
              <button className="primary-btn" type="submit">Save Fuel Entry</button>
            </div>
          </form>
        </div>
      )}

      {/* ADD MAINTENANCE MODAL */}
      {showMaintenanceForm && (
        <div className="modal-backdrop" onClick={() => setShowMaintenanceForm(false)}>
          <form className="vehicle-form" onClick={e => e.stopPropagation()} onSubmit={addMaintenance}>
            <div className="form-header">
              <h2>Add Maintenance Record</h2>
              <button type="button" onClick={() => setShowMaintenanceForm(false)}>✕</button>
            </div>
            <label>
              Select Vehicle
              <select required value={maintenanceVehicle} onChange={e => setMaintenanceVehicle(e.target.value)}>
                {vehicles.map(v => <option key={v.id} value={v.id}>{v.id} - {v.name}</option>)}
              </select>
            </label>
            <label>
              Maintenance Category
              <select value={maintenanceCategory} onChange={e => setMaintenanceCategory(e.target.value)}>
                <option>Oil Change</option>
                <option>Tire Replacement</option>
                <option>Engine Service</option>
                <option>Brake Service</option>
                              </select>
            </label>
            <label>
              Service Date
              <input type="date" required value={serviceDate} onChange={e => setServiceDate(e.target.value)} />
            </label>
            <label>
              Next Service Date
              <input type="date" required min={serviceDate || undefined} value={nextServiceDate} onChange={e => setNextServiceDate(e.target.value)} />
            </label>
            <label>
              Maintenance Cost (₹)
              <input type="number" min="0" step="0.01" required placeholder="e.g. 2500" value={maintenanceCost} onChange={e => setMaintenanceCost(e.target.value)} />
            </label>
            <label>
              Service Status
              <select value={maintenanceStatus} onChange={e => setMaintenanceStatus(e.target.value)}>
                <option>Pending</option>
                <option>In Progress</option>
                <option>Completed</option>
              </select>
            </label>
                        <label>
              Inspection Date
              <input
                type="date"
                value={inspectionDate}
                onChange={e => setInspectionDate(e.target.value)}
              />
            </label>

            <label>
              Inspection Result
              <select
                value={inspectionStatus}
                onChange={e => setInspectionStatus(e.target.value)}
              >
                <option>Passed</option>
                <option>Failed</option>
                <option>Needs Attention</option>
              </select>
            </label>

            <label>
              Inspection Notes
              <input
                type="text"
                placeholder="Enter inspection notes"
                value={inspectionNotes}
                onChange={e => setInspectionNotes(e.target.value)}
              />
            </label>
            <div className="form-actions">
              <button type="button" className="cancel-btn" onClick={() => setShowMaintenanceForm(false)}>Cancel</button>
              <button className="primary-btn" type="submit">Save Maintenance</button>
            </div>
          </form>
        </div>
      )}

      {/* ADD SHIPMENT MODAL */}
      {showShipmentForm && (
        <div className="modal-backdrop" onClick={() => setShowShipmentForm(false)}>
          <form className="vehicle-form" onClick={e => e.stopPropagation()} onSubmit={addShipment}>
            <div className="form-header">
              <h2>Add New Shipment</h2>
              <button type="button" onClick={() => setShowShipmentForm(false)}>✕</button>
            </div>
            <label>
              Origin / Pickup Location
              <input required placeholder="e.g. Hyderabad" value={shipmentFrom} onChange={e => setShipmentFrom(e.target.value)} />
            </label>
            <label>
              Destination
              <input required placeholder="e.g. Vijayawada" value={shipmentTo} onChange={e => setShipmentTo(e.target.value)} />
            </label>
            <label>
              Driver
              <select value={shipmentDriver} onChange={e => setShipmentDriver(e.target.value)}>
                <option value="">Unassigned</option>
                {drivers.map(d => <option key={d.license} value={d.name}>{d.name}</option>)}
              </select>
            </label>
            <label>
              Initial Status
              <select value={shipmentStatus} onChange={e => setShipmentStatus(e.target.value)}>
                {shipmentStatuses.map(status => <option key={status}>{status}</option>)}
              </select>
            </label>
            <div className="form-actions">
              <button type="button" className="cancel-btn" onClick={() => setShowShipmentForm(false)}>Cancel</button>
              <button className="primary-btn" type="submit">Create Shipment</button>
            </div>
          </form>
        </div>
      )}

      {/* ADD VEHICLE MODAL */}
      {showForm && (
        <div className="modal-backdrop" onClick={() => setShowForm(false)}>
          <form className="vehicle-form" onClick={e => e.stopPropagation()} onSubmit={addVehicle}>
            <div className="form-header">
              <h2>Add New Vehicle</h2>
              <button type="button" onClick={() => setShowForm(false)}>✕</button>
            </div>
            <label>
              Vehicle Name
              <input required placeholder="e.g. Tata Prima" value={vehicleName} onChange={e => setVehicleName(e.target.value)} />
            </label>
            <label>
              Vehicle Type
              <select value={vehicleType} onChange={e => setVehicleType(e.target.value)}>
                <option>Truck</option><option>Van</option><option>Car</option><option>Trailer</option>
              </select>
            </label>
            <label>
              Driver Name
              <input placeholder="Driver name (optional)" value={vehicleDriver} onChange={e => setVehicleDriver(e.target.value)} />
            </label>
            <label>
              Status
              <select value={vehicleStatus} onChange={e => setVehicleStatus(e.target.value)}>
                <option>Available</option><option>On Trip</option><option>Maintenance</option>
              </select>
            </label>
            <div className="form-actions">
              <button type="button" className="cancel-btn" onClick={() => setShowForm(false)}>Cancel</button>
              <button className="primary-btn" type="submit">Add Vehicle</button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}

function StatCard({ title, value, change, note, icon, color }) {
  return (
    <div className="stat-card">
      <div className="stat-top">
        <span>{title}</span>
        <div className={`stat-icon ${color}`}>{icon}</div>
      </div>
      <h2>{value}</h2>
      <div className="stat-bottom"><span className="trend">{change}</span><span>{note}</span></div>
    </div>
  )
}

function StatusLine({ label, value, color }) {
  return (
    <div className="status-line">
      <span><i className={`legend-dot ${color}`}></i>{label}</span>
      <strong>{value}</strong>
    </div>
  )
}

function StatusBadge({ status }) {
  const cls =
    status === 'Available' || status === 'Delivered'
      ? 'badge-green'
      : status === 'On Trip' || status === 'In Transit'
      ? 'badge-blue'
      : status === 'Maintenance' || status === 'Delayed'
      ? 'badge-orange'
      : status === 'Cancelled'
      ? 'badge-gray'
      : 'badge-gray'

  return <span className={`status-badge ${cls}`}>{status}</span>
}

function VehicleTable({ vehicles }) {
  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr><th>VEHICLE</th><th>TYPE</th><th>DRIVER</th><th>STATUS</th><th>FUEL</th></tr>
        </thead>
        <tbody>
          {vehicles.length ? vehicles.map(v => (
            <tr key={v.id}>
              <td>
                <div className="vehicle-cell">
                  <div className="vehicle-avatar">▣</div>
                  <div><strong>{v.name}</strong><span>{v.id}</span></div>
                </div>
              </td>
              <td>{v.type}</td>
              <td>{v.driver}</td>
              <td><StatusBadge status={v.status} /></td>
              <td>
                <div className="fuel-cell">
                  <div className="fuel-track">
                    <div className={`fuel-fill ${v.fuel < 30 ? 'low' : ''}`} style={{ width: `${v.fuel}%` }}></div>
                  </div>
                  <span>{v.fuel}%</span>
                </div>
              </td>
            </tr>
          )) : (
            <tr><td colSpan="5" className="empty-row">No vehicles found.</td></tr>
          )}
        </tbody>
      </table>
    </div>
  )
}

export default App
