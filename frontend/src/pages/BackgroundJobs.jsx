
import { useState, useEffect, useCallback } from 'react'
import './BackgroundJobs.css'

const API = 'https://fleetflow-fleet-management-logistics.onrender.com'

const TASK_DETAILS = {
  'upcoming maintenance reminders': {
    title: 'Upcoming Maintenance Reminders',
    description:
      'Checks vehicles with maintenance scheduled within the next 7 days and sends reminder notifications.',
    time: 'Every day at 8:00 AM',
    purpose: 'Preventive Maintenance'
  },

  'overdue maintenance alerts': {
    title: 'Overdue Maintenance Alerts',
    description:
      'Identifies vehicles whose scheduled maintenance date has passed and generates overdue notifications.',
    time: 'Every day at 8:05 AM',
    purpose: 'Overdue Monitoring'
  },

  'daily driver licence expiry check': {
    title: 'Driver Licence Expiry Monitoring',
    description:
      'Checks active driver licences and generates alerts for licences expiring in 30 days, 7 days, today, or already expired.',
    time: 'Every day at 8:10 AM',
    purpose: 'Driver Compliance Monitoring'
  }
}

function BackgroundJobs() {
  const [systemStatus, setSystemStatus] = useState(null)
  const [jobs, setJobs] = useState([])
  const [loading, setLoading] = useState(true)
  const [running, setRunning] = useState('')
  const [error, setError] = useState('')

  const getHeaders = () => {
    const token = localStorage.getItem('access_token')

    return {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`
    }
  }

  const fetchStatus = useCallback(async () => {
    try {
      const response = await fetch(`${API}/background-jobs/status`, {
        headers: getHeaders()
      })

      if (!response.ok) {
        throw new Error(`Status request failed: ${response.status}`)
      }

      const data = await response.json()
      setSystemStatus(data)
      setError('')
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }, [])

  const refreshJob = async (taskId) => {
    try {
      const response = await fetch(
        `${API}/background-jobs/tasks/${taskId}`,
        { headers: getHeaders() }
      )

      if (!response.ok) {
        throw new Error(`Task request failed: ${response.status}`)
      }

      const data = await response.json()

      setJobs(previous =>
        previous.map(job =>
          job.taskId === taskId
            ? { ...job, ...data }
            : job
        )
      )
    } catch (err) {
      setError(err.message)
    }
  }

  const runJob = async (type) => {
    setRunning(type)
    setError('')

    try {
      const response = await fetch(
        `${API}/background-jobs/run-${type}`,
        {
          method: 'POST',
          headers: getHeaders()
        }
      )

      if (!response.ok) {
        const message = await response.text()
        throw new Error(message || `Job request failed: ${response.status}`)
      }

      const data = await response.json()

      const names = {
        upcoming: 'Upcoming Maintenance Reminders',
        overdue: 'Overdue Maintenance Alerts',
        'licence-expiry': 'Driver Licence Expiry Monitoring'
      }

      const newJob = {
        taskId: data.task_id,
        name: names[type],
        status: data.status || 'PENDING',
        ready: false,
        submittedAt: new Date().toLocaleString()
      }

      setJobs(previous => [newJob, ...previous])

      await refreshJob(data.task_id)
    } catch (err) {
      setError(err.message)
    } finally {
      setRunning('')
    }
  }

  useEffect(() => {
    fetchStatus()

    const interval = setInterval(fetchStatus, 15000)

    return () => clearInterval(interval)
  }, [fetchStatus])

  useEffect(() => {
    const interval = setInterval(() => {
      jobs
        .filter(job => !job.ready)
        .forEach(job => refreshJob(job.taskId))
    }, 3000)

    return () => clearInterval(interval)
  }, [jobs])

  const getStatusClass = online =>
    online ? 'online' : 'offline'

  const getScheduleDetails = schedule => {
    const key = schedule.name
      ?.replaceAll('-', ' ')
      .toLowerCase()

    return TASK_DETAILS[key] || {
      title: schedule.name
        ?.replaceAll('-', ' ')
        .replace(/\b\w/g, char => char.toUpperCase()),
      description: 'Scheduled background processing task.',
      time: 'Configured schedule',
      purpose: 'Background Processing'
    }
  }

  const getJobStatus = job => {
    if (job.error) return 'Failed'
    if (!job.ready) return 'Processing'
    if (job.status === 'SUCCESS') return 'Completed'
    if (job.status === 'FAILURE') return 'Failed'

    return job.status || 'Completed'
  }

  const getResultValue = (result, keys) => {
    for (const key of keys) {
      if (result?.[key] !== undefined) {
        return result[key]
      }
    }

    return 'N/A'
  }

  const renderResult = job => {
    if (!job.ready || !job.result) return null

    const isLicenceJob =
      job.name === 'Driver Licence Expiry Monitoring'

    const firstValue = isLicenceJob
      ? getResultValue(job.result, ['checked_drivers'])
      : getResultValue(job.result, ['checked_records', 'checked_vehicles'])

    const secondValue = getResultValue(
      job.result,
      ['notifications_created']
    )

    return (
      <div className="background-result">
        <div>
          <strong>{firstValue}</strong>
          <span>{isLicenceJob ? 'Drivers Checked' : 'Records Checked'}</span>
        </div>

        <div>
          <strong>{secondValue}</strong>
          <span>Notifications Generated</span>
        </div>
      </div>
    )
  }

  return (
    <div className="background-jobs-page">

      <div className="background-jobs-header">
        <div>
          <h1>Background Job Management</h1>
          <p>
            Monitor automated maintenance, driver licence expiry
            checks and background processing services.
          </p>
        </div>

        <button onClick={fetchStatus} disabled={loading}>
          {loading ? 'Refreshing...' : 'Refresh Status'}
        </button>
      </div>

      {error && (
        <div className="background-error">
          {error}
        </div>
      )}

      {loading ? (
        <p>Checking background job services...</p>
      ) : (
        <>
          <section className="background-section">
            <h2>Background Services</h2>
            <p>
              Live connection status of services responsible
              for processing scheduled jobs.
            </p>

            <div className="background-status-grid">

              <div className="background-status-card">
                <h3>Redis Message Broker</h3>
                <span className={getStatusClass(
                  systemStatus?.redis?.connected
                )}>
                  {systemStatus?.redis?.status || 'Unknown'}
                </span>
                <p>Handles communication between Celery services.</p>
              </div>

              <div className="background-status-card">
                <h3>Celery Worker</h3>
                <span className={getStatusClass(
                  systemStatus?.worker?.online
                )}>
                  {systemStatus?.worker?.status || 'Unknown'}
                </span>
                <p>Executes background tasks.</p>
              </div>

              <div className="background-status-card">
                <h3>Celery Beat Scheduler</h3>
                <span className="configured">
                  {systemStatus?.beat?.status || 'Unknown'}
                </span>
                <p>
                  Manages automatic execution of scheduled tasks.
                </p>
              </div>

            </div>

            <div className="background-timezone">
              <strong>Scheduling Timezone:</strong>{' '}
              {systemStatus?.beat?.timezone || 'Not available'}
            </div>
          </section>

          <section className="background-section">
            <h2>Automated Background Schedule</h2>
            <p>
              Maintenance and driver licence monitoring jobs
              configured to run automatically.
            </p>

            <div className="background-schedule-list">

              {systemStatus?.beat?.schedules?.map(schedule => {
                const details = getScheduleDetails(schedule)

                return (
                  <div
                    className="background-schedule"
                    key={schedule.name}
                  >
                    <div className="background-schedule-content">

                      <div className="background-schedule-heading">
                        <h3>{details.title}</h3>
                        <span className="configured">
                          Configured
                        </span>
                      </div>

                      <span className="background-purpose">
                        {details.purpose}
                      </span>

                      <p>{details.description}</p>

                      <div className="background-schedule-time">
                        <strong>Execution:</strong> {details.time}
                      </div>

                    </div>
                  </div>
                )
              })}

              {(!systemStatus?.beat?.schedules ||
                systemStatus.beat.schedules.length === 0) && (
                <p>No scheduled tasks are currently configured.</p>
              )}

            </div>
          </section>

          <section className="background-section">
            <h2>Manual Job Execution</h2>
            <p>
              Run maintenance and driver licence checks immediately
              without waiting for their scheduled execution time.
            </p>

            <div className="background-actions">

              <div className="background-action-card">
                <h3>Upcoming Maintenance Check</h3>
                <p>
                  Check upcoming vehicle services and generate
                  reminder notifications.
                </p>

                <button
                  onClick={() => runJob('upcoming')}
                  disabled={!!running}
                >
                  {running === 'upcoming'
                    ? 'Executing...'
                    : 'Run Upcoming Check'}
                </button>
              </div>

              <div className="background-action-card">
                <h3>Overdue Maintenance Check</h3>
                <p>
                  Identify overdue vehicle services and generate
                  alert notifications.
                </p>

                <button
                  onClick={() => runJob('overdue')}
                  disabled={!!running}
                >
                  {running === 'overdue'
                    ? 'Executing...'
                    : 'Run Overdue Check'}
                </button>
              </div>

              <div className="background-action-card">
                <h3>Driver Licence Expiry Check</h3>
                <p>
                  Check active driver licences and generate
                  expiry reminders for drivers, Fleet Managers
                  and Dispatchers.
                </p>

                <button
                  onClick={() => runJob('licence-expiry')}
                  disabled={!!running}
                >
                  {running === 'licence-expiry'
                    ? 'Executing...'
                    : 'Run Licence Expiry Check'}
                </button>
              </div>

            </div>
          </section>

          <section className="background-section">
            <h2>Recent Job Executions</h2>
            <p>
              Results of background jobs triggered during this session.
            </p>

            {jobs.length === 0 ? (
              <p>No jobs have been executed during this session.</p>
            ) : (
              <div className="background-history">

                {jobs.map(job => {
                  const status = getJobStatus(job)

                  return (
                    <div
                      className="background-history-card"
                      key={job.taskId}
                    >
                      <div className="background-history-heading">
                        <h3>{job.name}</h3>

                        <span className={
                          status === 'Completed'
                            ? 'online'
                            : status === 'Failed'
                              ? 'offline'
                              : 'configured'
                        }>
                          {status}
                        </span>
                      </div>

                      <p>
                        <strong>Submitted:</strong>{' '}
                        {job.submittedAt}
                      </p>

                      {renderResult(job)}

                      {job.ready && !job.result && !job.error && (
                        <p>
                          Task finished. No result details were returned.
                        </p>
                      )}

                      {job.error && (
                        <p className="background-error">
                          {job.error}
                        </p>
                      )}

                      <details>
                        <summary>Technical Execution Details</summary>
                        <p>Task ID: {job.taskId}</p>
                        {job.result && (
                          <pre>
                            {JSON.stringify(job.result, null, 2)}
                          </pre>
                        )}
                      </details>

                    </div>
                  )
                })}

              </div>
            )}
          </section>
        </>
      )}
    </div>
  )
}

export default BackgroundJobs
