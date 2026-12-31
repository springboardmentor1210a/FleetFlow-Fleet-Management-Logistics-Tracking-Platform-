import { Fragment, useCallback, useEffect, useState } from 'react'
import { Activity, Clock3, Database, Play, RefreshCw, Server, ShieldAlert, Truck, Wrench } from 'lucide-react'
import api from '../api'
import Topbar from '../components/Topbar'
import { useAuth } from '../context/AuthContext'
import './background-jobs.css'

const jobs = [
  {
    id: 'maintenance',
    taskName: 'app.tasks.generate_maintenance_alert_digest',
    title: 'Maintenance alert digest',
    description: 'Scans upcoming and overdue vehicle maintenance and creates an alert summary.',
    Icon: Wrench,
  },
  {
    id: 'shipment',
    taskName: 'app.tasks.generate_shipment_risk_summary',
    title: 'Shipment risk scan',
    description: 'Reviews active shipments for late or at-risk delivery conditions.',
    Icon: Truck,
  },
]

const initialJobState = { status: 'Not run yet', detail: 'Start a run to see its Celery task status.' }
const activeStates = ['PENDING', 'STARTED', 'RETRY', 'SUBMITTING', 'LOCAL_PENDING', 'LOCAL_STARTED']
const formatDate = value => value ? new Date(value).toLocaleString() : '—'
const formatStatus = status => status.replaceAll('_', ' ').toLowerCase()
const formatResultLabel = key => key.replaceAll('_', ' ').replace(/\b\w/g, character => character.toUpperCase())
const formatDuration = seconds => seconds >= 3600 && seconds % 3600 === 0
  ? `Every ${seconds / 3600} hour${seconds === 3600 ? '' : 's'}`
  : `Every ${Math.round(seconds / 60)} minutes`

function ResultValue({ value }) {
  if (Array.isArray(value)) {
    return value.length
      ? <ul className="jobs-result-list">{value.map((item, index) => <li key={index}><ResultValue value={item}/></li>)}</ul>
      : <span>None</span>
  }
  if (value && typeof value === 'object') {
    return <dl className="jobs-result-object">
      {Object.entries(value).map(([key, fieldValue]) => (
        <Fragment key={key}>
          <dt>{formatResultLabel(key)}</dt><dd><ResultValue value={fieldValue}/></dd>
        </Fragment>
      ))}
    </dl>
  }
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(value)) return formatDate(value)
  if (typeof value === 'boolean') return value ? 'Yes' : 'No'
  return String(value ?? '—')
}

function getResultSummary(result) {
  const entries = Object.entries(result).filter(([key]) => key !== 'generated_at')
  if (!entries.length) return 'Task completed successfully.'
  return entries.map(([key, value]) => {
    const summary = Array.isArray(value)
      ? value.length ? `${value.length} item${value.length === 1 ? '' : 's'}` : 'None'
      : typeof value === 'boolean' ? value ? 'Yes' : 'No'
        : String(value)
    return `${formatResultLabel(key)}: ${summary}`
  }).join(' · ')
}

function getRunDetail(run) {
  if (run.error) return run.error
  if (run.result) return getResultSummary(run.result)
  if (activeStates.includes(run.status)) return `Task ${run.task_id} is ${formatStatus(run.status)}.`
  return `Task ${run.task_id} finished with ${formatStatus(run.status)}.`
}

