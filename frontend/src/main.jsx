import React from 'react'
import { createRoot } from 'react-dom/client'
import App from './App.jsx'
import { BASE } from './api'
import './style.css'
function Startup() {
  const configured = BASE === '' || import.meta.env.DEV || /^https:\/\/[^/\s]+$/.test(BASE)
  if (configured) return <App />
  return <main className="auth-wrap">
    <section className="auth-card">
      <span className="eyebrow">FLEETFLOW</span>
      <h1>Server setup pending</h1>
      <p>Sign-in will be available once the FleetFlow backend is connected.</p>
    </section>
  </main>
}

createRoot(document.getElementById('root')).render(<React.StrictMode><Startup /></React.StrictMode>)
