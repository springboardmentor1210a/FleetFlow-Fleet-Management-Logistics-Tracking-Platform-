export const BASE = import.meta.env.VITE_API_URL === "/" ? "" : import.meta.env.VITE_API_URL?.replace(/\/$/, '') || (import.meta.env.DEV ? 'http://127.0.0.1:8000' : null)

export async function request(path, { token, ...options } = {}) {
  const headers = { ...(options.headers || {}) }
  if (token) headers.Authorization = `Bearer ${token}`
  const response = await fetch(`${BASE}${path}`, { ...options, headers })
  const data = await response.json().catch(() => ({}))
  if (!response.ok) {
    const message = Array.isArray(data.detail) ? data.detail.map(item => item.msg).join('. ') : data.detail
    throw new Error(message || `Request failed (${response.status})`)
  }
  return data
}
export function login(email, password) {
  const body = new URLSearchParams({ username: email, password })
  return request('/api/auth/login', { method: 'POST', body })
}
export function profile(token) { return request('/api/auth/me', { token }) }
export function vehicles(token) { return request('/api/vehicles', { token }) }
export function addVehicle(token, vehicle) {
  return request('/api/vehicles', { method: 'POST', token, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(vehicle) })
}
export function setVehicleStatus(token, vehicleId, status) {
  return request(`/api/vehicles/${encodeURIComponent(vehicleId)}/status?status_value=${encodeURIComponent(status)}`, { method: 'PATCH', token })
}

const jsonHeaders = { 'Content-Type': 'application/json' }
export const getShipments = token => request('/api/shipments', { token })
export const createShipment = (token, payload) => request('/api/shipments', { token, method: 'POST', headers: jsonHeaders, body: JSON.stringify(payload) })
export const assignShipment = (token, code, vehicle_id) => request(`/api/shipments/${encodeURIComponent(code)}/assign`, { token, method: 'PATCH', headers: jsonHeaders, body: JSON.stringify({ vehicle_id }) })
export const changeShipmentStatus = (token, code, status) => request(`/api/shipments/${encodeURIComponent(code)}/status`, { token, method: 'PATCH', headers: jsonHeaders, body: JSON.stringify({ status }) })
export const getTrips = token => request('/api/trips', { token })
export const scheduleTrip = (token, code, scheduled_departure, mode) => request(`/api/shipments/${encodeURIComponent(code)}/schedule`, { token, method: 'POST', headers: jsonHeaders, body: JSON.stringify({ scheduled_departure, mode }) })
export const startTrip = (token, id) => request(`/api/trips/${id}/start`, { token, method: 'POST' })
export const simulateStep = (token, id) => request(`/api/trips/${id}/simulate-step`, { token, method: 'POST' })
export const tripRoute = (token, id) => request(`/api/trips/${id}/route`, { token })
export const previewRoute = (token, params) => request(`/api/routes/preview?${new URLSearchParams(params)}`, { token })
export const locations = (token, id) => request(`/api/trips/${id}/locations`, { token })
export const WS_URL = (BASE || window.location.origin).replace(/^http/, 'ws') + '/ws/trips'
