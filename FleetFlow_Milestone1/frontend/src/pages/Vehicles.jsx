import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Pencil, Trash2, Plus, Truck, Search, X, LoaderCircle } from 'lucide-react'
import api from '../api'
import Topbar from '../components/Topbar'
import Modal from '../components/Modal'
import { useAuth } from '../context/AuthContext'

const emptyForm = { vehicle_id:'', registration_number:'', vehicle_type:'Truck', capacity:'', fuel_type:'Diesel', status:'Active', assigned_driver_id:'' }

export default function Vehicles() {
  const { user } = useAuth()
  const [searchParams] = useSearchParams()
  const [vehicles,setVehicles] = useState([])
  const [drivers,setDrivers] = useState([])
  const [search,setSearch] = useState(searchParams.get('search') || '')
  const [modal,setModal] = useState(false)
  const [editing,setEditing] = useState(null)
  const [form,setForm] = useState(emptyForm)
  const [busy,setBusy] = useState(false)
  const [error,setError] = useState('')
  const canManage = ['Administrator','Fleet Manager'].includes(user?.role)
  const canDelete = user?.role === 'Administrator'

  async function load() {
    try { const {data}=await api.get('/vehicles',{params:search?{search}: {}}); setVehicles(data); setError('') }
    catch(e){ setError(e.response?.data?.detail || 'Unable to load vehicles.') }
  }
  useEffect(()=>{ const t=setTimeout(load,180); return ()=>clearTimeout(t) },[search])
  useEffect(()=>{ api.get('/users/drivers').then(r=>setDrivers(r.data)).catch(e=>setError(e.response?.data?.detail || 'Unable to load driver assignments.')) },[])

  function openAdd(){setEditing(null);setForm(emptyForm);setError('');setModal(true)}
  function openEdit(v){setEditing(v);setForm({...v,capacity:String(v.capacity),assigned_driver_id:v.assigned_driver_id||''});setError('');setModal(true)}
  function setField(k,v){setForm(prev=>({...prev,[k]:v}))}

  async function save(e){
    e.preventDefault();setBusy(true);setError('')
    const payload={
      vehicle_id:form.vehicle_id.trim(),
      registration_number:form.registration_number.trim(),
      vehicle_type:form.vehicle_type,
      capacity:Number(form.capacity),
      fuel_type:form.fuel_type,
      status:form.status,
      assigned_driver_id:form.assigned_driver_id?Number(form.assigned_driver_id):null,
    }
    try{
      if(editing) await api.patch(`/vehicles/${editing.id}`,{
        registration_number:payload.registration_number,
        vehicle_type:payload.vehicle_type,
        capacity:payload.capacity,
        fuel_type:payload.fuel_type,
        status:payload.status,
        assigned_driver_id:payload.assigned_driver_id,
      })
      else await api.post('/vehicles',payload)
      setModal(false);await load()
    }catch(err){setError(err.response?.data?.detail || 'Unable to save vehicle.')}
    finally{setBusy(false)}
  }
  async function remove(v){
    if(!window.confirm(`Delete vehicle ${v.vehicle_id} (${v.registration_number})? This action cannot be undone.`))return
    try{await api.delete(`/vehicles/${v.id}`);await load()}catch(err){setError(err.response?.data?.detail || 'Unable to delete vehicle.')}
  }

  const statusClass = s => s==='Active'?'success':s==='In Transit'?'info':s==='Maintenance'?'warning':'neutral'
  return <div className="page-content">
    <Topbar title="Vehicle Management" subtitle="Manage and monitor all fleet vehicles in one place."/>
    <section className="content-card glass-panel vehicle-page-card">
      <div className="section-title-row"><div><h2>Vehicles</h2><p>Vehicle registration and availability</p></div>{canManage&&<button className="primary-button add-button" onClick={openAdd}><Plus size={19}/> Add Vehicle</button>}</div>
      <label className="table-search"><Search size={18}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search vehicle by ID, registration number or type..."/><button type="button" onClick={()=>setSearch('')} aria-label="Clear search"><X size={16}/></button></label>
      {error && <div className="notice error">{error}</div>}
      <div className="table-scroll"><table className="data-table"><thead><tr><th>#</th><th>Vehicle ID</th><th>Reg. Number</th><th>Type</th><th>Capacity</th><th>Fuel Type</th><th>Assigned Driver</th><th>Status</th><th>Action</th></tr></thead><tbody>
        {vehicles.map((v,i)=><tr key={v.id}><td>{i+1}</td><td className="strong-cell">{v.vehicle_id}</td><td>{v.registration_number}</td><td><span className="type-cell"><Truck size={17}/>{v.vehicle_type}</span></td><td>{v.capacity} T</td><td>{v.fuel_type}</td><td>{v.assigned_driver_name || '—'}</td><td><span className={`status-badge ${statusClass(v.status)}`}><i/>{v.status}</span></td><td><div className="row-actions">{canManage&&<button className="action-btn edit" onClick={()=>openEdit(v)} title="Edit vehicle"><Pencil size={16}/></button>}{canDelete&&<button className="action-btn delete" onClick={()=>remove(v)} title="Delete vehicle"><Trash2 size={16}/></button>}</div></td></tr>)}
        {!vehicles.length&&<tr><td colSpan="9" className="empty-state">No vehicles found. Add a vehicle to get started.</td></tr>}
      </tbody></table></div>
      <div className="table-footer"><span>Showing {vehicles.length} vehicle record(s)</span><span>FleetFlow Vehicle Registry</span></div>
    </section>
    {modal&&<Modal title={editing?'Edit Vehicle':'Register New Vehicle'} onClose={()=>setModal(false)}>
      <form className="vehicle-form" onSubmit={save}>
        <div className="form-grid">
          <label>Vehicle ID<input value={form.vehicle_id} onChange={e=>setField('vehicle_id',e.target.value.toUpperCase())} disabled={!!editing} required placeholder="e.g. V004"/></label>
          <label>Registration Number<input value={form.registration_number} onChange={e=>setField('registration_number',e.target.value.toUpperCase())} required placeholder="e.g. TN10GH3456"/></label>
          <label>Vehicle Type<select value={form.vehicle_type} onChange={e=>setField('vehicle_type',e.target.value)}><option>Truck</option><option>Van</option><option>Mini Truck</option><option>Container</option><option>Car</option></select></label>
          <label>Capacity (Tonnes)<input type="number" min="0" step="0.1" value={form.capacity} onChange={e=>setField('capacity',e.target.value)} required placeholder="e.g. 10"/></label>
          <label>Fuel Type<select value={form.fuel_type} onChange={e=>setField('fuel_type',e.target.value)}><option>Diesel</option><option>Petrol</option><option>CNG</option><option>Electric</option><option>Hybrid</option></select></label>
          <label>Assigned Driver<select value={form.assigned_driver_id} onChange={e=>setField('assigned_driver_id',e.target.value)}><option value="">Not assigned</option>{drivers.map(d=><option key={d.id} value={d.id}>{d.full_name} ({d.username})</option>)}</select></label>
          <label>Current Status<select value={form.status} onChange={e=>setField('status',e.target.value)}><option>Active</option><option>In Transit</option><option>Maintenance</option><option>Idle</option></select></label>
        </div>
        {error&&<div className="form-error">{error}</div>}
        <div className="modal-actions"><button type="button" className="secondary-button" onClick={()=>setModal(false)}>Cancel</button><button className="primary-button" disabled={busy}>{busy?<LoaderCircle className="spin"/>:null}{editing?'Save Changes':'Register Vehicle'}</button></div>
      </form>
    </Modal>}
  </div>
}
