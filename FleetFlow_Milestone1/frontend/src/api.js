import axios from 'axios'

import { apiBase, trackingUrl } from './apiUrl'

const baseURL = apiBase(import.meta.env.VITE_API_URL, import.meta.env.PROD)
export const trackingSocketUrl = trackingUrl(baseURL, window.location.origin)
const api = axios.create({ baseURL, headers: { 'Content-Type': 'application/json' } })
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('fleetflow_token') || sessionStorage.getItem('fleetflow_token')
  if (token && config.url !== '/auth/login') config.headers.Authorization = `Bearer ${token}`
  return config
})
export default api