export default function BackgroundJobs() {
  const { user } = useAuth()
  const [overview, setOverview] = useState(null)
  const [running, setRunning] = useState('')
  const [jobStates, setJobStates] = useState({})
  const [error, setError] = useState('')
  const [refreshing, setRefreshing] = useState(false)
  const [refreshFailed, setRefreshFailed] = useState(false)
  const canManage = ['Administrator', 'Fleet Manager'].includes(user?.role)

  const refreshOverview = useCallback(async (showSpinner = true) => {
    if (showSpinner) setRefreshing(true)
    try {
      const { data } = await api.get('/jobs/overview', { params: { limit: 25 } })
      setOverview(data)
      setError('')
      setRefreshFailed(false)
    } catch (requestError) {
      setError(requestError.response?.data?.detail || 'Unable to load Celery queue status.')
      setRefreshFailed(true)
    } finally {
      if (showSpinner) setRefreshing(false)
    }
  }, [])

  useEffect(() => {
    if (!canManage) return undefined
    refreshOverview(false)
    const interval = window.setInterval(() => refreshOverview(false), 15000)
    return () => window.clearInterval(interval)
  }, [canManage, refreshOverview])

  async function runJob(jobId) {
    const job = jobs.find(item => item.id === jobId)
    if (!job) return

    setRunning(jobId)
    setError('')
    setJobStates(previous => ({
      ...previous,
      [jobId]: { status: 'Submitting', detail: 'Submitting task…' },
    }))

    try {
      const response = await api.post(jobId === 'maintenance'
        ? '/jobs/maintenance-alerts/run'
        : '/jobs/shipment-risks/run')
      let run = response.data
      let status = run.status

      for (let attempt = 0; run.task_id && activeStates.includes(status) && attempt < 20; attempt += 1) {
        setJobStates(previous => ({
          ...previous,
          [jobId]: { status, detail: `Task ${run.task_id} is ${formatStatus(status)}.` },
        }))
        await new Promise(resolve => window.setTimeout(resolve, 1000))
        const statusResponse = await api.get(`/jobs/${run.task_id}`)
        run = statusResponse.data
        status = run.status
      }

      setJobStates(previous => ({
        ...previous,
        [jobId]: { status, detail: getRunDetail(run) },
      }))
      await refreshOverview(false)
    } catch (requestError) {
      const message = requestError.response?.data?.detail || 'Unable to run the background job.'
      setJobStates(previous => ({
        ...previous,
        [jobId]: { status: 'Unavailable', detail: message },
      }))
      await refreshOverview(false)
      setError(message)
    } finally {
      setRunning('')
    }
  }

  const runs = overview?.runs || []
  const latestRunFor = taskName => runs.find(run => run.task_name === taskName)
  const queueOnline = overview?.broker_status === 'online'
  const queueUnavailable = overview?.broker_status === 'offline'
  const workerOnline = overview?.worker_status === 'online'
  const resultBackendUnavailable = ['offline', 'degraded'].includes(overview?.result_backend_status)

  return <div className="page-content">
    <Topbar title="Background Jobs" subtitle="Inspect Celery services, run fleet jobs, and review recent task results."/>
    {!canManage && <div className="notice error" role="alert">You do not have permission to manage background jobs.</div>}
    {canManage && <>
      <section className="jobs-overview-card content-card glass-panel" aria-label="Celery queue status">
        <div className="jobs-overview-heading">
          <div>
            <h2><Activity size={20}/> Celery Queue Health</h2>
            <p>{overview?.checked_at ? `Last checked ${formatDate(overview.checked_at)}` : 'Checking Redis and Celery services…'}</p>
          </div>
          <button type="button" className="secondary-button jobs-refresh-button" disabled={refreshing} onClick={() => refreshOverview()}>
            <RefreshCw size={15} className={refreshing ? 'spinning' : ''}/>{refreshing ? 'Refreshing…' : 'Refresh'}
          </button>
        </div>
        <div className="jobs-health-grid">
          <article className={queueOnline ? 'online' : overview?.broker_status === 'offline' ? 'offline' : ''}>
            <Server size={17}/><span>Redis broker</span><strong>{overview?.broker_status || 'Checking'}</strong>
          </article>
          <article className={workerOnline ? 'online' : overview?.worker_status === 'offline' ? 'offline' : ''}>
            <Activity size={17}/><span>Celery worker</span><strong>{overview?.worker_status || 'Checking'}</strong>
          </article>
          <article className={overview?.result_backend_status === 'online' ? 'online' : resultBackendUnavailable ? 'offline' : ''}>
            <Database size={17}/><span>Result backend</span><strong>{overview?.result_backend_status || 'Checking'}</strong>
          </article>
          <article>
            <Clock3 size={17}/><span>Queued tasks</span><strong>{overview?.queue_depth ?? '—'}</strong>
          </article>
          <article>
            <Wrench size={17}/><span>Hourly schedules</span><strong>{overview?.beat_schedule?.length ?? '—'}</strong>
          </article>
        </div>
        {overview?.workers?.length > 0 && <p className="jobs-worker-list">Connected workers: {overview.workers.join(', ')}</p>}
        {queueUnavailable && <div className="jobs-connection-help" role="status">
          <ShieldAlert size={18}/>
          <div><strong>Queue unavailable</strong><span>{overview?.local_fallback_enabled
            ? <>Manual runs will execute locally in the API process. To enable the distributed queue and hourly schedules, start Redis and the Celery services with <code>docker compose up -d redis celery-worker celery-beat</code>.</>
            : <>Start Redis before sending jobs. With Docker Compose, run <code>docker compose up -d redis celery-worker celery-beat</code>. A worker must be online to process manual runs.</>}</span></div>
        </div>}
        {queueOnline && !workerOnline && <div className="jobs-connection-help warning" role="status">
          <ShieldAlert size={18}/>
          <div><strong>Redis is reachable, but no worker responded</strong><span>Tasks may remain queued until a Celery worker starts. Celery Beat schedule entries are configured below; this page does not claim that the Beat process itself is running.</span></div>
        </div>}
        {queueOnline && resultBackendUnavailable && <div className="jobs-connection-help warning" role="status">
          <ShieldAlert size={18}/>
          <div><strong>Celery result backend is unavailable or responding inconsistently</strong><span>Tasks may be queued, but their status and result history cannot be refreshed until the result backend is healthy.</span></div>
        </div>}
      </section>

      <section className="jobs-schedule-card content-card glass-panel">
        <div className="jobs-section-heading"><div><h2><Clock3 size={19}/> Celery Beat schedule</h2><p>Configured schedules, from the API's Celery configuration.</p></div></div>
        <div className="jobs-schedule-list">
          {(overview?.beat_schedule || []).map(schedule => (
            <div className="jobs-schedule-row" key={schedule.name}>
              <span><strong>{jobs.find(job => job.taskName === schedule.task)?.title || schedule.task}</strong><small>{schedule.name}</small></span>
              <b>{formatDuration(schedule.interval_seconds)}</b>
            </div>
          ))}
          {!overview?.beat_schedule?.length && <p className="jobs-empty-state">{overview ? 'No Beat schedules are configured.' : 'Checking configured schedules…'}</p>}
        </div>
      </section>

      <section className="jobs-tasks-section">
        <div className="jobs-section-heading"><div><h2>Fleet tasks</h2><p>{queueOnline
          ? 'Runs are submitted to the active Celery worker and retained in task history.'
          : overview?.local_fallback_enabled
            ? 'Runs use Celery when available, or the local API fallback, and are retained in task history.'
            : 'Runs are submitted to Celery and retained in task history.'}</p></div></div>
        <div className="background-jobs-grid">
          {jobs.map(({ id, taskName, title, description, Icon }) => {
            const latestRun = latestRunFor(taskName)
            const state = jobStates[id] || (latestRun
              ? { status: latestRun.status, detail: getRunDetail(latestRun) }
              : initialJobState)
            const isRunning = running === id
            return <article className="background-job-card content-card glass-panel" key={id}>
              <div className="background-job-icon"><Icon size={21}/></div>
              <h3>{title}</h3>
              <p>{description}</p>
              <div className={`background-job-state ${state.status.toLowerCase().replaceAll(' ', '-').replaceAll('_', '-')}`}>
                <span>{formatStatus(state.status)}</span><small>{state.detail}</small>
              </div>
              <button type="button" className="primary-button" disabled={!!running} onClick={() => runJob(id)}>
                <Play size={16} fill="currentColor"/>{isRunning ? 'Running…' : latestRun ? 'Run again' : 'Run now'}
              </button>
            </article>
          })}
        </div>
      </section>

      <section className="jobs-history-card content-card glass-panel">
        <div className="jobs-overview-heading">
          <div><h2><Activity size={19}/> Recent task history</h2><p>Latest 25 submissions and their Celery results.</p></div>
          <span className="jobs-auto-refresh">{refreshFailed ? 'Refresh failed' : 'Auto-refreshes every 15 seconds'}</span>
        </div>
        {error && <div className="notice error" role="alert">{error}</div>}
        <div className="table-scroll">
          <table className="data-table jobs-history-table">
            <thead><tr><th>Task</th><th>Status</th><th>Requested by</th><th>Submitted</th><th>Result / error</th><th>Action</th></tr></thead>
            <tbody>
              {runs.map(run => {
                const job = jobs.find(item => item.taskName === run.task_name)
                const hasDetails = !!run.error || !!run.result
                return <tr key={run.task_id}>
                  <td><strong>{job?.title || run.task_name}</strong><small className="jobs-task-id" title={run.task_id}>{run.task_id}</small></td>
                  <td><span className={`jobs-history-status ${run.status.toLowerCase().replaceAll('_', '-')}`}>{formatStatus(run.status)}</span></td>
                  <td>{run.requested_by || 'System'}</td>
                  <td>{formatDate(run.created_at)}</td>
                  <td className="jobs-result-cell">
                    {hasDetails
                      ? <details className="jobs-result-details">
                        <summary>{run.error ? 'View error details' : 'View task result'}</summary>
                        {run.error
                          ? <p className="jobs-result-error">{run.error}</p>
                          : <ResultValue value={run.result}/>}
                      </details>
                      : '—'}
                  </td>
                  <td>{job && <button type="button" className="jobs-retry-button" disabled={!!running} onClick={() => runJob(job.id)}>Run again</button>}</td>
                </tr>
              })}
              {!runs.length && <tr><td colSpan="6" className="empty-state">{overview ? 'No task runs yet. Start a fleet task above to create a history entry.' : 'Loading task history…'}</td></tr>}
            </tbody>
          </table>
        </div>
      </section>
    </>}
  </div>
}
