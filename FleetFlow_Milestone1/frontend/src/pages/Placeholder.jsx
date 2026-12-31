import { Construction } from 'lucide-react'
import Topbar from '../components/Topbar'
export default function Placeholder({title,subtitle}) {
  return <div className="page-content"><Topbar title={title} subtitle={subtitle}/><section className="content-card glass-panel placeholder-card"><Construction size={46}/><h2>{title}</h2><p>This module is part of the FleetFlow project specification and is scheduled for the next implementation milestone.</p><span className="coming-soon">Planned module — not yet implemented</span></section></div>
}
