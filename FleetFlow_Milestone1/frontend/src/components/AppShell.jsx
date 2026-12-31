import { Outlet } from 'react-router-dom'
import Sidebar from './Sidebar'

export default function AppShell() {
  return <div className="app-backdrop"><div className="app-frame"><Sidebar /><main className="main-area"><Outlet /></main></div></div>
}
