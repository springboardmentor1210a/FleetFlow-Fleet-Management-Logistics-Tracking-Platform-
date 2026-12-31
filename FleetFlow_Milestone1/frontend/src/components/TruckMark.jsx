export default function TruckMark({ compact = false }) {
  return (
    <div className={`brand-mark ${compact ? 'compact' : ''}`}>
      <svg viewBox="0 13 162 103" role="img" aria-label="FleetFlow truck logo">
        <g fill="none" stroke="currentColor" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round">
          <path d="M18 23h83v43H18z" fill="#08a8ff" stroke="#08a8ff"/>
          <path d="M101 37h35l19 17v12h-54z" fill="#f7fbff" stroke="#f7fbff"/>
          <path d="M137 39v16h18" stroke="#0a2857"/>
          <path d="M13 31l33-9M6 44l36-9M13 57l26-8" stroke="#00d6ff"/>
          <circle cx="47" cy="70" r="10" fill="#102e67" stroke="#23baff"/>
          <circle cx="128" cy="70" r="10" fill="#102e67" stroke="#23baff"/>
        </g>
        <text x="81" textAnchor="middle" y="109" fill="#fff" fontSize="24" fontWeight="800" fontStyle="italic">Fleet<tspan fill="#00c7ff">Flow</tspan></text>
      </svg>
    </div>
  )
}
