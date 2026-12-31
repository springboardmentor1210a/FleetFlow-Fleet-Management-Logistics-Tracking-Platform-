import { useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Plus, RefreshCw, Search, X } from 'lucide-react'
import api from '../api'
import Topbar from '../components/Topbar'
import './dispatchers.css'

const fields = [
  ['full_name', 'Full name', 'text', 120],
  ['username', 'Username', 'text', 50],
  ['email', 'Email address', 'email', 255],
  ['phone_number', 'Phone number', 'tel', 30],
]
const statuses = ['Active', 'Inactive', 'Pending', 'Approved', 'Rejected']
const date = value => new Date(value).toLocaleString()
const message = error => {
  const detail = error.response?.data?.detail
  if (Array.isArray(detail)) return detail.map(item => item.loc.at(-1) + ' — ' + item.msg).join(' ')
  return detail || 'Could not reach FleetFlow. Please try again.'
}

function ActionDialog({ action, row, close, save }) {
  const dialog = useRef(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const creating = action === 'Create Dispatcher'
  const editing = action === 'Edit'
  useEffect(() => {
    const element = dialog.current
    element.showModal()
    return () => element.close()
  }, [])

  async function submit(event) {
    event.preventDefault()
    const data = Object.fromEntries(new FormData(event.currentTarget))
    setBusy(true)
    setError('')
    try {
      if (creating) {
        await api.post('/dispatchers', { ...data, is_active: data.is_active === 'true' })
      } else if (editing) {
        await api.put('/dispatchers/' + row.id, data)
      } else if (action === 'Approve' || action === 'Reject') {
        await api.post('/dispatchers/requests/' + row.id + '/' + action.toLowerCase(), data)
      } else {
        await api.patch('/dispatchers/' + row.id + '/status', { is_active: action === 'Activate' })
      }
      save(creating ? 'Dispatcher created' : editing ? 'Dispatcher updated' :
        ({ Approve: 'Registration approved', Reject: 'Registration rejected', Activate: 'Dispatcher activated', Deactivate: 'Dispatcher deactivated' })[action])
    } catch (err) {
      setError(message(err))
      setBusy(false)
    }
  }

  return <dialog ref={dialog} className="dispatch-dialog" aria-labelledby="dispatch-title"
    onCancel={event => { event.preventDefault(); if (!busy) close() }}>
    <form onSubmit={submit}>
      <header><h2 id="dispatch-title">{creating ? action : action + ' dispatcher'}</h2>
        <button type="button" aria-label="Close" disabled={busy} onClick={close}><X size={17}/></button></header>
      {creating || editing ? <>
        {fields.map(([key, label, type, max]) => <label key={key}>{label}
          <input required type={type} name={key} maxLength={max} minLength={type === 'tel' ? 8 : 2}
            defaultValue={row?.[key] || ''} autoComplete="off"/>
        </label>)}
        {creating && <>
          <label>Initial password<input type="password" name="password" required minLength={8} maxLength={72} autoComplete="new-password"/></label>
          <small>The dispatcher must choose a new password before signing in.</small>
          <label>Account status<select name="is_active"><option value="true">Active</option><option value="false">Inactive</option></select></label>
        </>}
      </> : <>
        <p>Confirm {action.toLowerCase()} for <strong>{row.full_name}</strong>?</p>
        <p>@{row.username} · {row.email} · {row.phone_number}</p>
        {action === 'Reject' && <label>Reason for rejection<textarea name="reason" required maxLength={300} rows={4}/></label>}
        {action === 'Approve' && <small>This creates an active dispatcher account.</small>}
      </>}
      {error && <p className="form-error" role="alert">{error}</p>}
      <footer><button type="button" disabled={busy} onClick={close}>Cancel</button>
        <button className="primary-button" disabled={busy}>{busy ? 'Saving…' : editing ? 'Save changes' : action}</button></footer>
    </form>
  </dialog>
}

export default function Dispatchers() {
  const [params, setParams] = useSearchParams()
  const [modal, setModal] = useState(params.has('create') ? { action: 'Create Dispatcher' } : null)
  const [rows, setRows] = useState([])
  const [filter, setFilter] = useState('All')
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [toast, setToast] = useState('')
  const [revision, setRevision] = useState(0)
  const refresh = () => setRevision(value => value + 1)

  useEffect(() => {
    const controller = new AbortController()
    setLoading(true)
    setError('')
    api.get('/dispatchers', { signal: controller.signal }).then(({ data }) => {
      setRows([...data.requests, ...data.accounts.map(row => ({ ...row, status: row.is_active ? 'Active' : 'Inactive' }))])
    }).catch(err => { if (!controller.signal.aborted) setError(message(err)) })
      .finally(() => { if (!controller.signal.aborted) setLoading(false) })
    return () => controller.abort()
  }, [revision])
  useEffect(() => {
    if (!toast) return
    const timer = setTimeout(() => setToast(''), 4000)
    return () => clearTimeout(timer)
  }, [toast])

  function close() {
    setModal(null)
    if (params.has('create')) setParams({}, { replace: true })
  }
  const accounts = rows.filter(row => 'is_active' in row)
  const matches = (row, key) => key === 'All' || (key === 'Accounts' ? 'is_active' in row : row.status === key)
  const visible = rows.filter(row => matches(row, filter) && fields.some(([key]) =>
    row[key]?.toLowerCase().includes(search.trim().toLowerCase())))
  const actionButton = (action, row) => <button onClick={() => setModal({ action, row })}>{action}</button>

  return <div className="page-content dispatch-page">
    <Topbar title="Dispatcher Management" subtitle="Manage access, review applications and track decisions."/>
    <section className="dispatch-counts" aria-label="Dispatcher totals">
      {['Accounts', ...statuses].map(key => <button key={key} aria-pressed={filter === key}
        onClick={() => setFilter(filter === key ? 'All' : key)}>
        <span>{key === 'Accounts' ? 'Total dispatchers' : key + (['Active', 'Inactive'].includes(key) ? ' dispatchers' : ' requests')}</span>
        <strong>{loading || error ? '—' : key === 'Accounts' ? accounts.length : rows.filter(row => matches(row, key)).length}</strong>
      </button>)}
    </section>
    <section className="content-card glass-panel dispatch-card">
      <div className="dispatch-toolbar">
        <label><Search size={17}/><input type="search" aria-label="Search dispatchers and requests" placeholder="Search name, email or phone" value={search} onChange={e => setSearch(e.target.value)}/></label>
        <select aria-label="Filter by status" value={filter} onChange={e => setFilter(e.target.value)}>
          {['All', 'Accounts', ...statuses].map(key => <option key={key} value={key}>{key === 'All' ? 'Accounts & requests' : key}</option>)}
        </select>
        <button aria-label="Refresh" disabled={loading} onClick={refresh}><RefreshCw size={16}/></button>
        <button className="primary-button" onClick={() => setModal({ action: 'Create Dispatcher' })}><Plus size={17}/>Create Dispatcher</button>
      </div>
      {loading ? <p role="status">Loading dispatchers…</p> : error ? <p role="alert">{error}</p> :
        !visible.length ? <p>No matching accounts or requests.</p> :
        <div className="dispatch-scroll"><table><thead><tr><th>Dispatcher</th><th>Contact</th><th>Status</th><th>History</th><th>Actions</th></tr></thead>
          <tbody>{visible.map(row => <tr key={('is_active' in row ? 'user' : 'request') + row.id}>
            <td><strong>{row.full_name}</strong><small>@{row.username}</small></td>
            <td>{row.email}<small>{row.phone_number || 'No phone listed'}</small></td>
            <td><span className={'dispatch-badge ' + row.status}>{row.status}</span></td>
            <td>{row.requested_at ? <>Requested {date(row.requested_at)}
              {row.reviewed_at && <small>Reviewed {date(row.reviewed_at)} by user #{row.reviewed_by_user_id}</small>}
              {row.rejection_reason && <small>Reason — {row.rejection_reason}</small>}</> : 'Account'}</td>
            <td><div className="dispatch-actions">{row.status === 'Pending' ? <>{actionButton('Approve', row)}{actionButton('Reject', row)}</> :
              'is_active' in row ? <>{actionButton('Edit', row)}{actionButton(row.is_active ? 'Deactivate' : 'Activate', row)}</> : 'Reviewed'}</div></td>
          </tr>)}</tbody></table></div>}
    </section>
    {modal && <ActionDialog {...modal} close={close} save={text => { close(); setToast(text); refresh() }}/>}
    {toast && <div className="dispatch-toast" role="status">{toast}</div>}
  </div>
}
