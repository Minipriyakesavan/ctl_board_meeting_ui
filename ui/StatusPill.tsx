import { pill, statusPill } from './theme'

export function StatusPill({ label }: { label: string }) {
  const color = pill[statusPill[label] ?? 'blue']
  return (
    <span
      style={{
        display: 'inline-block',
        padding: '4px 12px',
        borderRadius: 999,
        fontSize: 14,
        fontWeight: 600,
        color: color.fg,
        background: color.bg,
      }}
    >
      {label}
    </span>
  )
}
