import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import api from '../api'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const token = localStorage.getItem('fleetflow_token') || sessionStorage.getItem('fleetflow_token')
    if (!token) { setLoading(false); return }
    api.get('/auth/me')
      .then(({ data }) => setUser(data))
      .catch(error => {
        if (error.response?.status !== 401) return
        for (const storage of [localStorage, sessionStorage]) {
          if (storage.getItem('fleetflow_token') === token) storage.removeItem('fleetflow_token')
        }
      })
      .finally(() => setLoading(false))
  }, [])

  const login = async (username, password, remember = true, expectedRole, newPassword) => {
    const { data } = await api.post('/auth/login', { username, password, expected_role: expectedRole, new_password: newPassword })
    if (remember) { localStorage.setItem('fleetflow_token', data.access_token); sessionStorage.removeItem('fleetflow_token') }
    else { sessionStorage.setItem('fleetflow_token', data.access_token); localStorage.removeItem('fleetflow_token') }
    setUser(data.user)
    return data.user
  }

  const loginWithToken = useCallback((accessToken, signedInUser, remember = true) => {
    if (remember) { localStorage.setItem('fleetflow_token', accessToken); sessionStorage.removeItem('fleetflow_token') }
    else { sessionStorage.setItem('fleetflow_token', accessToken); localStorage.removeItem('fleetflow_token') }
    setUser(signedInUser)
  }, [])

  const logout = () => {
    localStorage.removeItem('fleetflow_token')
    sessionStorage.removeItem('fleetflow_token')
    setUser(null)
  }

  return <AuthContext.Provider value={{ user, loading, login, loginWithToken, logout }}>{children}</AuthContext.Provider>
}

export const useAuth = () => useContext(AuthContext)
