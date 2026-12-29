// "Send to" for a report: a drop-down list of board members with a tick for each, so a report can
// go to one person or several. "Everyone" ticks them all.
import { useId } from 'react'
import { colors } from './theme'

type Person = { id: string; name: string }

export function RecipientPicker({
  label,
  people,
  value,
  onChange,
}: {
  label: string
  people: Person[]
  value: string[]
  onChange: (ids: string[]) => void
}) {
  const id = useId()
  const names = people.filter((p) => value.includes(p.id)).map((p) => p.name)
  const all = people.length > 0 && value.length === people.length
  const toggle = (id: string) =>
    onChange(value.includes(id) ? value.filter((v) => v !== id) : [...value, id])
  const row = { display: 'flex', gap: 12, alignItems: 'center', fontSize: 16, padding: '6px 0' }
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 17, maxWidth: 520 }}>
      <span id={id}>{label}</span>
      <details
        style={{ border: `1px solid ${colors.borderStrong}`, borderRadius: 10, background: '#fff' }}
      >
        <summary
          aria-describedby={id}
          style={{ minHeight: 50, padding: '12px 14px', cursor: 'pointer', fontSize: 16 }}
        >
          {names.length ? names.join(', ') : 'Choose one or more people'}
        </summary>
        <div style={{ padding: '4px 14px 10px', borderTop: '1px solid #EEF0F3' }}>
          <label style={{ ...row, fontWeight: 600 }}>
            <input
              type="checkbox"
              checked={all}
              onChange={() => onChange(all ? [] : people.map((p) => p.id))}
              style={{ width: 26, height: 26, flexShrink: 0 }}
            />
            Everyone
          </label>
          {people.map((p) => (
            <label key={p.id} style={row}>
              <input
                type="checkbox"
                checked={value.includes(p.id)}
                onChange={() => toggle(p.id)}
                style={{ width: 26, height: 26, flexShrink: 0 }}
              />
              {p.name}
            </label>
          ))}
        </div>
      </details>
    </div>
  )
}
