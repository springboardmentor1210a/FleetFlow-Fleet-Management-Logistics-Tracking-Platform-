
import { useState, useEffect, useCallback, useMemo } from 'react'
import './Reports.css'

const API = 'https://fleetflow-fleet-management-logistics.onrender.com'

function Reports() {
  const [report, setReport] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [period, setPeriod] = useState('All')
  const [fuelRecords, setFuelRecords] = useState([])

  const fetchReports = useCallback(async () => {
    try {
      setLoading(true)
      setError('')

      const token = localStorage.getItem('access_token')

      if (!token) {
        throw new Error('Please log in again.')
      }

      const headers = {
        Authorization: `Bearer ${token}`
      }

      const response = await fetch(`${API}/reports/`, { headers })

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}))
        throw new Error(errorData.detail || 'Unable to load reports.')
      }

      const data = await response.json()
      setReport(data)

      // Fuel reports are available to Administrators and Fleet Managers.
      if (
        data.role === 'Administrator' ||
        data.role === 'Fleet Manager'
      ) {
        const fuelResponse = await fetch(`${API}/fuel/`, { headers })

        if (!fuelResponse.ok) {
          const fuelError = await fuelResponse.json().catch(() => ({}))
          throw new Error(
            fuelError.detail || 'Unable to load fuel records.'
          )
        }

        const fuelData = await fuelResponse.json()

        setFuelRecords(
          Array.isArray(fuelData.fuel_records)
            ? fuelData.fuel_records
            : []
        )
      } else {
        setFuelRecords([])
      }
    } catch (err) {
      setError(err.message || 'Unable to load reports.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchReports()
  }, [fetchReports])

  const formatCurrency = value =>
    new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      maximumFractionDigits: 2
    }).format(Number(value) || 0)

  const formatNumber = value =>
    Number(value || 0).toLocaleString('en-IN', {
      maximumFractionDigits: 2
    })

  const isWithinPeriod = useCallback(dateValue => {
    if (period === 'All') return true
    if (!dateValue) return false

    const date = new Date(dateValue)

    if (Number.isNaN(date.getTime())) return false

    const now = new Date()
    const start = new Date()

    if (period === 'Today') {
      start.setHours(0, 0, 0, 0)
    } else if (period === 'This Week') {
      start.setDate(now.getDate() - 6)
      start.setHours(0, 0, 0, 0)
    } else if (period === 'This Month') {
      start.setDate(1)
      start.setHours(0, 0, 0, 0)
    }

    return date >= start && date <= now
  }, [period])

  const assignments = report?.assignments || []
  const vehicles = report?.vehicles || []
  const maintenance = report?.maintenance || []
  const driverPerformance = report?.driver_performance || []

  const vehicleNumber = item =>
    item.vehicle_number ||
    item.registration_number ||
    item.vehicle_registration ||
    vehicles.find(
      vehicle => Number(vehicle.id) === Number(item.vehicle_id)
    )?.registration_number ||
    'Unknown'

  const filteredAssignments = useMemo(
    () => assignments.filter(item =>
      isWithinPeriod(item.assignment_date)
    ),
    [assignments, isWithinPeriod]
  )

  const filteredMaintenance = useMemo(
    () => maintenance.filter(item =>
      isWithinPeriod(item.service_date)
    ),
    [maintenance, isWithinPeriod]
  )

  const filteredFuelRecords = useMemo(
    () => fuelRecords.filter(item =>
      isWithinPeriod(item.fuel_date)
    ),
    [fuelRecords, isWithinPeriod]
  )

  // Vehicles are current fleet records. They are not date-filtered
  // because the report API does not provide vehicle creation dates.
  const filteredVehicles = vehicles

  const tripCount = filteredAssignments.length

  const delivered = filteredAssignments.filter(
    item => item.trip_status === 'Delivered'
  ).length

  const inTransit = filteredAssignments.filter(
    item => item.trip_status === 'In Transit'
  ).length

  const assigned = filteredAssignments.filter(
    item => item.trip_status === 'Assigned'
  ).length

  const cancelled = filteredAssignments.filter(
    item => item.trip_status === 'Cancelled'
  ).length

  const completionRate = tripCount
    ? (delivered / tripCount) * 100
    : 0

  const vehicleStatuses = [
    {
      label: 'Available',
      value: filteredVehicles.filter(
        item => item.status === 'Available'
      ).length,
      color: '#16a34a'
    },
    {
      label: 'Assigned',
      value: filteredVehicles.filter(
        item => item.status === 'Assigned'
      ).length,
      color: '#2563eb'
    },
    {
      label: 'Under Maintenance',
      value: filteredVehicles.filter(
        item => item.status === 'Under Maintenance'
      ).length,
      color: '#ea580c'
    }
  ]

  const tripStatuses = [
    { label: 'Assigned', value: assigned, color: '#2563eb' },
    { label: 'In Transit', value: inTransit, color: '#ea580c' },
    { label: 'Delivered', value: delivered, color: '#16a34a' },
    { label: 'Cancelled', value: cancelled, color: '#dc2626' }
  ]

  const maintenanceStatuses = [
    {
      label: 'Scheduled',
      value: filteredMaintenance.filter(
        item => item.status === 'Scheduled'
      ).length,
      color: '#2563eb'
    },
    {
      label: 'In Progress',
      value: filteredMaintenance.filter(
        item => item.status === 'In Progress'
      ).length,
      color: '#ea580c'
    },
    {
      label: 'Completed',
      value: filteredMaintenance.filter(
        item => item.status === 'Completed'
      ).length,
      color: '#16a34a'
    },
    {
      label: 'Cancelled',
      value: filteredMaintenance.filter(
        item => item.status === 'Cancelled'
      ).length,
      color: '#dc2626'
    }
  ]

  const totalMaintenanceCost = filteredMaintenance
    .filter(item => item.status !== 'Cancelled')
    .reduce(
      (total, item) => total + (Number(item.cost) || 0),
      0
    )

  const totalFuelQuantity = filteredFuelRecords.reduce(
    (total, item) => total + (Number(item.quantity) || 0),
    0
  )

  const totalFuelCost = filteredFuelRecords.reduce(
    (total, item) => total + (Number(item.cost) || 0),
    0
  )

  const fuelSummary = {
    total_records: filteredFuelRecords.length,
    total_quantity: totalFuelQuantity,
    total_cost: totalFuelCost,
    average_cost_per_litre: totalFuelQuantity
      ? totalFuelCost / totalFuelQuantity
      : 0
  }

  const fuelByVehicle = useMemo(() => {
    const grouped = {}

    filteredFuelRecords.forEach(record => {
      const key = record.vehicle_id

      if (!grouped[key]) {
        grouped[key] = {
          vehicle_id: record.vehicle_id,
          vehicle_number: vehicleNumber(record),
          total_records: 0,
          total_quantity: 0,
          total_cost: 0
        }
      }

      grouped[key].total_records += 1
      grouped[key].total_quantity += Number(record.quantity) || 0
      grouped[key].total_cost += Number(record.cost) || 0
    })

    return Object.values(grouped)
  }, [filteredFuelRecords, vehicles])

  const fuelByType = useMemo(() => {
    const grouped = {}

    filteredFuelRecords.forEach(record => {
      const type = record.fuel_type || 'Unknown'

      if (!grouped[type]) {
        grouped[type] = {
          fuel_type: type,
          total_records: 0,
          total_quantity: 0,
          total_cost: 0
        }
      }

      grouped[type].total_records += 1
      grouped[type].total_quantity += Number(record.quantity) || 0
      grouped[type].total_cost += Number(record.cost) || 0
    })

    return Object.values(grouped)
  }, [filteredFuelRecords])

  const fleetUtilization = {
    total_vehicles: vehicles.length,
    available_vehicles: vehicleStatuses[0].value,
    assigned_vehicles: vehicleStatuses[1].value,
    maintenance_vehicles: vehicleStatuses[2].value,
    utilization_percentage: vehicles.length
      ? (vehicleStatuses[1].value / vehicles.length) * 100
      : 0
  }

  const adminSummaryItems = [
    {
      label: 'Total Vehicles',
      value: vehicles.length,
      icon: '🚛'
    },
    {
      label: 'Total Drivers',
      value: report?.summary?.find(
        item => item.label === 'Total Drivers'
      )?.value ?? 0,
      icon: '👨‍✈️'
    },
    {
      label: 'Total Assignments',
      value: tripCount,
      icon: '📋'
    },
    {
      label: 'Delivered Trips',
      value: delivered,
      icon: '✅'
    },
    {
      label: 'In Transit',
      value: inTransit,
      icon: '🚚'
    },
    {
      label: 'Cancelled Trips',
      value: cancelled,
      icon: '❌'
    },
    {
      label: 'Maintenance Records',
      value: filteredMaintenance.length,
      icon: '🔧'
    },
    {
      label: 'Maintenance Cost',
      value: totalMaintenanceCost,
      icon: '₹',
      currency: true
    }
  ]

  const summaryItems =
    report?.role === 'Administrator' ||
    report?.role === 'Fleet Manager'
      ? adminSummaryItems
      : (report?.summary || []).map(item => ({
          ...item,
          icon: '📊',
          currency: item.label === 'Maintenance Cost'
        }))

  const roleTitles = {
    Driver: 'My Trip Reports',
    Dispatcher: 'Dispatcher Reports',
    'Fleet Manager': 'Fleet Management Reports',
    Administrator: 'Administrator Reports'
  }

  const csvCell = value => {
    const safeValue = value === null || value === undefined
      ? ''
      : String(value)

    return `"${safeValue.replace(/"/g, '""')}"`
  }

  const downloadExcel = () => {
    const rows = []

    const addSection = (title, headers, data) => {
      rows.push([title])
      rows.push(headers)

      data.forEach(item => rows.push(item))
      rows.push([])
    }

    rows.push(['FLEETFLOW REPORT'])
    rows.push(['Role', report.role])
    rows.push(['Selected Period', period])
    rows.push(['Generated At', new Date().toLocaleString('en-IN')])
    rows.push([])

    addSection(
      'SUMMARY',
      ['Metric', 'Value'],
      summaryItems.map(item => [
        item.label,
        item.currency ? Number(item.value).toFixed(2) : item.value
      ])
    )

    if (
      report.role === 'Administrator' ||
      report.role === 'Fleet Manager'
    ) {
      addSection(
        'FLEET UTILIZATION',
        ['Metric', 'Value'],
        [
          ['Total Vehicles', fleetUtilization.total_vehicles],
          ['Available Vehicles', fleetUtilization.available_vehicles],
          ['Assigned Vehicles', fleetUtilization.assigned_vehicles],
          ['Under Maintenance', fleetUtilization.maintenance_vehicles],
          [
            'Utilization Percentage',
            `${fleetUtilization.utilization_percentage.toFixed(2)}%`
          ]
        ]
      )
    }

    addSection(
      'ASSIGNMENT RECORDS',
      [
        'Assignment ID',
        'Vehicle ID',
        'Vehicle Number',
        'Driver ID',
        'Driver Name',
        'Dispatcher ID',
        'Dispatcher Name',
        'Assignment Date',
        'Starting Location',
        'Destination',
        'Status',
        'Trip Status',
        'Completed At'
      ],
      filteredAssignments.map(item => [
        item.id,
        item.vehicle_id,
        vehicleNumber(item),
        item.driver_id,
        item.driver_name,
        item.created_by,
        item.dispatcher_name,
        item.assignment_date,
        item.starting_location,
        item.destination,
        item.status,
        item.trip_status,
        item.completed_at
      ])
    )

    if (
      report.role === 'Administrator' ||
      report.role === 'Fleet Manager'
    ) {
      addSection(
        'VEHICLE RECORDS',
        ['Vehicle ID', 'Registration Number', 'Vehicle Type', 'Status'],
        filteredVehicles.map(item => [
          item.id,
          item.registration_number,
          item.vehicle_type,
          item.status
        ])
      )

      addSection(
        'DRIVER PERFORMANCE',
        [
          'Driver ID',
          'Driver Name',
          'Total Trips',
          'Delivered',
          'In Transit',
          'Assigned',
          'Cancelled',
          'Completion Rate'
        ],
        driverPerformance.map(item => [
          item.driver_id,
          item.driver_name,
          item.total_trips,
          item.delivered,
          item.in_transit,
          item.assigned,
          item.cancelled,
          `${item.completion_rate}%`
        ])
      )

      addSection(
        'MAINTENANCE RECORDS',
        [
          'Maintenance ID',
          'Maintenance Number',
          'Vehicle ID',
          'Vehicle Number',
          'Status',
          'Cost',
          'Service Date'
        ],
        filteredMaintenance.map(item => [
          item.id,
          item.maintenance_number,
          item.vehicle_id,
          vehicleNumber(item),
          item.status,
          item.cost,
          item.service_date
        ])
      )

      addSection(
        'FUEL SUMMARY',
        ['Metric', 'Value'],
        [
          ['Total Fuel Records', fuelSummary.total_records],
          ['Total Fuel Quantity (Litres)', fuelSummary.total_quantity.toFixed(2)],
          ['Total Fuel Cost (INR)', fuelSummary.total_cost.toFixed(2)],
          [
            'Average Cost Per Litre (INR)',
            fuelSummary.average_cost_per_litre.toFixed(2)
          ]
        ]
      )

      addSection(
        'FUEL BY VEHICLE',
        [
          'Vehicle ID',
          'Vehicle Number',
          'Total Records',
          'Total Quantity (Litres)',
          'Total Cost (INR)'
        ],
        fuelByVehicle.map(item => [
          item.vehicle_id,
          item.vehicle_number,
          item.total_records,
          item.total_quantity.toFixed(2),
          item.total_cost.toFixed(2)
        ])
      )

      addSection(
        'FUEL BY TYPE',
        [
          'Fuel Type',
          'Total Records',
          'Total Quantity (Litres)',
          'Total Cost (INR)'
        ],
        fuelByType.map(item => [
          item.fuel_type,
          item.total_records,
          item.total_quantity.toFixed(2),
          item.total_cost.toFixed(2)
        ])
      )

      addSection(
        'INDIVIDUAL FUEL RECORDS',
        [
          'Fuel Record ID',
          'Vehicle ID',
          'Vehicle Number',
          'Assignment ID',
          'Fuel Date',
          'Fuel Type',
          'Quantity (Litres)',
          'Cost (INR)',
          'Odometer Reading',
          'Fuel Station',
          'Notes'
        ],
        filteredFuelRecords.map(item => [
          item.id,
          item.vehicle_id,
          vehicleNumber(item),
          item.assignment_id,
          item.fuel_date,
          item.fuel_type,
          item.quantity,
          item.cost,
          item.odometer_reading,
          item.fuel_station,
          item.notes
        ])
      )
    }

    const csvContent =
      '\uFEFF' +
      rows.map(row => row.map(csvCell).join(',')).join('\r\n')

    const blob = new Blob(
      [csvContent],
      { type: 'text/csv;charset=utf-8;' }
    )

    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')

    link.href = url
    link.download = `FleetFlow_Report_${period.replaceAll(' ', '_')}.csv`

    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)

    URL.revokeObjectURL(url)
  }

  const downloadPDF = () => {
    window.print()
  }

  if (loading) {
    return (
      <div className="reports-loading">
        Loading reports from database...
      </div>
    )
  }

  if (error) {
    return (
      <div className="reports-error">
        <p>{error}</p>
        <button onClick={fetchReports}>
          Try Again
        </button>
      </div>
    )
  }

  if (!report) return null

  const SummaryCards = () => (
    <section className="report-summary">
      {summaryItems.map(item => (
        <div className="report-summary-card" key={item.label}>
          <span>{item.icon}</span>
          <p>{item.label}</p>
          <h2>
            {item.currency
              ? formatCurrency(item.value)
              : formatNumber(item.value)}
          </h2>
          <small>Based on database records</small>
        </div>
      ))}
    </section>
  )

  const StatusChart = ({ title, description, data }) => {
    const total = data.reduce(
      (sum, item) => sum + item.value,
      0
    )

    let currentAngle = 0

    const gradientParts = data.map(item => {
      const percentage = total > 0
        ? (item.value / total) * 100
        : 0

      const start = currentAngle
      currentAngle += percentage

      return `${item.color} ${start}% ${currentAngle}%`
    })

    const background = total > 0
      ? `conic-gradient(${gradientParts.join(', ')})`
      : '#e5e7eb'

    return (
      <div className="report-card">
        <h3>{title}</h3>
        <p className="report-description">{description}</p>

        <div className="donut-layout">
          <div
            className="donut-chart"
            style={{ background }}
          >
            <div className="donut-center">
              <strong>{total}</strong>
              <span>Total</span>
            </div>
          </div>

          <div className="chart-legend">
            {data.map(item => (
              <div className="legend-item" key={item.label}>
                <span
                  className="legend-dot"
                  style={{ backgroundColor: item.color }}
                />
                <span>{item.label}</span>
                <strong>{item.value}</strong>
              </div>
            ))}
          </div>
        </div>

        {total === 0 && (
          <p className="report-empty-small">
            No records available yet.
          </p>
        )}
      </div>
    )
  }

  const BarChart = ({
    title,
    description,
    data,
    valueType = 'number'
  }) => {
    const maximum = Math.max(
      ...data.map(item => Number(item.value) || 0),
      1
    )

    return (
      <div className="report-card">
        <h3>{title}</h3>
        <p className="report-description">{description}</p>

        {data.length === 0 ? (
          <div className="report-empty">
            No records available.
          </div>
        ) : (
          <div className="bar-chart">
            {data.map((item, index) => (
              <div className="bar-row" key={`${item.label}-${index}`}>
                <span className="bar-label">{item.label}</span>

                <div className="bar-track">
                  <div
                    className="bar-fill"
                    style={{
                      width: `${((Number(item.value) || 0) / maximum) * 100}%`
                    }}
                  />
                </div>

                <strong className="bar-value">
                  {valueType === 'currency'
                    ? formatCurrency(item.value)
                    : formatNumber(item.value)}
                </strong>
              </div>
            ))}
          </div>
        )}
      </div>
    )
  }

  const DriverPerformance = () => (
    <div className="report-card">
      <h3>Driver-wise Performance</h3>
      <p className="report-description">
        Delivery and trip performance of registered drivers.
      </p>

      {driverPerformance.length === 0 ? (
        <div className="report-empty">
          No driver assignment records available.
        </div>
      ) : (
        <div className="report-table-wrapper">
          <table className="report-table">
            <thead>
              <tr>
                <th>Driver ID</th>
                <th>Driver</th>
                <th>Total Trips</th>
                <th>Delivered</th>
                <th>In Transit</th>
                <th>Cancelled</th>
                <th>Completion</th>
              </tr>
            </thead>

            <tbody>
              {driverPerformance.map(driver => (
                <tr key={driver.driver_id}>
                  <td>{driver.driver_id}</td>
                  <td>{driver.driver_name}</td>
                  <td>{driver.total_trips}</td>
                  <td>{driver.delivered}</td>
                  <td>{driver.in_transit}</td>
                  <td>{driver.cancelled}</td>
                  <td>{driver.completion_rate}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )

  const AssignmentTable = () => (
    <div className="report-card">
      <h3>Assignment Records</h3>
      <p className="report-description">
        Assignment IDs, vehicle details, drivers and delivery information.
      </p>

      {filteredAssignments.length === 0 ? (
        <div className="report-empty">
          No assignment records available for this period.
        </div>
      ) : (
        <div className="report-table-wrapper">
          <table className="report-table">
            <thead>
              <tr>
                <th>Assignment ID</th>
                <th>Vehicle ID</th>
                <th>Vehicle</th>
                <th>Driver ID</th>
                <th>Driver</th>
                <th>Dispatcher</th>
                <th>From</th>
                <th>Destination</th>
                <th>Trip Date</th>
                <th>Status</th>
                <th>Completed At</th>
              </tr>
            </thead>

            <tbody>
              {filteredAssignments.map(item => (
                <tr key={item.id}>
                  <td>{item.id}</td>
                  <td>{item.vehicle_id}</td>
                  <td>{vehicleNumber(item)}</td>
                  <td>{item.driver_id}</td>
                  <td>{item.driver_name || '-'}</td>
                  <td>{item.dispatcher_name || '-'}</td>
                  <td>{item.starting_location || '-'}</td>
                  <td>{item.destination || '-'}</td>
                  <td>{item.assignment_date || '-'}</td>
                  <td>{item.trip_status || item.status || '-'}</td>
                  <td>{item.completed_at || '-'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )

  const VehicleTable = () => (
    <div className="report-card">
      <h3>Vehicle Records</h3>
      <p className="report-description">
        Current registered fleet vehicles and their availability.
      </p>

      {filteredVehicles.length === 0 ? (
        <div className="report-empty">
          No vehicle records available.
        </div>
      ) : (
        <div className="report-table-wrapper">
          <table className="report-table">
            <thead>
              <tr>
                <th>Vehicle ID</th>
                <th>Registration Number</th>
                <th>Vehicle Type</th>
                <th>Status</th>
              </tr>
            </thead>

            <tbody>
              {filteredVehicles.map(item => (
                <tr key={item.id}>
                  <td>{item.id}</td>
                  <td>{item.registration_number || '-'}</td>
                  <td>{item.vehicle_type || '-'}</td>
                  <td>{item.status || '-'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )

  const MaintenanceTable = () => (
    <div className="report-card">
      <h3>Maintenance Records</h3>
      <p className="report-description">
        Maintenance history, service dates, costs and vehicle details.
      </p>

      {filteredMaintenance.length === 0 ? (
        <div className="report-empty">
          No maintenance records available for this period.
        </div>
      ) : (
        <div className="report-table-wrapper">
          <table className="report-table">
            <thead>
              <tr>
                <th>Maintenance ID</th>
                <th>Maintenance Number</th>
                <th>Vehicle ID</th>
                <th>Vehicle Number</th>
                <th>Status</th>
                <th>Cost</th>
                <th>Service Date</th>
              </tr>
            </thead>

            <tbody>
              {filteredMaintenance.map(item => (
                <tr key={item.id}>
                  <td>{item.id}</td>
                  <td>{item.maintenance_number || '-'}</td>
                  <td>{item.vehicle_id}</td>
                  <td>{vehicleNumber(item)}</td>
                  <td>{item.status || '-'}</td>
                  <td>{formatCurrency(item.cost)}</td>
                  <td>{item.service_date || '-'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )

  const FuelSummary = () => (
    <div className="report-card">
      <h3>Fuel Summary</h3>
      <p className="report-description">
        Fuel consumption and expenditure for the selected period.
      </p>

      <div className="fuel-summary-grid">
        <div className="fuel-summary-item">
          <span>Total Fuel Records</span>
          <strong>{formatNumber(fuelSummary.total_records)}</strong>
        </div>

        <div className="fuel-summary-item">
          <span>Total Fuel Quantity</span>
          <strong>{formatNumber(fuelSummary.total_quantity)} L</strong>
        </div>

        <div className="fuel-summary-item">
          <span>Total Fuel Cost</span>
          <strong>{formatCurrency(fuelSummary.total_cost)}</strong>
        </div>

        <div className="fuel-summary-item">
          <span>Average Cost Per Litre</span>
          <strong>
            {formatCurrency(fuelSummary.average_cost_per_litre)}
          </strong>
        </div>
      </div>

      {fuelRecords.length === 0 && (
        <p className="report-empty-small">
          No fuel records have been entered yet.
        </p>
      )}
    </div>
  )

  const FuelByVehicleTable = () => (
    <div className="report-card">
      <h3>Fuel Consumption by Vehicle</h3>
      <p className="report-description">
        Total fuel quantity and expenditure for each vehicle.
      </p>

      {fuelByVehicle.length === 0 ? (
        <div className="report-empty">
          No vehicle-wise fuel records available.
        </div>
      ) : (
        <div className="report-table-wrapper">
          <table className="report-table">
            <thead>
              <tr>
                <th>Vehicle ID</th>
                <th>Vehicle Number</th>
                <th>Fuel Records</th>
                <th>Quantity (Litres)</th>
                <th>Total Cost</th>
              </tr>
            </thead>

            <tbody>
              {fuelByVehicle.map(item => (
                <tr key={item.vehicle_id}>
                  <td>{item.vehicle_id}</td>
                  <td>{item.vehicle_number}</td>
                  <td>{item.total_records}</td>
                  <td>{formatNumber(item.total_quantity)}</td>
                  <td>{formatCurrency(item.total_cost)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )

  const FuelByTypeTable = () => (
    <div className="report-card">
      <h3>Fuel Consumption by Type</h3>
      <p className="report-description">
        Fuel usage and expenditure grouped by fuel type.
      </p>

      {fuelByType.length === 0 ? (
        <div className="report-empty">
          No fuel-type records available.
        </div>
      ) : (
        <div className="report-table-wrapper">
          <table className="report-table">
            <thead>
              <tr>
                <th>Fuel Type</th>
                <th>Fuel Records</th>
                <th>Quantity (Litres)</th>
                <th>Total Cost</th>
              </tr>
            </thead>

            <tbody>
              {fuelByType.map(item => (
                <tr key={item.fuel_type}>
                  <td>{item.fuel_type}</td>
                  <td>{item.total_records}</td>
                  <td>{formatNumber(item.total_quantity)}</td>
                  <td>{formatCurrency(item.total_cost)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )

  const FuelRecordsTable = () => (
    <div className="report-card">
      <h3>Individual Fuel Records</h3>
      <p className="report-description">
        Complete fuel transaction history with odometer readings.
      </p>

      {filteredFuelRecords.length === 0 ? (
        <div className="report-empty">
          No fuel records available for this period.
        </div>
      ) : (
        <div className="report-table-wrapper">
          <table className="report-table">
            <thead>
              <tr>
                <th>Fuel Record ID</th>
                <th>Vehicle ID</th>
                <th>Vehicle Number</th>
                <th>Assignment ID</th>
                <th>Fuel Date</th>
                <th>Fuel Type</th>
                <th>Quantity (L)</th>
                <th>Cost</th>
                <th>Odometer</th>
                <th>Fuel Station</th>
                <th>Notes</th>
              </tr>
            </thead>

            <tbody>
              {filteredFuelRecords.map(item => (
                <tr key={item.id}>
                  <td>{item.id}</td>
                  <td>{item.vehicle_id}</td>
                  <td>{vehicleNumber(item)}</td>
                  <td>{item.assignment_id ?? '-'}</td>
                  <td>{item.fuel_date || '-'}</td>
                  <td>{item.fuel_type || '-'}</td>
                  <td>{formatNumber(item.quantity)}</td>
                  <td>{formatCurrency(item.cost)}</td>
                  <td>{formatNumber(item.odometer_reading)}</td>
                  <td>{item.fuel_station || '-'}</td>
                  <td>{item.notes || '-'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )

  const isManager =
    report.role === 'Administrator' ||
    report.role === 'Fleet Manager'

  return (
    <div className="reports-page">
      <div className="reports-header">
        <div>
          <h1>{roleTitles[report.role] || 'Reports'}</h1>
          <p>
            Review operational records, performance and fleet activity.
          </p>
        </div>

        <div className="report-header-actions">
          <button
            className="report-refresh-button"
            onClick={fetchReports}
          >
            ↻ Refresh
          </button>
        </div>
      </div>

      <div className="report-filter-section">
        <div>
          <label htmlFor="report-period">Report Period</label>
          <select
            id="report-period"
            value={period}
            onChange={event => setPeriod(event.target.value)}
          >
            <option value="All">All Records</option>
            <option value="Today">Today</option>
            <option value="This Week">This Week</option>
            <option value="This Month">This Month</option>
          </select>
        </div>

        <p>
          Showing {period === 'All' ? 'all available' : period.toLowerCase()} records.
        </p>
      </div>

      <div className="report-export-section">
        <div>
          <h3>Export Reports</h3>
          <p>
            Download the displayed report or save it as a PDF.
          </p>
        </div>

        <div className="report-export-actions">
          <button
            className="report-excel-button"
            onClick={downloadExcel}
          >
            ↓ Export Excel (CSV)
          </button>

          <button
            className="report-pdf-button"
            onClick={downloadPDF}
          >
            ↓ Save as PDF
          </button>
        </div>
      </div>

      <SummaryCards />

      {isManager && (
        <>
          <section className="report-section">
            <div className="report-section-heading">
              <h2>Fleet Overview</h2>
              <p>Current vehicle availability and fleet utilization.</p>
            </div>

            <div className="report-grid">
              <StatusChart
                title="Vehicle Status"
                description="Current distribution of vehicles."
                data={vehicleStatuses}
              />

              <div className="report-card">
                <h3>Fleet Utilization</h3>
                <p className="report-description">
                  Current allocation of vehicles.
                </p>

                <div className="fuel-summary-grid">
                  <div className="fuel-summary-item">
                    <span>Total Vehicles</span>
                    <strong>{fleetUtilization.total_vehicles}</strong>
                  </div>

                  <div className="fuel-summary-item">
                    <span>Available</span>
                    <strong>{fleetUtilization.available_vehicles}</strong>
                  </div>

                  <div className="fuel-summary-item">
                    <span>Assigned</span>
                    <strong>{fleetUtilization.assigned_vehicles}</strong>
                  </div>

                  <div className="fuel-summary-item">
                    <span>Under Maintenance</span>
                    <strong>{fleetUtilization.maintenance_vehicles}</strong>
                  </div>
                </div>

                <h3 className="utilization-rate">
                  {fleetUtilization.utilization_percentage.toFixed(2)}%
                </h3>
                <p className="report-description">
                  Vehicle utilization rate
                </p>
              </div>
            </div>
          </section>

          <section className="report-section">
            <div className="report-section-heading">
              <h2>Trip Analytics</h2>
              <p>Assignment status and delivery performance.</p>
            </div>

            <div className="report-grid">
              <StatusChart
                title="Trip Status Distribution"
                description="Trips grouped by their current status."
                data={tripStatuses}
              />

              <div className="report-card">
                <h3>Delivery Performance</h3>
                <p className="report-description">
                  Delivery completion for the selected period.
                </p>

                <div className="performance-number">
                  {completionRate.toFixed(2)}%
                </div>

                <div className="bar-track performance-track">
                  <div
                    className="bar-fill"
                    style={{
                      width: `${completionRate}%`
                    }}
                  />
                </div>

                <p className="report-description">
                  {delivered} delivered out of {tripCount} assignments.
                </p>
              </div>
            </div>
          </section>

          <section className="report-section">
            <div className="report-section-heading">
              <h2>Maintenance Analytics</h2>
              <p>Maintenance activity and expenditure.</p>
            </div>

            <div className="report-grid">
              <StatusChart
                title="Maintenance Status"
                description="Maintenance records grouped by status."
                data={maintenanceStatuses}
              />

              <BarChart
                title="Maintenance Expenses"
                description="Maintenance expenditure by record."
                data={filteredMaintenance.map(item => ({
                  label: item.maintenance_number || `MNT-${item.id}`,
                  value: item.status === 'Cancelled'
                    ? 0
                    : Number(item.cost) || 0
                }))}
                valueType="currency"
              />
            </div>
          </section>

          <section className="report-section">
            <div className="report-section-heading">
              <h2>Driver Performance</h2>
              <p>Driver-wise assignment and delivery statistics.</p>
            </div>

            <DriverPerformance />
          </section>

          <section className="report-section">
            <div className="report-section-heading">
              <h2>Assignment History</h2>
              <p>Detailed assignment records from the database.</p>
            </div>

            <AssignmentTable />
          </section>

          <section className="report-section">
            <div className="report-section-heading">
              <h2>Vehicle Records</h2>
              <p>Registered vehicles and their current status.</p>
            </div>

            <VehicleTable />
          </section>

          <section className="report-section">
            <div className="report-section-heading">
              <h2>Fuel Monitoring Reports</h2>
              <p>Fuel consumption, expenditure and transaction history.</p>
            </div>

            <FuelSummary />
            <FuelByVehicleTable />
            <FuelByTypeTable />
            <FuelRecordsTable />
          </section>

          <section className="report-section">
            <div className="report-section-heading">
              <h2>Maintenance History</h2>
              <p>Individual maintenance service records.</p>
            </div>

            <MaintenanceTable />
          </section>
        </>
      )}

      {!isManager && (
        <section className="report-section">
          <div className="report-section-heading">
            <h2>Trip Status</h2>
            <p>Your available assignment information.</p>
          </div>

          <div className="report-grid">
            <StatusChart
              title="Assignment Status"
              description="Trips grouped by their current status."
              data={tripStatuses}
            />

            <div className="report-card">
              <h3>Delivery Performance</h3>
              <p className="report-description">
                Delivery completion for the selected period.
              </p>

              <div className="performance-number">
                {completionRate.toFixed(2)}%
              </div>

              <div className="bar-track performance-track">
                <div
                  className="bar-fill"
                  style={{
                    width: `${completionRate}%`
                  }}
                />
              </div>
            </div>
          </div>

          <AssignmentTable />
        </section>
      )}

      <div className="reports-footer">
        <p>
          FleetFlow Reports · Data retrieved from the application database.
        </p>
      </div>
    </div>
  )
}

export default Reports
