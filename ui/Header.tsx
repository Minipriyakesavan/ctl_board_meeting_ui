// Matches the header in docs/design/CTL Board Meeting v2.dc.html.
// Mockup uses 12px for the tagline; CLAUDE.md says never below 14px, so 14px here.
// Blue bar, matching CTL's staff dashboard (client request, Nov 2026).
import { colors } from './theme'

export function Header() {
  return (
    <header
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 14,
        padding: '13px 28px',
        background: `linear-gradient(90deg, ${colors.headerFrom}, ${colors.headerTo})`,
        color: '#FFFFFF',
        boxShadow: '0 2px 8px rgba(0,0,0,.18)',
        position: 'relative',
        zIndex: 1,
      }}
    >
      <div
        style={{
          height: 38,
          padding: '0 12px',
          background: '#E31B23',
          color: '#FFFFFF',
          display: 'grid',
          placeItems: 'center',
          fontWeight: 700,
          fontStyle: 'italic',
          fontSize: 20,
          letterSpacing: '.02em',
          transform: 'skewX(-12deg)',
          boxShadow: '0 1px 3px rgba(0,0,0,.3)',
          borderRadius: 2,
        }}
      >
        CTL
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
        <div style={{ fontWeight: 600, fontSize: 16 }}>CTL Board Meeting</div>
        <div style={{ fontSize: 16, color: '#DCE7F5' }}>Plans, progress and decisions</div>
      </div>
    </header>
  )
}
